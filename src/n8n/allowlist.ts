import type { PinsResponse } from '@nodesentry/agent-contracts';

export type Pinned = Extract<PinsResponse['pins'][number], { status: 'found' }>;

export function allowlistValue(pinned: readonly Pinned[]): string {
  const lines = pinned.map(({ name, version, integrity }) =>
    JSON.stringify({ name, version, checksum: integrity }),
  );
  return `[\n  ${lines.join(',\n  ')}\n]`;
}
