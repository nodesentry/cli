import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';

const run = promisify(execFile);

const report = z.object({
  risk: z.string(),
  sections: z.array(
    z.object({
      title: z.string(),
      location: z.array(z.unknown()).optional(),
    }),
  ),
});

const fullAudit = z.record(z.string(), report);

export type AuditDigest = Record<
  string,
  { risk: string; sections: { title: string; location: null[] }[] }
>;

export function digestAudit(stdout: string): AuditDigest | undefined {
  const start = stdout.search(/^\{/m);
  if (start === -1) {
    return stdout.includes('No security issues found') ? {} : undefined;
  }
  const parsed = fullAudit.safeParse(JSON.parse(stdout.slice(start).trim()));
  if (!parsed.success) return undefined;
  return Object.fromEntries(
    Object.entries(parsed.data).map(([key, { risk, sections }]) => [
      key,
      {
        risk,
        sections: sections.map(({ title, location }) => ({
          title,
          location: Array<null>(location?.length ?? 1).fill(null),
        })),
      },
    ]),
  );
}

export async function runAudit(
  n8nBin: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
): Promise<AuditDigest | undefined> {
  signal.throwIfAborted();
  const audit = run(n8nBin, ['audit'], {
    env,
    killSignal: 'SIGKILL',
    timeout: 300_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  const kill = () => audit.child.kill('SIGKILL');
  signal.addEventListener('abort', kill, { once: true });
  try {
    const { stdout } = await audit;
    return digestAudit(stdout);
  } finally {
    signal.removeEventListener('abort', kill);
  }
}
