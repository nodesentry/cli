import type {
  FindingsResponse,
  PinsResponse,
} from '@nodesentry/agent-contracts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { Pin } from '~/pins';

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

const PACKAGE_ROUTE =
  /^\/v1\/packages\/((?:@[^/]+\/)?[^/]+)(?:\/versions\/([^/]+)\/findings)?$/;

export class FakeNodesentryApi {
  readonly host = 'api.test';
  readonly inventories: unknown[] = [];
  readonly authorizations: (string | null)[] = [];
  readonly pinRequests: unknown[] = [];
  readonly paths: string[] = [];
  readonly latest = new Map<string, string>();
  readonly findings = new Map<string, FindingsResponse>();
  readonly pins = new Map<string, PinsResponse['pins'][number]>();
  policy: unknown = { pins: [], unpinned: [] };
  policyStatus = 200;
  inventoryStatus = 204;
  rateLimited = false;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    this.authorizations.push(request.headers.get('authorization'));
    this.paths.push(url.pathname);
    if (this.rateLimited) return json({ error: 'rate_limited' }, 429);
    const lookup = PACKAGE_ROUTE.exec(url.pathname);
    if (lookup) return this.lookup(lookup.slice(1));
    if (url.pathname === '/v1/pins' && request.method === 'POST') {
      return this.pin(await request.json());
    }
    if (url.pathname === '/v1/instances/inst-1/policy') {
      return this.policyStatus === 200
        ? json(this.policy)
        : json({ error: 'license_inactive' }, this.policyStatus);
    }
    if (url.pathname === '/v1/instances/inst-1/inventory') {
      if (this.inventoryStatus !== 204) {
        return json({ error: 'unauthorized' }, this.inventoryStatus);
      }
      this.inventories.push(await request.json());
      return new Response(null, { status: 204 });
    }
    return json({ error: 'not_found' }, 404);
  }

  private lookup([encodedName, encodedVersion]: (string | undefined)[]) {
    const name = decodeURIComponent(encodedName ?? '');
    if (encodedVersion === undefined) {
      const latestVersion = this.latest.get(name);
      return latestVersion
        ? json({ name, latestVersion, versions: [] })
        : json({ error: 'not_found' }, 404);
    }
    const found = this.findings.get(
      `${name}@${decodeURIComponent(encodedVersion)}`,
    );
    return found ? json(found) : json({ error: 'not_found' }, 404);
  }

  private pin(body: unknown): Response {
    this.pinRequests.push(body);
    const { packages } = body as {
      packages: { name: string; version: string | null }[];
    };
    const pins = packages.map(
      ({ name, version }) =>
        this.pins.get(name) ?? { status: 'not_tracked', name, version },
    );
    return json({ pins });
  }
}

export class FakeNpmRegistry {
  readonly host = 'registry.test';
  private readonly integrity = new Map<string, string>();

  publish(...pins: Pin[]): void {
    for (const pin of pins) {
      this.integrity.set(`${pin.name}/${pin.version}`, pin.checksum);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const key = decodeURIComponent(new URL(request.url).pathname.slice(1));
    const integrity = this.integrity.get(key);
    return integrity
      ? json({ dist: { integrity } })
      : json({ error: 'not found' }, 404);
  }
}

export class FakeN8nHealth {
  readonly host = '127.0.0.1:5678';
  constructor(private readonly n8nFolder: string) {}

  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== '/healthz/readiness') {
      return new Response(null, { status: 404 });
    }
    if (!existsSync(join(this.n8nFolder, 'ready'))) {
      throw new TypeError('fetch failed');
    }
    return json({ status: 'ok' });
  }
}

type Fake = { host: string; fetch(request: Request): Promise<Response> };

export function routeFetch(fakes: Fake[]): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const fake = fakes.find(({ host }) => host === new URL(request.url).host);
    if (!fake) throw new Error(`Unexpected request in tests: ${request.url}`);
    return fake.fetch(request);
  };
}
