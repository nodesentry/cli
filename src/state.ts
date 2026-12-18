import { policyResponse } from '@nodesentry/agent-contracts';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';

import { type Pin, isWritable } from '~/pins';

const savedList = z.object({ pins: policyResponse.shape.pins });

const statePath = (n8nFolder: string) =>
  join(n8nFolder, 'nodesentry', 'last-good.json');

export async function readLastGood(n8nFolder: string): Promise<Pin[] | null> {
  const path = statePath(n8nFolder);
  const text = await readFile(path, 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    },
  );
  if (text === null) return null;
  const parsed = savedList.safeParse(JSON.parse(text));
  if (!parsed.success || !parsed.data.pins.every(isWritable)) {
    throw new Error(`${path} is not a valid list`);
  }
  return parsed.data.pins;
}

export async function saveLastGood(
  n8nFolder: string,
  pins: readonly Pin[],
): Promise<void> {
  const path = statePath(n8nFolder);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.tmp`, `${JSON.stringify({ pins }, null, 2)}\n`);
  await rename(`${path}.tmp`, path);
}
