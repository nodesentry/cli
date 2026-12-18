import { version } from '#package.json';

const USAGE = `Usage: nodesentry <command>

Commands:
  help       Show this message
  version    Print the version
`;

export type Output = { out(text: string): void; err(text: string): void };

export async function run(argv: string[], output: Output): Promise<number> {
  const [command] = argv;
  switch (command) {
    case 'version':
    case '--version':
      output.out(`${version}\n`);
      return 0;
    case undefined:
    case 'help':
    case '--help':
      output.out(USAGE);
      return 0;
    default:
      output.err(`Unknown command: ${command}\n\n${USAGE}`);
      return 2;
  }
}
