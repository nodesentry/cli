import { describe, expect, it } from 'vitest';

import { allowlistValue } from '~/n8n/allowlist';

describe('allowlistValue', () => {
  it('writes one pin per line with the integrity as the checksum', () => {
    const pin = {
      status: 'found' as const,
      analysis: 'scanned' as const,
      pickedLatest: false,
      vetted: false,
    };
    expect(
      allowlistValue([
        {
          ...pin,
          name: 'n8n-nodes-alpha',
          version: '1.0.0',
          integrity: 'sha512-AAA=',
        },
        {
          ...pin,
          name: '@acme/n8n-nodes-beta',
          version: '2.0.0',
          integrity: 'sha512-BBB=',
        },
      ]),
    ).toBe(
      '[\n  {"name":"n8n-nodes-alpha","version":"1.0.0","checksum":"sha512-AAA="},\n  {"name":"@acme/n8n-nodes-beta","version":"2.0.0","checksum":"sha512-BBB="}\n]',
    );
  });
});
