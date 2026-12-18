import net from 'node:net';
import { describe, expect, it } from 'vitest';

import { drainNetworkAttempts } from './support/block-network';

describe('block-network', () => {
  it('rejects fetch and records the attempt', async () => {
    await expect(fetch('https://registry.npmjs.org/')).rejects.toThrow(
      'Outbound network is blocked in tests',
    );
    expect(drainNetworkAttempts()).toEqual([
      'fetch https://registry.npmjs.org/',
    ]);
  });

  it('rejects raw sockets and records the attempt', () => {
    expect(() => net.connect(443, 'example.com')).toThrow(
      'Outbound network is blocked in tests',
    );
    expect(drainNetworkAttempts()).toHaveLength(1);
  });
});
