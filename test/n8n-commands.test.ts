import type { Finding, FindingsResponse } from '@nodesentry/agent-contracts';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { run } from '~/cli';

import { FakeNodesentryApi, routeFetch } from './support/fakes';

const TOKEN = 'nsi_test-instance-token';
const homes: string[] = [];

afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(
    homes.splice(0).map((home) => rm(home, { recursive: true, force: true })),
  );
});

async function setup(installed?: Record<string, string>) {
  const home = await mkdtemp(join(tmpdir(), 'nodesentry-cmd-'));
  homes.push(home);
  if (installed) {
    await mkdir(join(home, '.n8n', 'nodes'), { recursive: true });
    await writeFile(
      join(home, '.n8n', 'nodes', 'package.json'),
      JSON.stringify({ name: 'installed-nodes', dependencies: installed }),
    );
  }
  const api = new FakeNodesentryApi();
  vi.stubGlobal('fetch', routeFetch([api]));
  const env: NodeJS.ProcessEnv = {
    N8N_USER_FOLDER: home,
    NODESENTRY_API_URL: 'http://api.test',
  };
  const nodesentry = async (...argv: string[]) => {
    let out = '';
    let err = '';
    const code = await run(['n8n', ...argv], {
      out: (text) => (out += text),
      err: (text) => (err += text),
      env,
    });
    return { code, out, err };
  };
  return { api, env, home, nodesentry };
}

function finding(overrides: Partial<Finding>): Finding {
  return {
    ruleId: 'net-host',
    category: 'risk-indicator',
    severity: 4,
    file: 'dist/index.js',
    line: 12,
    evidence: null,
    ...overrides,
  };
}

function scanned(
  name: string,
  version: string,
  findings: Finding[],
): FindingsResponse {
  return { name, version, status: 'scanned', analyzerVersion: 3, findings };
}

function store(api: FakeNodesentryApi, response: FindingsResponse) {
  api.findings.set(`${response.name}@${response.version}`, response);
}

describe('nodesentry n8n inventory', () => {
  it('lists the installed community packages by name', async () => {
    const { nodesentry, api } = await setup({
      'n8n-nodes-zeta': '1.0.0',
      '@acme/n8n-nodes-beta': '2.0.0',
    });

    expect(await nodesentry('inventory')).toEqual({
      code: 0,
      out: '@acme/n8n-nodes-beta@2.0.0\nn8n-nodes-zeta@1.0.0\n',
      err: '',
    });
    expect(api.paths).toEqual([]);
  });

  it('fails when the n8n install cannot be read', async () => {
    const { nodesentry } = await setup();

    const result = await nodesentry('inventory');

    expect(result.code).toBe(1);
    expect(result.err).toContain('Cannot read the n8n install');
    expect(result.err).toContain('N8N_USER_FOLDER');
  });
});

describe('nodesentry n8n findings', () => {
  it('lists risk indicators for each installed package and exits 1', async () => {
    const { nodesentry, api } = await setup({
      'n8n-nodes-alpha': '1.0.0',
      '@acme/n8n-nodes-beta': '2.0.0',
    });
    store(
      api,
      scanned('n8n-nodes-alpha', '1.0.0', [
        finding({ ruleId: 'child-process', severity: 5 }),
        finding({
          ruleId: 'old-dep',
          category: 'vulnerable',
          severity: 3,
          file: null,
          line: null,
        }),
        finding({ ruleId: 'uses-fetch', category: 'info', severity: 1 }),
      ]),
    );
    store(
      api,
      scanned('@acme/n8n-nodes-beta', '2.0.0', [
        finding({
          ruleId: 'no-license',
          category: 'hygiene',
          severity: 1,
          line: null,
        }),
      ]),
    );

    const result = await nodesentry('findings');

    expect(result.code).toBe(1);
    expect(result.out).toBe(
      [
        '@acme/n8n-nodes-beta@2.0.0  1 hygiene',
        '  severity 1  hygiene  no-license  dist/index.js',
        'n8n-nodes-alpha@1.0.0  1 risk indicator, 1 vulnerable',
        '  severity 5  risk indicator  child-process  dist/index.js:12',
        '  severity 3  vulnerable  old-dep',
        '',
        'Checked 2: 1 with risk indicators or vulnerabilities, 0 not verified, 1 with none found.',
        '',
      ].join('\n'),
    );
    expect(result.out).not.toMatch(/malicious/i);
    expect(api.paths).toEqual([
      '/v1/packages/@acme/n8n-nodes-beta/versions/2.0.0/findings',
      '/v1/packages/n8n-nodes-alpha/versions/1.0.0/findings',
    ]);
  });

  it('exits 0 when every package was analyzed and none has a risk indicator', async () => {
    const { nodesentry, api } = await setup();
    store(api, scanned('n8n-nodes-alpha', '1.0.0', []));

    expect(await nodesentry('findings', 'n8n-nodes-alpha@1.0.0')).toEqual({
      code: 0,
      out: 'n8n-nodes-alpha@1.0.0  no risk indicators found\n\nChecked 1: 0 with risk indicators or vulnerabilities, 0 not verified, 1 with none found.\n',
      err: '',
    });
  });

  it('looks up the latest version of a package named without one', async () => {
    const { nodesentry, api } = await setup();
    api.latest.set('@acme/n8n-nodes-beta', '2.1.0');
    store(api, scanned('@acme/n8n-nodes-beta', '2.1.0', []));

    const result = await nodesentry('findings', '@acme/n8n-nodes-beta');

    expect(result.code).toBe(0);
    expect(result.out).toContain(
      '@acme/n8n-nodes-beta@2.1.0  no risk indicators found',
    );
    expect(api.paths).toEqual([
      '/v1/packages/@acme/n8n-nodes-beta',
      '/v1/packages/@acme/n8n-nodes-beta/versions/2.1.0/findings',
    ]);
  });

  it('counts untracked and unanalyzed packages as not verified, never as clean', async () => {
    const { nodesentry, api } = await setup();
    store(api, {
      name: 'n8n-nodes-pending',
      version: '1.0.0',
      status: 'pending',
      analyzerVersion: null,
      findings: [],
    });

    const result = await nodesentry(
      'findings',
      'n8n-nodes-unknown',
      'n8n-nodes-pending@1.0.0',
    );

    expect(result.code).toBe(1);
    expect(result.out).toBe(
      [
        'n8n-nodes-unknown  not tracked by NodeSentry',
        'n8n-nodes-pending@1.0.0  not analyzed yet',
        '',
        'Checked 2: 0 with risk indicators or vulnerabilities, 2 not verified, 0 with none found.',
        '',
      ].join('\n'),
    );
  });

  it('replaces control characters in what the API returns', async () => {
    const { nodesentry, api } = await setup();
    store(
      api,
      scanned('n8n-nodes-alpha', '1.0.0', [
        finding({ file: 'index.js\u001b]0;owned\u0007', line: null }),
      ]),
    );

    const result = await nodesentry('findings', 'n8n-nodes-alpha@1.0.0');

    expect(result.out).toContain(
      '  severity 4  risk indicator  net-host  index.js?]0;owned?\n',
    );
    expect(result.out).not.toContain('\u001b');
  });

  it('refuses a version range before calling the API', async () => {
    const { nodesentry, api } = await setup();

    expect(await nodesentry('findings', 'n8n-nodes-alpha@^1.0.0')).toEqual({
      code: 2,
      out: '',
      err: 'n8n-nodes-alpha@^1.0.0: not an exact version\n',
    });
    expect(api.paths).toEqual([]);
  });

  it('stops with exit 1 when the API rate limits it', async () => {
    const { nodesentry, api } = await setup();
    api.rateLimited = true;

    const result = await nodesentry('findings', 'n8n-nodes-alpha@1.0.0');

    expect(result.code).toBe(1);
    expect(result.err).toContain('was rate limited, try again later');
  });
});

describe('nodesentry n8n allowlist', () => {
  const found = {
    status: 'found' as const,
    analysis: 'scanned' as const,
    pickedLatest: false,
    vetted: false,
  };

  it('prints the pins for the installed packages', async () => {
    const { nodesentry, api } = await setup({ 'n8n-nodes-alpha': '1.0.0' });
    api.pins.set('n8n-nodes-alpha', {
      ...found,
      name: 'n8n-nodes-alpha',
      version: '1.0.0',
      integrity: 'sha512-AAA=',
    });

    const result = await nodesentry('allowlist');

    expect(result.code).toBe(0);
    expect(JSON.parse(result.out)).toEqual([
      { name: 'n8n-nodes-alpha', version: '1.0.0', checksum: 'sha512-AAA=' },
    ]);
    expect(result.err).toBe('Pinned 1 of 1 packages.\n');
    expect(api.pinRequests).toEqual([
      { packages: [{ name: 'n8n-nodes-alpha', version: '1.0.0' }] },
    ]);
  });

  it('leaves out what it cannot pin, says why, and exits 1', async () => {
    const { nodesentry, api } = await setup();
    api.pins.set('@acme/n8n-nodes-beta', {
      ...found,
      name: '@acme/n8n-nodes-beta',
      version: '2.1.0',
      integrity: 'sha512-BBB=',
      pickedLatest: true,
      analysis: 'pending',
    });
    api.pins.set('n8n-nodes-gone', {
      status: 'unpublished',
      name: 'n8n-nodes-gone',
      version: '1.0.0',
    });

    const result = await nodesentry(
      'allowlist',
      '@acme/n8n-nodes-beta',
      'n8n-nodes-gone@1.0.0',
      'n8n-nodes-unknown',
    );

    expect(result.code).toBe(1);
    expect(JSON.parse(result.out)).toEqual([
      {
        name: '@acme/n8n-nodes-beta',
        version: '2.1.0',
        checksum: 'sha512-BBB=',
      },
    ]);
    expect(result.err).toBe(
      [
        '@acme/n8n-nodes-beta@2.1.0: latest version, not analyzed yet',
        'n8n-nodes-gone@1.0.0: removed from npm, left out',
        'n8n-nodes-unknown: not tracked by NodeSentry, left out',
        'Pinned 1 of 3 packages.',
        '',
      ].join('\n'),
    );
    expect(api.pinRequests).toEqual([
      {
        packages: [
          { name: '@acme/n8n-nodes-beta', version: null },
          { name: 'n8n-nodes-gone', version: '1.0.0' },
          { name: 'n8n-nodes-unknown', version: null },
        ],
      },
    ]);
  });
});

describe('nodesentry n8n push', () => {
  it('sends the installed packages to the instance with its token', async () => {
    const { nodesentry, api, env } = await setup({
      'n8n-nodes-alpha': '1.0.0',
    });
    env.NODESENTRY_INSTANCE_ID = 'inst-1';
    env.NODESENTRY_INSTANCE_TOKEN = TOKEN;

    expect(await nodesentry('push')).toEqual({
      code: 0,
      out: 'Sent 1 packages to instance inst-1.\n',
      err: '',
    });
    expect(api.inventories).toEqual([
      { packages: [{ name: 'n8n-nodes-alpha', version: '1.0.0' }] },
    ]);
    expect(api.authorizations).toEqual([`Bearer ${TOKEN}`]);
  });

  it('needs the instance id and token', async () => {
    const { nodesentry, api } = await setup({ 'n8n-nodes-alpha': '1.0.0' });

    const result = await nodesentry('push');

    expect(result.code).toBe(2);
    expect(result.err).toContain('NODESENTRY_INSTANCE_ID');
    expect(api.paths).toEqual([]);
  });

  it('reports a refused token without printing it', async () => {
    const { nodesentry, api, env } = await setup({
      'n8n-nodes-alpha': '1.0.0',
    });
    env.NODESENTRY_INSTANCE_ID = 'inst-1';
    env.NODESENTRY_INSTANCE_TOKEN = TOKEN;
    api.inventoryStatus = 401;

    const result = await nodesentry('push');

    expect(result).toEqual({
      code: 1,
      out: '',
      err: '[nodesentry] PUT instances/inst-1/inventory got 401 unauthorized\n',
    });
  });
});
