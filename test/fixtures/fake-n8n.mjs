#!/usr/bin/env node
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { clearInterval, setInterval } from 'node:timers';
import { setTimeout as sleep } from 'node:timers/promises';

const folder = join(process.env.N8N_USER_FOLDER, '.n8n');
const nodes = join(folder, 'nodes');
const packageJson = join(nodes, 'package.json');
const ready = join(folder, 'ready');

if (process.argv[2] === 'audit') {
  if (process.env.FAKE_N8N_AUDIT_HANGS) {
    process.on('SIGTERM', () => {});
    writeFileSync(join(folder, 'auditing'), String(process.pid));
    await sleep(15_000);
  }
  const audit = process.env.FAKE_N8N_AUDIT;
  process.stdout.write('Loading audit\n');
  process.stdout.write(
    audit ? readFileSync(audit, 'utf8') : 'No security issues found\n',
  );
  process.exit(0);
}

const managed = process.env.N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV === 'true';
const list = managed
  ? JSON.parse(process.env.N8N_COMMUNITY_PACKAGES ?? '[]')
  : null;
appendFileSync(
  join(folder, 'starts.jsonl'),
  `${JSON.stringify({
    list,
    managedByEnv: process.env.N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV,
    agentKeys: Object.keys(process.env).filter((key) =>
      key.startsWith('NODESENTRY_'),
    ),
  })}\n`,
);

for (const entry of list ?? []) {
  if (!entry.checksum) {
    console.error(`no checksum available for '${entry.name}@${entry.version}'`);
    process.exit(1);
  }
  if (entry.name === process.env.FAKE_N8N_CRASH_ON) process.exit(1);
}

if (process.env.FAKE_N8N_CRASHES) process.exit(1);

mkdirSync(nodes, { recursive: true });
const installed = existsSync(packageJson)
  ? JSON.parse(readFileSync(packageJson, 'utf8')).dependencies
  : {};
const failing = process.env.FAKE_N8N_CHECKSUM_FAILS;
const dependencies = managed ? {} : installed;
for (const entry of list ?? []) {
  if (entry.name === failing) {
    if (installed[entry.name]) dependencies[entry.name] = installed[entry.name];
  } else {
    dependencies[entry.name] = entry.version;
  }
}
if (!process.env.FAKE_N8N_NO_PACKAGE_JSON) {
  writeFileSync(
    packageJson,
    JSON.stringify({ name: 'installed-nodes', dependencies }),
  );
}
writeFileSync(ready, String(process.pid));

const keepAlive = setInterval(() => {}, 1000);
process.on('SIGTERM', () => {
  rmSync(ready, { force: true });
  clearInterval(keepAlive);
  process.exit(0);
});
