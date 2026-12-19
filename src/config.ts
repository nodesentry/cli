import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

const seconds = (fallback: number) =>
  z.coerce.number().positive().default(fallback);

const apiEnv = z.object({
  NODESENTRY_API_URL: z.url().default('https://api.nodesentry.io'),
});

const n8nFolderEnv = { N8N_USER_FOLDER: z.string().min(1).optional() };

const instanceEnv = apiEnv.extend({
  NODESENTRY_INSTANCE_ID: z.string().min(1),
  NODESENTRY_INSTANCE_TOKEN: z.string().min(1),
  NODESENTRY_REGISTRY_URL: z.url().default('https://registry.npmjs.org'),
  NODESENTRY_POLL_INTERVAL: seconds(300),
});

const n8nInstanceEnv = instanceEnv.extend(n8nFolderEnv);

const n8nAgentEnv = n8nInstanceEnv.extend({
  NODESENTRY_AUDIT_INTERVAL: seconds(3600),
  NODESENTRY_READY_TIMEOUT: seconds(600),
  NODESENTRY_N8N_BIN: z.string().min(1).default('n8n'),
  N8N_PORT: z.coerce.number().int().positive().default(5678),
  N8N_ENDPOINT_HEALTH: z.string().default('healthz'),
});

export type ApiConfig = {
  apiUrl: string;
};

type N8nFolder = {
  n8nFolder: string;
};

export type N8nLookupConfig = ApiConfig & N8nFolder;

export type InstanceConfig = ApiConfig & {
  instanceId: string;
  token: string;
  registryUrl: string;
  pollMs: number;
  childEnv: NodeJS.ProcessEnv;
};

export type N8nInstanceConfig = InstanceConfig & N8nFolder;

export type N8nAgentConfig = N8nInstanceConfig & {
  auditMs: number;
  readyTimeoutMs: number;
  n8nBin: string;
  readinessUrl: string;
};

export class ConfigError extends Error {}

function parse<T extends z.ZodType>(
  schema: T,
  env: NodeJS.ProcessEnv,
): z.output<T> {
  const parsed = schema.safeParse(env);
  if (parsed.success) return parsed.data;
  const keys = [...new Set(parsed.error.issues.map(({ path }) => path[0]))];
  throw new ConfigError(`Missing or invalid: ${keys.join(', ')}`);
}

function withoutAgentKeys(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.startsWith('NODESENTRY_')),
  );
}

function apiConfig(values: z.infer<typeof apiEnv>): ApiConfig {
  return { apiUrl: values.NODESENTRY_API_URL.replace(/\/$/, '') };
}

function n8nFolder(
  values: { N8N_USER_FOLDER?: string | undefined },
  env: NodeJS.ProcessEnv,
): N8nFolder {
  return {
    n8nFolder: join(values.N8N_USER_FOLDER ?? env.HOME ?? homedir(), '.n8n'),
  };
}

function instanceConfig(
  values: z.infer<typeof instanceEnv>,
  env: NodeJS.ProcessEnv,
): InstanceConfig {
  return {
    ...apiConfig(values),
    instanceId: values.NODESENTRY_INSTANCE_ID,
    token: values.NODESENTRY_INSTANCE_TOKEN,
    registryUrl: values.NODESENTRY_REGISTRY_URL.replace(/\/$/, ''),
    pollMs: values.NODESENTRY_POLL_INTERVAL * 1000,
    childEnv: withoutAgentKeys(env),
  };
}

export function loadN8nLookupConfig(
  env: NodeJS.ProcessEnv = process.env,
): N8nLookupConfig {
  const values = parse(apiEnv.extend(n8nFolderEnv), env);
  return { ...apiConfig(values), ...n8nFolder(values, env) };
}

export function loadN8nInstanceConfig(
  env: NodeJS.ProcessEnv = process.env,
): N8nInstanceConfig {
  const values = parse(n8nInstanceEnv, env);
  return { ...instanceConfig(values, env), ...n8nFolder(values, env) };
}

export function loadN8nAgentConfig(
  env: NodeJS.ProcessEnv = process.env,
): N8nAgentConfig {
  const values = parse(n8nAgentEnv, env);
  const healthPath = values.N8N_ENDPOINT_HEALTH.replace(/^\/?/, '/');
  return {
    ...instanceConfig(values, env),
    ...n8nFolder(values, env),
    auditMs: values.NODESENTRY_AUDIT_INTERVAL * 1000,
    readyTimeoutMs: values.NODESENTRY_READY_TIMEOUT * 1000,
    n8nBin: values.NODESENTRY_N8N_BIN,
    readinessUrl: `http://127.0.0.1:${values.N8N_PORT}${healthPath}/readiness`,
  };
}
