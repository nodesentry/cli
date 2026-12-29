import { type PolicyResponse, exactPackage } from '@nodesentry/agent-contracts';

export type Pin = PolicyResponse['pins'][number];

export type PackageList = Pin[] | 'as_installed';

const INTEGRITY = /^sha(?:256|384|512)-[A-Za-z0-9+/]+={0,2}$/;

export function isWritable(pin: Pin): boolean {
  return exactPackage.safeParse(pin).success && INTEGRITY.test(pin.checksum);
}

export function pinKey(pin: Pin): string {
  return `${describe(pin)}#${pin.checksum}`;
}

export function packageList(pins: readonly Pin[]): Pin[] {
  return pins
    .map(({ name, version, checksum }) => ({ name, version, checksum }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function sameList(a: PackageList, b: PackageList): boolean {
  if (a === 'as_installed' || b === 'as_installed') return a === b;
  return JSON.stringify(packageList(a)) === JSON.stringify(packageList(b));
}

export function describe(pin: Pick<Pin, 'name' | 'version'>): string {
  return `${pin.name}@${pin.version}`;
}
