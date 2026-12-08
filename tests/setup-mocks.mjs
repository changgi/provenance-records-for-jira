#!/usr/bin/env node
/**
 * Links the test doubles into node_modules so that `src/` can be imported on
 * plain Node. The doubles are tiny and live in tests/mocks, so the repository
 * stays free of a bundled copy of anything.
 *
 * Run: node tests/setup-mocks.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function writePackage(name, files) {
  const dir = resolve(root, 'node_modules', name);
  mkdirSync(dir, { recursive: true });
  for (const [file, body] of Object.entries(files)) {
    writeFileSync(resolve(dir, file), body);
  }
}

const mockPath = resolve(here, 'mocks/forge-api/index.js');

for (const name of ['@forge/api', '@forge/kvs']) {
  writePackage(name, {
    'package.json': JSON.stringify({ name, version: '0.0.0-test', type: 'module', main: 'index.js' }, null, 2),
    'index.js': `export * from ${JSON.stringify(mockPath)};\nexport { default } from ${JSON.stringify(mockPath)};\n`,
  });
}

console.log('test doubles ready in node_modules/@forge/{api,kvs}');
