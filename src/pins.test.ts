import { describe, expect, it } from 'vitest';

import { isWritable, packageList, sameList } from '~/pins';

const alpha = {
  name: 'n8n-nodes-alpha',
  version: '1.0.0',
  checksum: 'sha512-YWxwaGE=',
};
const beta = {
  name: '@acme/n8n-nodes-beta',
  version: '2.0.0',
  checksum: 'sha512-YmV0YQ==',
};

describe('isWritable', () => {
  it('accepts an exact version with an npm integrity checksum', () => {
    expect(isWritable(alpha)).toBe(true);
  });

  it.each([
    ['an empty checksum', { ...alpha, checksum: '' }],
    [
      'a checksum that is not an integrity string',
      { ...alpha, checksum: 'abc123' },
    ],
    ['a version range', { ...alpha, version: '^1.0.0' }],
    ['a name that is not a package name', { ...alpha, name: '../evil' }],
  ])('refuses %s', (_case, pin) => {
    expect(isWritable(pin)).toBe(false);
  });
});

describe('packageList', () => {
  it('sorts by name and keeps only the fields n8n reads', () => {
    expect(packageList([{ ...alpha, extra: 1 } as typeof alpha, beta])).toEqual(
      [beta, alpha],
    );
  });
});

describe('sameList', () => {
  it('ignores order', () => {
    expect(sameList([alpha, beta], [beta, alpha])).toBe(true);
  });

  it('sees a changed checksum', () => {
    expect(sameList([alpha], [{ ...alpha, checksum: 'sha512-b3RoZXI=' }])).toBe(
      false,
    );
  });
});
