/**
 * Runs the unit tests of the app.
 *
 * The test files are found here and given to the test runner **by name**:
 * the runner of Node 20 does not look for the TypeScript files by itself (it
 * only knows the `.js`, `.mjs` and `.cjs` patterns), so the command line is
 * the same on Node 20, 22 and 24.
 *
 * The TypeScript is loaded by `tsx`, because Node 20 cannot run a `.ts` file
 * by itself: Node 22 can, but only from 22.6 on.
 *
 * The usage:
 *   node scripts/run-tests.mjs
 */
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The folders that hold the test files. */
const FOLDERS = [
  'tests',
  'supabase/functions/import-domain/_tests',
  'supabase/functions/stock-alerts/_tests',
  'supabase/functions/product-ideas/_tests',
];

/** The test files of a folder. */
function findTests(folder) {
  const directory = join(root, folder);

  let entries;

  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.test.ts'))
    .map((entry) => join(directory, entry.name));
}

const files = FOLDERS.flatMap(findTests);

if (files.length === 0) {
  console.error('No test file was found. The folders of the script are out of date.');
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', '--test', ...files.map((file) => relative(root, file))],
  { cwd: root, stdio: 'inherit' },
);

process.exit(result.status ?? 1);
