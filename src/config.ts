import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

const seconds = (fallback: number) =>
  z.coerce.number().positive().default(fallback);

const agentEnv = z.object({
  NODESENTRY_INSTANCE_ID: z.string().min(1),
  NODESENTRY_INSTANCE_TOKEN: z.string().min(1),
  NODESENTRY_API_URL: z.url().default('https://api.nodesentry.io'),
  NODESENTRY_REGISTRY_URL: z.url().default('https://registry.npmjs.org'),
  NODESENTRY_POLL_INTERVAL: seconds(300),
  NODESENTRY_AUDIT_INTERVAL: seconds(3600),
  NODESENTRY_READY_TIMEOUT: seconds(600),
  NODESENTRY_N8N_BIN: z.string().min(1).default('n8n'),
  N8N_USER_FOLDER: z.string().min(1).optional(),
  N8N_PORT: z.coerce.number().int().positive().default(5678),
  N8N_ENDPOINT_HEALTH: z.string().default('healthz'),
});

export type AgentConfig = {
  instanceId: string;
  token: string;
  apiUrl: string;
  registryUrl: string;
  pollMs: number;
  auditMs: number;
  readyTimeoutMs: number;
  n8nBin: string;
  n8nFolder: string;
  readinessUrl: string;
  childEnv: NodeJS.ProcessEnv;
};

export class ConfigError extends Error {}

function withoutAgentKeys(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.startsWith('NODESENTRY_')),
  );
}

export function loadAgentConfig(
  env: NodeJS.ProcessEnv = process.env,
): AgentConfig {
  const parsed = agentEnv.safeParse(env);
  if (!parsed.success) {
    const keys = [...new Set(parsed.error.issues.map(({ path }) => path[0]))];
    throw new ConfigError(`Missing or invalid: ${keys.join(', ')}`);
  }
  const values = parsed.data;
  const healthPath = values.N8N_ENDPOINT_HEALTH.replace(/^\/?/, '/');
  return {
    instanceId: values.NODESENTRY_INSTANCE_ID,
    token: values.NODESENTRY_INSTANCE_TOKEN,
    apiUrl: values.NODESENTRY_API_URL.replace(/\/$/, ''),
    registryUrl: values.NODESENTRY_REGISTRY_URL.replace(/\/$/, ''),
    pollMs: values.NODESENTRY_POLL_INTERVAL * 1000,
    auditMs: values.NODESENTRY_AUDIT_INTERVAL * 1000,
    readyTimeoutMs: values.NODESENTRY_READY_TIMEOUT * 1000,
    n8nBin: values.NODESENTRY_N8N_BIN,
    n8nFolder: join(values.N8N_USER_FOLDER ?? env.HOME ?? homedir(), '.n8n'),
    readinessUrl: `http://127.0.0.1:${values.N8N_PORT}${healthPath}/readiness`,
    childEnv: withoutAgentKeys(env),
  };
}
