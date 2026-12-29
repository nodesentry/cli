import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { run } from '~/cli';

import {
  FakeN8nHealth,
  FakeNodesentryApi,
  FakeNpmRegistry,
  routeFetch,
} from './support/fakes';

const FAKE_N8N = fileURLToPath(
  new URL('./fixtures/fake-n8n.mjs', import.meta.url),
);
const TOKEN = 'nsi_test-instance-token';

function pin(name: string, version: string) {
  const digest = Buffer.from(`${name}@${version}`).toString('base64');
  return { name, version, checksum: `sha512-${digest}` };
}

const A1 = pin('n8n-nodes-alpha', '1.0.0');
const A2 = pin('n8n-nodes-alpha', '1.1.0');
const B1 = pin('@acme/n8n-nodes-beta', '2.0.0');

const homes: string[] = [];
const agents: { stop(): Promise<number | undefined> }[] = [];

const AT = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);

function problemsOf(inventory: unknown) {
  return (inventory as { problems?: unknown[] }).problems;
}

function reports(inventory: unknown, name: string) {
  const { packages } = inventory as { packages: { name: string }[] };
  return packages.some((entry) => entry.name === name);
}

afterEach(async () => {
  await Promise.all(agents.splice(0).map((agent) => agent.stop()));
  vi.unstubAllGlobals();
  await Promise.all(
    homes.splice(0).map((home) => rm(home, { recursive: true, force: true })),
  );
});

async function until(condition: () => boolean | Promise<boolean>) {
  const deadline = Date.now() + 10_000;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function isRunning(pid: number) {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    throw error;
  }
}

async function lab(extraEnv: Record<string, string> = {}) {
  const home = await mkdtemp(join(tmpdir(), 'nodesentry-agent-'));
  homes.push(home);
  const n8nFolder = join(home, '.n8n');
  await mkdir(n8nFolder);
  const api = new FakeNodesentryApi();
  const registry = new FakeNpmRegistry();
  vi.stubGlobal(
    'fetch',
    routeFetch([api, registry, new FakeN8nHealth(n8nFolder)]),
  );
  const env = {
    PATH: process.env.PATH,
    N8N_USER_FOLDER: home,
    NODESENTRY_INSTANCE_ID: 'inst-1',
    NODESENTRY_INSTANCE_TOKEN: TOKEN,
    NODESENTRY_API_URL: 'http://api.test',
    NODESENTRY_REGISTRY_URL: 'http://registry.test',
    NODESENTRY_POLL_INTERVAL: '0.05',
    NODESENTRY_N8N_BIN: FAKE_N8N,
    ...extraEnv,
  };
  let output = '';
  const controller = new AbortController();
  let exited: Promise<number> | undefined;
  const stop = async () => {
    controller.abort();
    return exited;
  };
  agents.push({ stop });

  return {
    api,
    registry,
    n8nFolder,
    output: () => output,
    start(command = [process.execPath, FAKE_N8N]) {
      exited = run(['n8n', 'agent', '--', ...command], {
        out: (text) => (output += text),
        err: (text) => (output += text),
        env,
        signal: controller.signal,
      });
      return exited;
    },
    stop,
    async starts(): Promise<(unknown[] | null)[]> {
      const text = await readFile(
        join(n8nFolder, 'starts.jsonl'),
        'utf8',
      ).catch(() => '');
      return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line).list);
    },
    async installed() {
      const text = await readFile(
        join(n8nFolder, 'nodes', 'package.json'),
        'utf8',
      );
      return JSON.parse(text).dependencies;
    },
    async writeInstalled(dependencies: Record<string, string>) {
      await mkdir(join(n8nFolder, 'nodes'), { recursive: true });
      await writeFile(
        join(n8nFolder, 'nodes', 'package.json'),
        JSON.stringify({ dependencies }),
      );
    },
    async writeLastGood(pins: unknown[], appliedApprovals?: boolean) {
      await mkdir(join(n8nFolder, 'nodesentry'), { recursive: true });
      await writeFile(
        join(n8nFolder, 'nodesentry', 'last-good.json'),
        JSON.stringify({ pins, appliedApprovals }),
      );
    },
    async lastGood() {
      const text = await readFile(
        join(n8nFolder, 'nodesentry', 'last-good.json'),
        'utf8',
      );
      return JSON.parse(text).pins;
    },
  };
}

describe('nodesentry n8n agent', () => {
  it('starts n8n with the verified pins and pushes what it installed', async () => {
    const audit = join(tmpdir(), `nodesentry-audit-${process.pid}.json`);
    await writeFile(
      audit,
      JSON.stringify({
        'Credentials Risk Report': {
          risk: 'credentials',
          sections: [
            {
              title: 'Credentials not used in any workflow',
              location: [
                { kind: 'credential', id: 'c1', name: 'Prod Postgres' },
              ],
            },
          ],
        },
      }),
    );
    const agent = await lab({ FAKE_N8N_AUDIT: audit });
    agent.registry.publish(A1, B1);
    agent.api.policy = { pins: [A1, B1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);

    expect(await agent.starts()).toEqual([[B1, A1]]);
    expect(await agent.installed()).toEqual({
      'n8n-nodes-alpha': '1.0.0',
      '@acme/n8n-nodes-beta': '2.0.0',
    });
    expect(agent.api.inventories[0]).toEqual({
      packages: [
        { name: '@acme/n8n-nodes-beta', version: '2.0.0' },
        { name: 'n8n-nodes-alpha', version: '1.0.0' },
      ],
      audit: {
        'Credentials Risk Report': {
          risk: 'credentials',
          sections: [
            { title: 'Credentials not used in any workflow', location: [null] },
          ],
        },
      },
    });
    expect(agent.api.authorizations[0]).toBe(`Bearer ${TOKEN}`);
    expect(await agent.lastGood()).toEqual([B1, A1]);
    expect(await agent.stop()).toBe(0);
    await rm(audit, { force: true });
  });

  it('runs n8n with packages managed by env and without the agent settings', async () => {
    const agent = await lab();
    await agent.writeInstalled({});
    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    const [start] = (
      await readFile(join(agent.n8nFolder, 'starts.jsonl'), 'utf8')
    )
      .split('\n')
      .map((line) => line && JSON.parse(line));
    expect(start).toEqual({ list: [], managedByEnv: 'true', agentKeys: [] });
    expect(agent.output()).not.toContain(TOKEN);
  });

  it('leaves out a pin whose checksum does not match the npm registry', async () => {
    const agent = await lab();
    agent.registry.publish(A1, {
      ...B1,
      checksum: 'sha512-c29tZXRoaW5nLWVsc2U=',
    });
    agent.api.policy = { pins: [A1, B1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 2);
    await agent.stop();

    expect(await agent.starts()).toEqual([[A1]]);
    expect(agent.output()).toContain(
      'leaving out @acme/n8n-nodes-beta@2.0.0: its checksum does not match the npm registry',
    );
    const [first, ...later] = agent.api.inventories.map(problemsOf);
    expect(first).toEqual([
      {
        kind: 'pin_left_out',
        name: B1.name,
        version: B1.version,
        reason: 'checksum_mismatch',
        at: AT,
      },
    ]);
    for (const problems of later) expect(problems).toEqual(first);
  });

  it('restarts n8n only when the policy changes', async () => {
    const agent = await lab();
    agent.registry.publish(A1, A2);
    agent.api.policy = { pins: [A1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    agent.api.policy = { pins: [A2], unpinned: [] };
    await until(async () => (await agent.starts()).length === 2);
    const pushed = agent.api.inventories.length;
    await until(() => agent.api.inventories.length > pushed + 3);
    await agent.stop();

    expect(await agent.starts()).toEqual([[A1], [A2]]);
    expect(agent.api.inventories.at(-1)).toEqual({
      packages: [{ name: 'n8n-nodes-alpha', version: '1.1.0' }],
    });
  });

  it('goes back to the last list that started cleanly when n8n exits on a new one', async () => {
    const agent = await lab({ FAKE_N8N_CRASH_ON: B1.name });
    agent.registry.publish(A1, B1);
    agent.api.policy = { pins: [A1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    agent.api.policy = { pins: [A1, B1], unpinned: [] };
    await until(async () => (await agent.starts()).length === 3);
    const pushed = agent.api.inventories.length;
    await until(() => agent.api.inventories.length > pushed + 3);
    await agent.stop();

    expect(await agent.starts()).toEqual([[A1], [B1, A1], [A1]]);
    expect(await agent.lastGood()).toEqual([A1]);
    expect(problemsOf(agent.api.inventories[0])).toBeUndefined();
    expect(problemsOf(agent.api.inventories.at(-1))).toEqual([
      { kind: 'start_failed', at: AT },
    ]);
    expect(agent.output()).toContain(
      'n8n exited with code 1 before it was ready',
    );
  });

  it('removes a package n8n kept at its old version, and restarts once', async () => {
    const agent = await lab({ FAKE_N8N_CHECKSUM_FAILS: A2.name });
    await agent.writeInstalled({ [A1.name]: A1.version });
    agent.registry.publish(A2);
    agent.api.policy = { pins: [A2], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 2);
    await agent.stop();

    expect(await agent.starts()).toEqual([[A2], []]);
    expect(await agent.installed()).toEqual({});
    expect(agent.api.inventories.at(-1)).toEqual({
      packages: [],
      problems: [
        {
          kind: 'pin_left_out',
          name: A2.name,
          version: A2.version,
          reason: 'not_installed',
          at: AT,
        },
      ],
    });
    expect(agent.output()).toContain(
      'n8n did not install n8n-nodes-alpha@1.1.0; leaving it out',
    );
  });

  it('starts with the last good list when the policy cannot be fetched', async () => {
    const agent = await lab();
    await agent.writeLastGood([A1]);
    agent.api.policyStatus = 403;

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([[A1]]);
    expect(agent.output()).toContain(
      'could not fetch the policy: Error: GET instances/inst-1/policy got 403 license_inactive',
    );
  });

  it('keeps the installed packages while nothing is approved, then applies the first approval', async () => {
    const agent = await lab();
    await agent.writeInstalled({ [A1.name]: '1.0.0', [B1.name]: '2.0.0' });
    agent.registry.publish(A1);

    agent.start();
    await until(() => agent.api.inventories.length > 3);

    expect(await agent.starts()).toEqual([null]);
    expect(await agent.installed()).toEqual({
      [A1.name]: '1.0.0',
      [B1.name]: '2.0.0',
    });
    expect(agent.api.inventories[0]).toMatchObject({
      packages: [
        { name: B1.name, version: '2.0.0' },
        { name: A1.name, version: '1.0.0' },
      ],
    });
    const message =
      'nothing is approved, so n8n keeps the community packages it has. Approve every package you want to keep at https://nodesentry.io/dashboard';
    expect(agent.output().split(message)).toHaveLength(2);

    agent.api.policy = { pins: [A1], unpinned: [] };
    await until(async () => (await agent.starts()).length === 2);
    await until(() => !reports(agent.api.inventories.at(-1), B1.name));
    await agent.stop();

    expect(await agent.starts()).toEqual([null, [A1]]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
  });

  it('keeps the installed packages after an earlier agent saved an empty list', async () => {
    const agent = await lab();
    await agent.writeLastGood([]);
    await agent.writeInstalled({ [A1.name]: '1.0.0' });

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([null]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
  });

  it('keeps the installed packages when it has neither a policy nor a saved list', async () => {
    const agent = await lab();
    await agent.writeInstalled({ [A1.name]: '1.0.0' });
    agent.api.policyStatus = 403;

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([null]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
    expect(agent.output()).toContain(
      'there is no approved list to apply, so n8n keeps the community packages it has',
    );
  });

  it('keeps the installed packages when no approved package can be applied on the first start', async () => {
    const agent = await lab();
    await agent.writeInstalled({ [A1.name]: '1.0.0' });
    agent.api.policy = { pins: [A1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([null]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
    expect(agent.output()).toContain(
      'no approved package can be applied yet, so n8n keeps the community packages it has',
    );
  });

  it('does not retry with an empty list when n8n exits while nothing is approved', async () => {
    const agent = await lab({ FAKE_N8N_CRASHES: '1' });
    await agent.writeLastGood([]);
    await agent.writeInstalled({ [A1.name]: '1.0.0' });

    expect(await agent.start()).toBe(1);

    expect(await agent.starts()).toEqual([null]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
  });

  it('goes back to the installed packages when n8n exits on the first approved list', async () => {
    const agent = await lab({ FAKE_N8N_CRASH_ON: B1.name });
    await agent.writeInstalled({ [A1.name]: '1.0.0' });
    agent.registry.publish(B1);

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    agent.api.policy = { pins: [B1], unpinned: [] };
    await until(async () => (await agent.starts()).length === 3);
    const pushed = agent.api.inventories.length;
    await until(() => agent.api.inventories.length > pushed + 2);
    await agent.stop();

    expect(await agent.starts()).toEqual([null, [B1], null]);
    expect(await agent.installed()).toEqual({ [A1.name]: '1.0.0' });
    expect(problemsOf(agent.api.inventories.at(-1))).toEqual([
      { kind: 'start_failed', at: AT },
    ]);
  });

  it('removes the last package when its approval is removed while the agent runs', async () => {
    const agent = await lab();
    agent.registry.publish(A1);
    agent.api.policy = { pins: [A1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    agent.api.policy = { pins: [], unpinned: [] };
    await until(async () => (await agent.starts()).length === 2);
    await until(() => !reports(agent.api.inventories.at(-1), A1.name));
    await agent.stop();

    expect(await agent.starts()).toEqual([[A1], []]);
  });

  it('removes the last package when its approval is removed while the agent is stopped', async () => {
    const agent = await lab();
    await agent.writeLastGood([A1]);
    await agent.writeInstalled({ [A1.name]: '1.0.0' });

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([[]]);
    expect(await agent.installed()).toEqual({});
  });

  it('retries on the next start when n8n did not remove the last package', async () => {
    const agent = await lab();
    await agent.writeLastGood([], true);
    await agent.writeInstalled({ [A1.name]: '1.0.0' });

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(await agent.starts()).toEqual([[]]);
    expect(await agent.installed()).toEqual({});
  });

  it('reports the applied list when it cannot read what n8n installed', async () => {
    const agent = await lab({ FAKE_N8N_NO_PACKAGE_JSON: '1' });
    agent.registry.publish(A1);
    agent.api.policy = { pins: [A1], unpinned: [] };

    agent.start();
    await until(() => agent.api.inventories.length > 0);
    await agent.stop();

    expect(agent.api.inventories[0]).toEqual({
      packages: [{ name: 'n8n-nodes-alpha', version: '1.0.0' }],
      audit: {},
      problems: [{ kind: 'install_unverified', at: AT }],
    });
    expect(agent.output()).toContain('cannot verify what n8n installed');
  });

  it('stops during an audit without waiting for it or pushing an inventory', async () => {
    const agent = await lab({ FAKE_N8N_AUDIT_HANGS: '1' });
    const auditing = join(agent.n8nFolder, 'auditing');
    agent.start();
    await until(
      async () => (await readFile(auditing, 'utf8').catch(() => '')) !== '',
    );
    const auditPid = Number(await readFile(auditing, 'utf8'));

    expect(await agent.stop()).toBe(0);

    await until(() => !isRunning(auditPid));
    expect(agent.api.inventories).toEqual([]);
    expect(agent.output()).not.toContain('n8n audit failed');
  });

  it('exits with an error when n8n stops on its own', async () => {
    const agent = await lab();
    const exited = agent.start();
    await until(() => agent.api.inventories.length > 0);
    const pid = Number(await readFile(join(agent.n8nFolder, 'ready'), 'utf8'));
    process.kill(pid, 'SIGKILL');

    expect(await exited).toBe(1);
  });

  it('refuses to start without an instance id and token', async () => {
    let output = '';
    const code = await run(['n8n', 'agent'], {
      out: (text) => (output += text),
      err: (text) => (output += text),
      env: {},
    });

    expect(code).toBe(2);
    expect(output).toBe(
      '[nodesentry] Missing or invalid: NODESENTRY_INSTANCE_ID, NODESENTRY_INSTANCE_TOKEN\n',
    );
  });
});
