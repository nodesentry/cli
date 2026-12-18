import {
  type InventoryRequest,
  type PolicyResponse,
  errorResponse,
  inventoryRequest,
  policyResponse,
} from '@nodesentry/agent-contracts';

import type { InstanceConfig } from '~/config';

class ApiError extends Error {}

async function call(
  config: InstanceConfig,
  method: 'GET' | 'PUT',
  resource: string,
  body?: unknown,
): Promise<Response> {
  const url = `${config.apiUrl}/v1/instances/${encodeURIComponent(config.instanceId)}/${resource}`;
  const response = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${config.token}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch((error: unknown) => {
    throw new ApiError(`${method} ${resource} failed: ${String(error)}`);
  });
  if (response.ok) return response;
  const parsed = errorResponse.safeParse(
    await response.json().catch(() => undefined),
  );
  const code = parsed.success ? parsed.data.error : 'unexpected response';
  throw new ApiError(`${method} ${resource} got ${response.status} ${code}`);
}

export async function fetchPolicy(
  config: InstanceConfig,
): Promise<PolicyResponse> {
  const response = await call(config, 'GET', 'policy');
  const parsed = policyResponse.safeParse(await response.json());
  if (!parsed.success) throw new ApiError('GET policy returned a bad body');
  return parsed.data;
}

export async function pushInventory(
  config: InstanceConfig,
  inventory: InventoryRequest,
): Promise<void> {
  if (!inventoryRequest.safeParse(inventory).success) {
    throw new ApiError('the inventory does not match the contract');
  }
  await call(config, 'PUT', 'inventory', inventory);
}
