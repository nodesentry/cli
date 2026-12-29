import {
  type AgentProblem,
  type LeftOutReason,
  type PolicyResponse,
  agentProblem,
} from '@nodesentry/agent-contracts';
import { setTimeout as sleep } from 'node:timers/promises';

import { fetchPolicy, pushInventory } from '~/api';
import type { N8nAgentConfig } from '~/config';
import type { Log } from '~/log';
import { type AuditDigest, runAudit } from '~/n8n/audit';
import { notInstalled, readInstalled } from '~/n8n/installed';
import { type N8nProcess, startN8n } from '~/n8n/process';
import { type SavedList, readLastGood, saveLastGood } from '~/n8n/state';
import {
  type PackageList,
  type Pin,
  describe,
  isWritable,
  packageList,
  pinKey,
  sameList,
} from '~/pins';
import { verifyPin } from '~/registry';

const DASHBOARD_URL = 'https://nodesentry.io/dashboard';

type Problem =
  | { kind: 'pin_left_out'; pin: Pin; reason: LeftOutReason }
  | { kind: 'start_failed' | 'install_unverified' };

function problemKey(problem: Problem): string {
  return problem.kind === 'pin_left_out'
    ? `${problem.kind}:${pinKey(problem.pin)}:${problem.reason}`
    : problem.kind;
}

function toReport(problem: Problem, at: string): AgentProblem[] {
  const report =
    problem.kind === 'pin_left_out'
      ? {
          kind: problem.kind,
          name: problem.pin.name,
          version: problem.pin.version,
          reason: problem.reason,
          at,
        }
      : { kind: problem.kind, at };
  const parsed = agentProblem.safeParse(report);
  return parsed.success ? [parsed.data] : [];
}

function whyNothingApplies(policy: PolicyResponse | undefined): string {
  if (!policy) return 'there is no approved list to apply';
  return policy.pins.length + policy.unpinned.length > 0
    ? 'no approved package can be applied yet'
    : 'nothing is approved';
}

type Launched =
  | { status: 'ready' }
  | { status: 'fell_back' }
  | { status: 'stopped'; code: number };

export async function runN8nAgent(
  config: N8nAgentConfig,
  command: readonly string[],
  log: Log,
  signal: AbortSignal,
): Promise<number> {
  let verified = new Set<string>();
  let leftOut = new Map<string, Pin>();
  let policyProblems: Problem[] = [];
  let problemsSince = new Map<string, string>();
  let shownNotices = new Set<string>();
  let notices = new Set<string>();
  let lastGood: SavedList | null = null;
  let crashedList: PackageList | null = null;
  let n8n: N8nProcess | undefined;
  let lastAuditAt = 0;

  const notice = (message: string) => {
    notices.add(message);
    if (!shownNotices.has(message)) log(message);
  };

  const endRound = () => {
    shownNotices = notices;
    notices = new Set();
  };

  async function desiredList(policy: PolicyResponse): Promise<Pin[]> {
    for (const pin of policy.unpinned) {
      notice(
        `${describe({ name: pin.name, version: pin.version ?? '?' })} is approved but not pinned: ${pin.status}`,
      );
    }
    const keys = new Set(policy.pins.map(pinKey));
    verified = new Set([...verified].filter((key) => keys.has(key)));
    leftOut = new Map([...leftOut].filter(([key]) => keys.has(key)));
    policyProblems = [];
    const candidates = policy.pins.filter((pin) => {
      if (isWritable(pin)) return !leftOut.has(pinKey(pin));
      notice(`leaving out ${describe(pin)}: the policy gave no valid checksum`);
      policyProblems.push({ kind: 'pin_left_out', pin, reason: 'no_checksum' });
      return false;
    });
    const results = await Promise.all(
      candidates.map(async (pin) =>
        verified.has(pinKey(pin))
          ? ({ status: 'verified' } as const)
          : verifyPin(config.registryUrl, pin),
      ),
    );
    const pins = candidates.filter((pin, index) => {
      const result = results[index];
      if (result?.status === 'verified') {
        verified.add(pinKey(pin));
        return true;
      }
      const mismatch = result?.status === 'mismatch';
      notice(
        mismatch
          ? `leaving out ${describe(pin)}: its checksum does not match the npm registry`
          : `leaving out ${describe(pin)} for now: cannot check it against the npm registry (${result?.reason})`,
      );
      policyProblems.push({
        kind: 'pin_left_out',
        pin,
        reason: mismatch ? 'checksum_mismatch' : 'registry_unreachable',
      });
      return false;
    });
    return packageList(pins);
  }

  async function keepsInstalled(pins: Pin[]): Promise<boolean> {
    if (pins.length > 0 || lastGood?.appliedApprovals) return false;
    if (n8n) return n8n.list === 'as_installed';
    const installed = await readInstalled(config.n8nFolder);
    return installed.status === 'unverified' || installed.packages.length > 0;
  }

  async function nextList(
    pins: Pin[],
    policy: PolicyResponse | undefined,
  ): Promise<PackageList> {
    if (!(await keepsInstalled(pins))) return pins;
    notice(
      `${whyNothingApplies(policy)}, so n8n keeps the community packages it has. Approve every package you want to keep at ${DASHBOARD_URL}. After the first approval, the agent removes every package that is not approved.`,
    );
    return 'as_installed';
  }

  async function start(list: PackageList) {
    log(
      list === 'as_installed'
        ? 'starting n8n with the community packages it already has'
        : `starting n8n with ${list.length} community package(s): ${list.map(describe).join(', ') || 'none'}`,
    );
    const { process, started } = await startN8n({
      command,
      env: config.childEnv,
      list,
      readinessUrl: config.readinessUrl,
      readyTimeoutMs: config.readyTimeoutMs,
      log,
      signal,
    });
    n8n = process;
    return started;
  }

  async function remember(pins: Pin[], applied: Pin[]) {
    lastGood = {
      pins,
      appliedApprovals: lastGood?.appliedApprovals || applied.length > 0,
    };
    await saveLastGood(config.n8nFolder, lastGood).catch((error: unknown) =>
      log(`could not save the last good list: ${String(error)}`),
    );
  }

  async function launch(list: PackageList): Promise<Launched> {
    const previous = n8n?.list;
    await n8n?.stop();
    const first = await start(list);
    if (signal.aborted) return { status: 'stopped', code: 0 };
    if (first.status === 'ready') return first;
    const code = first.code ?? 1;
    log(`n8n exited with code ${code} before it was ready`);
    if (list === 'as_installed') return { status: 'stopped', code };
    crashedList = list;
    const fallback =
      previous === 'as_installed' ? previous : (lastGood?.pins ?? []);
    if (sameList(fallback, list)) return { status: 'stopped', code };
    log('restarting n8n with the last list that started cleanly');
    const second = await start(fallback);
    if (signal.aborted) return { status: 'stopped', code: 0 };
    return second.status === 'ready'
      ? { status: 'fell_back' }
      : { status: 'stopped', code: second.code ?? 1 };
  }

  async function apply(list: PackageList): Promise<Launched> {
    lastAuditAt = 0;
    const launched = await launch(list);
    if (launched.status !== 'ready' || list === 'as_installed') return launched;
    const installed = await readInstalled(config.n8nFolder);
    if (installed.status === 'unverified') {
      notice(`cannot verify what n8n installed: ${installed.reason}`);
    }
    const missing =
      installed.status === 'read' ? notInstalled(list, installed.packages) : [];
    for (const pin of missing) {
      log(`n8n did not install ${describe(pin)}; leaving it out`);
      leftOut.set(pinKey(pin), pin);
    }
    const rest = list.filter((pin) => !missing.includes(pin));
    const outcome = missing.length > 0 ? await launch(rest) : launched;
    if (outcome.status === 'ready') await remember(rest, list);
    return outcome;
  }

  function currentProblems(unverified: boolean): AgentProblem[] {
    const problems: Problem[] = [
      ...policyProblems,
      ...[...leftOut.values()].map((pin) => ({
        kind: 'pin_left_out' as const,
        pin,
        reason: 'not_installed' as const,
      })),
      ...(crashedList ? [{ kind: 'start_failed' as const }] : []),
      ...(unverified ? [{ kind: 'install_unverified' as const }] : []),
    ];
    const now = new Date().toISOString();
    const dated = problems.map((problem) => {
      const key = problemKey(problem);
      return { key, problem, at: problemsSince.get(key) ?? now };
    });
    problemsSince = new Map(dated.map(({ key, at }) => [key, at]));
    return dated.flatMap(({ problem, at }) => toReport(problem, at));
  }

  async function sync(current: N8nProcess): Promise<void> {
    const installed = await readInstalled(config.n8nFolder);
    const problems = currentProblems(installed.status === 'unverified');
    const applied = current.list === 'as_installed' ? [] : current.list;
    const packages =
      installed.status === 'read'
        ? installed.packages
        : applied.map(({ name, version }) => ({ name, version }));
    let audit: AuditDigest | undefined;
    if (Date.now() - lastAuditAt >= config.auditMs) {
      lastAuditAt = Date.now();
      audit = await runAudit(config.n8nBin, config.childEnv, signal).catch(
        (error: unknown) => {
          if (!signal.aborted) log(`n8n audit failed: ${String(error)}`);
          return undefined;
        },
      );
    }
    if (signal.aborted) return;
    await pushInventory(config, {
      packages,
      ...(audit ? { audit } : {}),
      ...(problems.length > 0 ? { problems } : {}),
    }).catch((error: unknown) =>
      log(`could not push the inventory: ${String(error)}`),
    );
  }

  function poll(): Promise<PolicyResponse | undefined> {
    return fetchPolicy(config).catch((error: unknown) => {
      log(`could not fetch the policy: ${String(error)}`);
      return undefined;
    });
  }

  async function reconcile(running: N8nProcess): Promise<Launched | undefined> {
    const policy = await poll();
    if (!policy) return undefined;
    const list = await nextList(await desiredList(policy), policy);
    if (sameList(list, running.list)) {
      crashedList = null;
      return undefined;
    }
    if (crashedList && sameList(list, crashedList)) {
      notice('not applying the policy again: n8n did not start with it');
      return undefined;
    }
    return apply(list);
  }

  try {
    lastGood = await readLastGood(config.n8nFolder).catch((error: unknown) => {
      log(`ignoring the saved list: ${String(error)}`);
      return null;
    });
    for (const pin of lastGood?.pins ?? []) verified.add(pinKey(pin));
    const policy = await poll();
    if (!policy && lastGood) log('using the last list that started cleanly');
    const pins = policy ? await desiredList(policy) : (lastGood?.pins ?? []);
    let launched: Launched | undefined = await apply(
      await nextList(pins, policy),
    );
    while (launched?.status !== 'stopped' && n8n) {
      endRound();
      await sync(n8n);
      const running: N8nProcess = n8n;
      const outcome = await Promise.race([
        sleep(config.pollMs, 'poll' as const, { signal }).catch(
          (error: unknown) => {
            if (!signal.aborted) throw error;
            return 'aborted' as const;
          },
        ),
        running.exited,
      ]);
      if (signal.aborted) return 0;
      if (typeof outcome !== 'string') {
        log(`n8n exited with code ${outcome.code ?? outcome.signal}`);
        return outcome.code ?? 1;
      }
      launched = await reconcile(running);
    }
    return launched?.status === 'stopped' ? launched.code : 0;
  } finally {
    await n8n?.stop();
  }
}
