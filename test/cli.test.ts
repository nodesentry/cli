import { describe, expect, it } from 'vitest';

import { run } from '~/cli';

async function nodesentry(...argv: string[]) {
  let out = '';
  let err = '';
  const code = await run(argv, {
    out: (text) => (out += text),
    err: (text) => (err += text),
  });
  return { code, out, err };
}

describe('nodesentry', () => {
  it('prints usage with no command', async () => {
    const result = await nodesentry();
    expect(result.code).toBe(0);
    expect(result.out).toContain('Usage: nodesentry <platform> <command>');
  });

  it('prints the package version', async () => {
    expect(await nodesentry('version')).toEqual({
      code: 0,
      out: '0.3.1\n',
      err: '',
    });
  });

  it('refuses an n8n command it does not know', async () => {
    const result = await nodesentry('n8n', 'frobnicate');
    expect(result.code).toBe(2);
    expect(result.err).toContain('Unknown n8n command: frobnicate');
  });

  it('refuses the old platform-less agent command', async () => {
    const result = await nodesentry('agent');
    expect(result.code).toBe(2);
    expect(result.err).toContain('Unknown platform or command: agent');
  });

  it('refuses an unknown command with exit code 2', async () => {
    const result = await nodesentry('frobnicate');
    expect(result.code).toBe(2);
    expect(result.err).toContain('Unknown platform or command: frobnicate');
  });
});
