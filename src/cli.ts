import { version } from '#package.json';

import type { Io } from '~/io';
import { N8N_USAGE, runN8n } from '~/n8n/cli';

const USAGE = `Usage: nodesentry <platform> <command>
       nodesentry help | version

Platforms and commands:
${N8N_USAGE}

The agent reads NODESENTRY_INSTANCE_ID and NODESENTRY_INSTANCE_TOKEN from the environment.
`;

export async function run(argv: string[], io: Io): Promise<number> {
  const [command, ...args] = argv;
  switch (command) {
    case 'n8n':
      return runN8n(args, io, USAGE);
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
