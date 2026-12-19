import { type PinsRequest, exactPackage } from '@nodesentry/agent-contracts';

import { describe } from '~/pins';

const MAX_PACKAGES = 100;

export type Wanted = PinsRequest['packages'][number];

type ParsedSpecs =
  | { status: 'ok'; packages: Wanted[] }
  | { status: 'invalid'; problems: string[] };

function parseSpec(spec: string): Wanted | string {
  const at = spec.lastIndexOf('@');
  const [name, version] =
    at > 0 ? [spec.slice(0, at), spec.slice(at + 1)] : [spec, null];
  if (!exactPackage.shape.name.safeParse(name).success) {
    return `${spec}: not an npm package name`;
  }
  if (
    version !== null &&
    !exactPackage.shape.version.safeParse(version).success
  ) {
    return `${spec}: not an exact version`;
  }
  return { name, version };
}

export function parseSpecs(specs: readonly string[]): ParsedSpecs {
  const byName = new Map<string, Wanted>();
  const problems: string[] = [];
  for (const spec of specs) {
    const parsed = parseSpec(spec);
    if (typeof parsed === 'string') problems.push(parsed);
    else if (byName.has(parsed.name)) problems.push(`${spec}: listed twice`);
    else byName.set(parsed.name, parsed);
  }
  if (byName.size > MAX_PACKAGES) {
    problems.push(`at most ${MAX_PACKAGES} packages at a time`);
  }
  return problems.length > 0
    ? { status: 'invalid', problems }
    : { status: 'ok', packages: [...byName.values()] };
}

export function printable(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}]/gu, '?');
}

export function spec({ name, version }: Wanted): string {
  return printable(version === null ? name : describe({ name, version }));
}
