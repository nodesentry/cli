import { z } from 'zod';

import type { Pin } from '~/pins';

const versionDocument = z.object({
  dist: z.object({ integrity: z.string() }),
});

type Verification =
  | { status: 'verified' }
  | { status: 'mismatch' }
  | { status: 'unavailable'; reason: string };

export async function verifyPin(
  registryUrl: string,
  pin: Pin,
): Promise<Verification> {
  const name = pin.name.replace('/', '%2f');
  const url = `${registryUrl}/${name}/${encodeURIComponent(pin.version)}`;
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      return { status: 'unavailable', reason: `HTTP ${response.status}` };
    }
    const parsed = versionDocument.safeParse(await response.json());
    if (!parsed.success) {
      return { status: 'unavailable', reason: 'no dist.integrity' };
    }
    return parsed.data.dist.integrity === pin.checksum
      ? { status: 'verified' }
      : { status: 'mismatch' };
  } catch (error) {
    return { status: 'unavailable', reason: String(error) };
  }
}
