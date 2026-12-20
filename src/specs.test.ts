import { describe, expect, it } from 'vitest';

import { parseSpecs, printable } from '~/specs';

describe('parseSpecs', () => {
  it('reads plain, versioned and scoped names', () => {
    expect(
      parseSpecs([
        'n8n-nodes-alpha',
        'n8n-nodes-beta@1.2.3',
        '@acme/n8n-nodes-gamma@2.0.0-rc.1',
      ]),
    ).toEqual({
      status: 'ok',
      packages: [
        { name: 'n8n-nodes-alpha', version: null },
        { name: 'n8n-nodes-beta', version: '1.2.3' },
        { name: '@acme/n8n-nodes-gamma', version: '2.0.0-rc.1' },
      ],
    });
  });

  it('refuses ranges, bad names and duplicates instead of guessing', () => {
    expect(
      parseSpecs([
        'n8n-nodes-alpha@^1.0.0',
        '.hidden',
        'n8n-nodes-beta',
        'n8n-nodes-beta@1.0.0',
      ]),
    ).toEqual({
      status: 'invalid',
      problems: [
        'n8n-nodes-alpha@^1.0.0: not an exact version',
        '.hidden: not an npm package name',
        'n8n-nodes-beta@1.0.0: listed twice',
      ],
    });
  });

  it('refuses more than 100 packages', () => {
    const specs = Array.from({ length: 101 }, (_, i) => `n8n-nodes-p${i}`);
    expect(parseSpecs(specs)).toEqual({
      status: 'invalid',
      problems: ['at most 100 packages at a time'],
    });
  });
});

describe('printable', () => {
  it('replaces terminal control characters', () => {
    expect(printable('index.js\u001b[2J\u202e')).toBe('index.js?[2J?');
  });
});
