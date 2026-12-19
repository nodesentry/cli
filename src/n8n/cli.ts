import { loadN8nAgentConfig } from '~/config';
import type { Io } from '~/io';
import { runN8nAgent } from '~/n8n/agent';
import { allowlist, findings, inventory, push } from '~/n8n/commands';

const DEFAULT_COMMAND = ['/docker-entrypoint.sh'];

export const N8N_USAGE = `  n8n inventory             List the community packages installed in this n8n.
  n8n findings [<pkg>...]   Look up NodeSentry's risk indicators for each package.
  n8n allowlist [<pkg>...]  Print an N8N_COMMUNITY_PACKAGES value that pins each
                            package to an exact version and its checksum.
  n8n push                  Send this n8n's installed packages to its NodeSentry
                            instance.
  n8n agent [-- <command>]  Run n8n with the instance's allowlist, and keep it in step
                            with the NodeSentry policy. <command> starts n8n and
                            defaults to ${DEFAULT_COMMAND.join(' ')}.

  <pkg> is <name> or <name>@<version>. Without <pkg>, a command uses the
  packages installed in N8N_USER_FOLDER/.n8n (default: your home folder).`;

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
  const config = loadN8nAgentConfig(io.env);
  const log = (message: string) =>
    io.err(`[nodesentry] ${message.replaceAll(config.token, '***')}\n`);
  return runN8nAgent(
    config,
    command,
    log,
    io.signal ?? new AbortController().signal,
  );
}

export function runN8n(args: string[], io: Io, usage: string): Promise<number> {
  const [name, ...rest] = args;
  const withoutArgs = (command: (io: Io) => Promise<number>) => {
    if (rest.length === 0) return command(io);
    io.err(`Unexpected arguments: ${rest.join(' ')}\n\n${usage}`);
    return Promise.resolve(2);
  };
  switch (name) {
    case 'agent':
      return agent(rest, io, usage);
    case 'inventory':
      return withoutArgs(inventory);
    case 'push':
      return withoutArgs(push);
    case 'findings':
      return findings(rest, io);
    case 'allowlist':
      return allowlist(rest, io);
  }
  io.err(
    name === undefined
      ? `Missing n8n command\n\n${usage}`
      : `Unknown n8n command: ${name}\n\n${usage}`,
  );
  return Promise.resolve(2);
}
