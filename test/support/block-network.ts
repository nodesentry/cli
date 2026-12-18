import net from 'node:net';
import tls from 'node:tls';
import { afterEach, expect } from 'vitest';

const attempts: string[] = [];

function refuse(kind: string, target: unknown): never {
  const description = `${kind} ${String(target)}`;
  attempts.push(description);
  throw new Error(`Outbound network is blocked in tests: ${description}`);
}

const originalConnect = net.Socket.prototype.connect;

function isLocalPipe(target: unknown): boolean {
  return (
    typeof target === 'string' ||
    (typeof target === 'object' && target !== null && 'path' in target)
  );
}

function guardedConnect(this: net.Socket, ...args: unknown[]): net.Socket {
  const [target] = args;
  if (isLocalPipe(target)) {
    return Reflect.apply(originalConnect, this, args);
  }
  return refuse('socket', JSON.stringify(target));
}

net.Socket.prototype.connect = guardedConnect as typeof originalConnect;

tls.connect = ((...args: unknown[]) =>
  refuse('tls', JSON.stringify(args[0]))) as typeof tls.connect;

globalThis.fetch = async (input: Parameters<typeof fetch>[0]) =>
  refuse('fetch', input instanceof Request ? input.url : input);

export function drainNetworkAttempts(): string[] {
  return attempts.splice(0);
}

afterEach(() => {
  const made = drainNetworkAttempts();
  expect(made, 'test attempted outbound network').toEqual([]);
});
