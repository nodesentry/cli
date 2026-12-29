import { type ChildProcess, spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

import type { Log } from '~/log';
import type { PackageList } from '~/pins';

type Exit = { code: number | null; signal: string | null };

type Started = { status: 'ready' } | ({ status: 'exited' } & Exit);

export type N8nProcess = {
  readonly list: PackageList;
  readonly exited: Promise<Exit>;
  stop(): Promise<void>;
};

type StartOptions = {
  command: readonly string[];
  env: NodeJS.ProcessEnv;
  list: PackageList;
  readinessUrl: string;
  readyTimeoutMs: number;
  log: Log;
  signal: AbortSignal;
};

async function isReady(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}

function exitOf(child: ChildProcess, log: Log): Promise<Exit> {
  return new Promise((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
    child.once('error', (error) => {
      log(`could not run n8n: ${error.message}`);
      resolve({ code: null, signal: null });
    });
  });
}

export async function startN8n(
  options: StartOptions,
): Promise<{ process: N8nProcess; started: Started }> {
  const [file, ...args] = options.command;
  if (!file) throw new Error('No n8n command given');
  const child = spawn(file, args, {
    stdio: 'inherit',
    env: {
      ...options.env,
      ...(options.list === 'as_installed'
        ? {}
        : {
            N8N_COMMUNITY_PACKAGES: JSON.stringify(options.list),
            N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV: 'true',
          }),
    },
  });
  let hasExited = false;
  const exited = exitOf(child, options.log).then((exit) => {
    hasExited = true;
    return exit;
  });
  const n8n: N8nProcess = {
    list: options.list,
    exited,
    async stop() {
      if (!hasExited) child.kill('SIGTERM');
      await exited;
    },
  };
  const stopOnAbort = () => void n8n.stop();
  options.signal.addEventListener('abort', stopOnAbort, { once: true });
  void exited.then(() =>
    options.signal.removeEventListener('abort', stopOnAbort),
  );
  const deadline = Date.now() + options.readyTimeoutMs;
  while (!hasExited && !options.signal.aborted && Date.now() < deadline) {
    if (await isReady(options.readinessUrl)) {
      return { process: n8n, started: { status: 'ready' } };
    }
    await Promise.race([sleep(200), exited]);
  }
  if (!hasExited) {
    options.log(`n8n was not ready after ${options.readyTimeoutMs / 1000}s`);
    await n8n.stop();
  }
  return { process: n8n, started: { status: 'exited', ...(await exited) } };
}
