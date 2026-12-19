import { version } from '#package.json';

import { ApiError } from '~/api';
import { ConfigError } from '~/config';
import { CommandError, type Io } from '~/io';
import { N8N_USAGE, runN8n } from '~/n8n/cli';

const USAGE = `Usage: nodesentry <platform> <command>
       nodesentry help | version

Platforms and commands:
${N8N_USAGE}

The agent and push read NODESENTRY_INSTANCE_ID and NODESENTRY_INSTANCE_TOKEN from the environment.
`;

function failure(error: unknown): { message: string; exitCode: number } {
  if (error instanceof CommandError) {
    return { message: error.message, exitCode: error.exitCode };
  }
  if (error instanceof ConfigError) {
    return { message: `[nodesentry] ${error.message}`, exitCode: 2 };
  }
  if (error instanceof ApiError) {
    return { message: `[nodesentry] ${error.message}`, exitCode: 1 };
  }
  throw error;
}

export async function run(argv: string[], io: Io): Promise<number> {
  const [command, ...args] = argv;
  switch (command) {
    case 'n8n':
      try {
        return await runN8n(args, io, USAGE);
      } catch (error) {
        const { message, exitCode } = failure(error);
        io.err(`${message}\n`);
        return exitCode;
      }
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
      io.err(`Unknown platform or command: ${command}\n\n${USAGE}`);
      return 2;
  }
}
