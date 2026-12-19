import {
  type FindingsResponse,
  type InventoryRequest,
  type PackageResponse,
  type PinsRequest,
  type PinsResponse,
  type PolicyResponse,
  errorResponse,
  findingsResponse,
  inventoryRequest,
  packageResponse,
  pinsResponse,
  policyResponse,
} from '@nodesentry/agent-contracts';
import type { z } from 'zod';

import type { ApiConfig, InstanceConfig } from '~/config';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

type Call = {
  method: 'GET' | 'PUT' | 'POST';
  path: string;
  token?: string;
  body?: unknown;
};

async function call(
  config: ApiConfig,
  { method, path, token, body }: Call,
): Promise<Response> {
  const response = await fetch(`${config.apiUrl}/v1/${path}`, {
    method,
    headers: {
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch((error: unknown) => {
    throw new ApiError(`${method} ${path} failed: ${String(error)}`);
  });
  if (response.ok) return response;
  if (response.status === 429) {
    throw new ApiError(`${method} ${path} was rate limited, try again later`);
  }
  const parsed = errorResponse.safeParse(
    await response.json().catch(() => undefined),
  );
  const code = parsed.success ? parsed.data.error : 'unexpected response';
  throw new ApiError(
    `${method} ${path} got ${response.status} ${code}`,
    response.status,
  );
}

async function read<T extends z.ZodType>(
  config: ApiConfig,
  request: Call,
  schema: T,
): Promise<z.output<T>> {
  const parsed = schema.safeParse(await (await call(config, request)).json());
  if (!parsed.success) {
    throw new ApiError(`${request.method} ${request.path} returned a bad body`);
  }
  return parsed.data;
}

function unlessNotFound<T>(lookup: Promise<T>): Promise<T | null> {
  return lookup.catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
}

function packagePath(name: string): string {
  const encoded = name
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/^%40/, '@'))
    .join('/');
  return `packages/${encoded}`;
}

function instancePath(config: InstanceConfig, resource: string): string {
  return `instances/${encodeURIComponent(config.instanceId)}/${resource}`;
}

export function fetchPolicy(config: InstanceConfig): Promise<PolicyResponse> {
  return read(
    config,
    {
      method: 'GET',
      path: instancePath(config, 'policy'),
      token: config.token,
    },
    policyResponse,
  );
}

export async function pushInventory(
  config: InstanceConfig,
  inventory: InventoryRequest,
): Promise<void> {
  if (!inventoryRequest.safeParse(inventory).success) {
    throw new ApiError('the inventory does not match the contract');
  }
  await call(config, {
    method: 'PUT',
    path: instancePath(config, 'inventory'),
    token: config.token,
    body: inventory,
  });
}

export function fetchPackage(
  config: ApiConfig,
  name: string,
): Promise<PackageResponse | null> {
  return unlessNotFound(
    read(config, { method: 'GET', path: packagePath(name) }, packageResponse),
  );
}

export function fetchFindings(
  config: ApiConfig,
  name: string,
  version: string,
): Promise<FindingsResponse | null> {
  const path = `${packagePath(name)}/versions/${encodeURIComponent(version)}/findings`;
  return unlessNotFound(
    read(config, { method: 'GET', path }, findingsResponse),
  );
}

export function fetchPins(
  config: ApiConfig,
  packages: PinsRequest['packages'],
): Promise<PinsResponse> {
  return read(
    config,
    { method: 'POST', path: 'pins', body: { packages } },
    pinsResponse,
  );
}
