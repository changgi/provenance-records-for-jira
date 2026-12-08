#!/usr/bin/env node
/**
 * Generates src/core/schedule.data.js from data/retention-schedule.json.
 *
 * Forge bundles the app from src/, and keeping the schedule as an ES module
 * avoids relying on JSON import attributes in whichever bundler version the
 * Forge CLI ships. The JSON stays the human-editable source of truth.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const source = resolve(root, 'data/retention-schedule.json');
const target = resolve(root, 'src/core/schedule.data.js');

const schedule = JSON.parse(readFileSync(source, 'utf8'));

if (!Array.isArray(schedule.entries) || schedule.entries.length === 0) {
  throw new Error('retention-schedule.json has no entries');
}
const codes = new Set();
for (const entry of schedule.entries) {
  for (const field of ['code', 'function', 'series', 'retention', 'disposition', 'keywords', 'basis']) {
    if (!entry[field]) throw new Error(`entry ${entry.code || '?'} is missing ${field}`);
  }
  if (codes.has(entry.code)) throw new Error(`duplicate code ${entry.code}`);
  codes.add(entry.code);
}

const banner = `// GENERATED FILE — edit data/retention-schedule.json and run \`npm run build:data\`.\n// ${schedule.title || schedule.scheduleId} · ${schedule.entries.length} series\n`;
writeFileSync(target, `${banner}export const schedule = ${JSON.stringify(schedule, null, 2)};\n\nexport default schedule;\n`);
console.log(`wrote ${target} (${schedule.entries.length} series)`);
