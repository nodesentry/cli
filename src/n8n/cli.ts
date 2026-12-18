import { ConfigError, loadN8nAgentConfig } from '~/config';
import type { Io } from '~/io';
import { runN8nAgent } from '~/n8n/agent';

const DEFAULT_COMMAND = ['/docker-entrypoint.sh'];

export const N8N_USAGE = `  n8n agent [-- <command>]  Run n8n with the instance's allowlist, and keep it in step
                            with the NodeSentry policy. <command> starts n8n and
                            defaults to ${DEFAULT_COMMAND.join(' ')}.`;

async function agent(args: string[], io: Io, usage: string): Promise<number> {
  const separator = args.indexOf('--');
  const extra = separator === -1 ? args : args.slice(0, separator);
  if (extra.length > 0) {
    io.err(`Unexpected arguments: ${extra.join(' ')}\n\n${usage}`);
    return 2;
  }
  const command =
    separator === -1 ? DEFAULT_COMMAND : args.slice(separator + 1);
  if (command.length === 0) {
    io.err(`No n8n command after --\n\n${usage}`);
    return 2;
  }
  try {
    const config = loadN8nAgentConfig(io.env);
    const log = (message: string) =>
      io.err(`[nodesentry] ${message.replaceAll(config.token, '***')}\n`);
    return await runN8nAgent(
      config,
      command,
      log,
      io.signal ?? new AbortController().signal,
    );
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    io.err(`[nodesentry] ${error.message}\n`);
    return 2;
  }
}

export async function runN8n(
  args: string[],
  io: Io,
  usage: string,
): Promise<number> {
  const [command, ...rest] = args;
  if (command === 'agent') return agent(rest, io, usage);
  io.err(
    command === undefined
      ? `Missing n8n command\n\n${usage}`
      : `Unknown n8n command: ${command}\n\n${usage}`,
  );
  return 2;
}
