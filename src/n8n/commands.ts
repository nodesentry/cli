import type {
  ExactPackage,
  Finding,
  FindingsResponse,
  PinsResponse,
} from '@nodesentry/agent-contracts';
import { join } from 'node:path';

import { fetchFindings, fetchPackage, fetchPins, pushInventory } from '~/api';
import {
  type N8nLookupConfig,
  loadN8nInstanceConfig,
  loadN8nLookupConfig,
} from '~/config';
import { CommandError, type Io } from '~/io';
import { type Pinned, allowlistValue } from '~/n8n/allowlist';
import { readInstalled } from '~/n8n/installed';
import { describe } from '~/pins';
import { type Wanted, parseSpecs, printable, spec } from '~/specs';

const CATEGORY_LABEL = {
  'risk-indicator': 'risk indicator',
  vulnerable: 'vulnerable',
  hygiene: 'hygiene',
} as const;

const NOT_ANALYZED: Record<
  Exclude<FindingsResponse['status'], 'scanned'>,
  string
> = {
  pending: 'not analyzed yet',
  skipped: 'not analyzed: NodeSentry skipped this version',
  failed: 'not analyzed: the analysis failed',
};

const LEFT_OUT: Record<
  Exclude<PinsResponse['pins'][number], Pinned>['status'],
  string
> = {
  not_tracked: 'not tracked by NodeSentry',
  no_integrity: 'no checksum on npm yet',
  unpublished: 'removed from npm',
};

type Shown = Finding & { category: keyof typeof CATEGORY_LABEL };
type Outcome = 'flagged' | 'unverified' | 'none_found';

function noPackages(config: N8nLookupConfig): string {
  return `No community packages are installed in ${join(config.n8nFolder, 'nodes')}.\n`;
}

async function installed(config: N8nLookupConfig): Promise<ExactPackage[]> {
  const result = await readInstalled(config.n8nFolder);
  if (result.status === 'read') return result.packages;
  throw new CommandError(
    `Cannot read the n8n install: ${printable(result.reason)}\nSet N8N_USER_FOLDER to the folder that holds .n8n, or name packages as arguments.`,
    1,
  );
}

async function wanted(
  args: string[],
  config: N8nLookupConfig,
): Promise<Wanted[]> {
  if (args.length === 0) {
    const packages = await installed(config);
    if (packages.length === 0)
      throw new CommandError(noPackages(config).trimEnd(), 1);
    args = packages.map(describe);
  }
  const parsed = parseSpecs(args);
  if (parsed.status === 'ok') return parsed.packages;
  throw new CommandError(parsed.problems.map(printable).join('\n'), 2);
}

export async function inventory(io: Io): Promise<number> {
  const config = loadN8nLookupConfig(io.env);
  const packages = await installed(config);
  io.out(packages.map((entry) => `${spec(entry)}\n`).join(''));
  if (packages.length === 0) io.err(noPackages(config));
  return 0;
}

function isShown(finding: Finding): finding is Shown {
  return finding.category !== 'info';
}

function countText(shown: readonly Shown[]): string {
  const parts = Object.entries(CATEGORY_LABEL).flatMap(([category, label]) => {
    const count = shown.filter((each) => each.category === category).length;
    return count === 0 ? [] : [`${count} ${label}`];
  });
  return parts.length === 0 ? 'no risk indicators found' : parts.join(', ');
}

function findingLine({ severity, category, ruleId, file, line }: Shown) {
  const location =
    file === null ? '' : `  ${file}${line === null ? '' : `:${line}`}`;
  return printable(
    `  severity ${severity}  ${CATEGORY_LABEL[category]}  ${ruleId}${location}`,
  );
}

async function check(
  config: N8nLookupConfig,
  { name, version }: Wanted,
  io: Io,
): Promise<Outcome> {
  const resolved =
    version ?? (await fetchPackage(config, name))?.latestVersion ?? null;
  const label = spec({ name, version: resolved });
  const result =
    resolved === null ? null : await fetchFindings(config, name, resolved);
  if (result === null) {
    io.out(`${label}  not tracked by NodeSentry\n`);
    return 'unverified';
  }
  if (result.status !== 'scanned') {
    io.out(`${label}  ${NOT_ANALYZED[result.status]}\n`);
    return 'unverified';
  }
  const shown = result.findings.filter(isShown);
  io.out(
    [`${label}  ${countText(shown)}`, ...shown.map(findingLine)]
      .map((text) => `${text}\n`)
      .join(''),
  );
  return shown.some(({ category }) => category !== 'hygiene')
    ? 'flagged'
    : 'none_found';
}

export async function findings(args: string[], io: Io): Promise<number> {
  const config = loadN8nLookupConfig(io.env);
  const tally: Record<Outcome, number> = {
    flagged: 0,
    unverified: 0,
    none_found: 0,
  };
  const packages = await wanted(args, config);
  for (const entry of packages) {
    tally[await check(config, entry, io)] += 1;
  }
  io.out(
    `\nChecked ${packages.length}: ${tally.flagged} with risk indicators or vulnerabilities, ${tally.unverified} not verified, ${tally.none_found} with none found.\n`,
  );
  return tally.none_found === packages.length ? 0 : 1;
}

export async function allowlist(args: string[], io: Io): Promise<number> {
  const config = loadN8nLookupConfig(io.env);
  const { pins } = await fetchPins(config, await wanted(args, config));
  const pinned: Pinned[] = [];
  for (const pin of pins) {
    if (pin.status !== 'found') {
      io.err(`${spec(pin)}: ${LEFT_OUT[pin.status]}, left out\n`);
      continue;
    }
    pinned.push(pin);
    const notes = [
      pin.pickedLatest ? 'latest version' : null,
      pin.analysis === 'scanned' ? null : 'not analyzed yet',
    ].filter((note) => note !== null);
    if (notes.length > 0) io.err(`${spec(pin)}: ${notes.join(', ')}\n`);
  }
  if (pinned.length > 0) io.out(`${allowlistValue(pinned)}\n`);
  io.err(`Pinned ${pinned.length} of ${pins.length} packages.\n`);
  return pinned.length === pins.length ? 0 : 1;
}

export async function push(io: Io): Promise<number> {
  const config = loadN8nInstanceConfig(io.env);
  const packages = await installed(config);
  await pushInventory(config, { packages });
  io.out(
    `Sent ${packages.length} packages to instance ${printable(config.instanceId)}.\n`,
  );
  return 0;
}
