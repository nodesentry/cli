import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { nodesentry: 'src/bin.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node26',
  outExtensions: () => ({ js: '.mjs' }),
  deps: { alwaysBundle: [/.*/] },
  dts: false,
});
