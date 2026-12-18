import type { ExactPackage } from '@nodesentry/agent-contracts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

import type { Pin } from '~/pins';

const nodesPackageJson = z.object({
  dependencies: z.record(z.string(), z.string()).default({}),
});

type Installed =
  | { status: 'read'; packages: ExactPackage[] }
  | { status: 'unverified'; reason: string };

export async function readInstalled(n8nFolder: string): Promise<Installed> {
  const path = join(n8nFolder, 'nodes', 'package.json');
  try {
    const parsed = nodesPackageJson.safeParse(
      JSON.parse(await readFile(path, 'utf8')),
    );
    if (!parsed.success) {
      return { status: 'unverified', reason: `${path} has no dependencies` };
    }
    const packages = Object.entries(parsed.data.dependencies)
      .map(([name, version]) => ({ name, version }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { status: 'read', packages };
  } catch (error) {
    return { status: 'unverified', reason: `cannot read ${path}: ${error}` };
  }
}

export function notInstalled(
  pins: readonly Pin[],
  installed: readonly ExactPackage[],
): Pin[] {
  const versions = new Map(
    installed.map(({ name, version }) => [name, version]),
  );
  return pins.filter((pin) => versions.get(pin.name) !== pin.version);
}
