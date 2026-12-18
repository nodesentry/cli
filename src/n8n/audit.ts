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
): Promise<AuditDigest | undefined> {
  const { stdout } = await run(n8nBin, ['audit'], {
    env,
    timeout: 300_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return digestAudit(stdout);
}
