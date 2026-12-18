import { version } from '#package.json';

import { runAgent } from '~/agent';
import { ConfigError, loadAgentConfig } from '~/config';

const DEFAULT_N8N_COMMAND = ['/docker-entrypoint.sh'];

const USAGE = `Usage: nodesentry <command>

Commands:
  agent [-- <n8n command>]  Run n8n with the instance's allowlist, and keep it in step
                            with the NodeSentry policy. The n8n command defaults to
                            ${DEFAULT_N8N_COMMAND.join(' ')}.
  help                      Show this message
  version                   Print the version

The agent reads NODESENTRY_INSTANCE_ID and NODESENTRY_INSTANCE_TOKEN from the environment.
`;

export type Io = {
  out(text: string): void;
  err(text: string): void;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
};

async function agent(args: string[], io: Io): Promise<number> {
  const separator = args.indexOf('--');
  const extra = separator === -1 ? args : args.slice(0, separator);
  if (extra.length > 0) {
    io.err(`Unexpected arguments: ${extra.join(' ')}\n\n${USAGE}`);
    return 2;
  }
  const command =
    separator === -1 ? DEFAULT_N8N_COMMAND : args.slice(separator + 1);
  if (command.length === 0) {
    io.err(`No n8n command after --\n\n${USAGE}`);
    return 2;
  }
  try {
    const config = loadAgentConfig(io.env);
    const log = (message: string) =>
      io.err(`[nodesentry] ${message.replaceAll(config.token, '***')}\n`);
    return await runAgent(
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

export async function run(argv: string[], io: Io): Promise<number> {
  const [command, ...args] = argv;
  switch (command) {
    case 'agent':
      return agent(args, io);
    case 'version':
    case '--version':
      io.out(`${version}\n`);
      return 0;
    case undefined:
    case 'help':
    case '--help':
      io.out(USAGE);
      return 0;
    default:
      io.err(`Unknown command: ${command}\n\n${USAGE}`);
      return 2;
  }
}
