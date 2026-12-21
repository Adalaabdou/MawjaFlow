/**
 * License audit for MawjaFlow.
 *
 * MawjaFlow is a commercial SaaS, so only permissive licenses are allowed:
 * MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC and 0BSD.
 * Anything else (GPL, AGPL, LGPL, MPL, ODbL, Creative Commons, unknown) has to be
 * approved before it goes into the dependency tree.
 *
 * Two modes:
 *   node scripts/check-licenses.mjs                  # audit the installed dependency tree
 *   node scripts/check-licenses.mjs --bundle <file>  # audit the packages inside a Metro bundle
 *
 * The bundle mode is the one that matters commercially: it lists exactly what ships
 * inside the app. Produce a bundle with module paths first:
 *   npx expo export:embed --platform android --entry-file node_modules/expo-router/entry.js \
 *     --bundle-output .license-check/dev.bundle --dev true --minify false
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The only licenses allowed without asking. */
const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);

/** Permissive, but not on the allowlist: worth a line in THIRD_PARTY_LICENSES.md. */
const REVIEW = new Set(['CC0-1.0', 'Unlicense', 'Python-2.0', 'WTFPL', 'BlueOak-1.0.0']);

/**
 * Code that is not installed as its own package because it is vendored inside the
 * prebuilt bundle of another package. Its licence is the one of the shipping package.
 */
const VENDORED = new Map([
  [
    'compare-versions',
    'MIT - vendored inside the prebuilt bundle of react-devtools-core (MIT), used by React Native dev support',
  ],
]);

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Reads the declared license of a package, normalising the SPDX expression. */
function licenseOf(manifest) {
  if (!manifest) {
    return 'UNKNOWN';
  }
  const raw = manifest.license ?? manifest.licenses;
  if (!raw) {
    return 'UNKNOWN';
  }
  const value = Array.isArray(raw) ? raw.map((entry) => entry.type).join(' OR ') : raw;
  return typeof value === 'string' ? value.trim() : 'UNKNOWN';
}

/**
 * SPDX semantics: in `(A OR B)` we may pick the permissive alternative, in `A AND B`
 * every part has to be permissive.
 */
function classify(expression) {
  const cleaned = expression.replace(/[()]/g, '');
  const alternatives = cleaned.split(/\s+OR\s+/i).map((part) => part.trim());
  const groups = alternatives.map((alternative) =>
    alternative
      .split(/\s+AND\s+/i)
      .map((part) => part.trim())
      .filter(Boolean),
  );

  const best = groups
    .map((group) => {
      if (group.every((part) => ALLOWED.has(part))) {
        return 'allowed';
      }
      if (group.some((part) => REVIEW.has(part))) {
        return 'review';
      }
      return 'blocked';
    })
    .sort((a, b) => {
      const order = { allowed: 0, review: 1, blocked: 2 };
      return order[a] - order[b];
    });

  return best[0] ?? 'unknown';
}

/** Installed package metadata, keyed by package name. */
const packages = new Map();

function register(dir) {
  const manifest = readJson(join(dir, 'package.json'));
  if (!manifest?.name) {
    return null;
  }
  const existing = packages.get(manifest.name);
  if (existing) {
    existing.paths.push(dir);
    return existing;
  }
  const info = {
    name: manifest.name,
    version: manifest.version ?? '0.0.0',
    license: licenseOf(manifest),
    deps: Object.keys(manifest.dependencies ?? {}),
    optionalDeps: Object.keys(manifest.optionalDependencies ?? {}),
    // Node CLI tooling: never bundled into the mobile app.
    isCli: Boolean(manifest.bin),
    paths: [dir],
  };
  packages.set(manifest.name, info);
  return info;
}

/** Walks every installed package, including nested node_modules. */
function collectPackages(nodeModulesDir) {
  let entries;
  try {
    entries = readdirSync(nodeModulesDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name === '.bin' || entry.name.startsWith('.')) {
      continue;
    }
    const entryPath = join(nodeModulesDir, entry.name);

    if (entry.name.startsWith('@')) {
      for (const scoped of readdirSync(entryPath, { withFileTypes: true })) {
        if (scoped.name.startsWith('.')) {
          continue;
        }
        const scopedPath = join(entryPath, scoped.name);
        register(scopedPath);
        collectPackages(join(scopedPath, 'node_modules'));
      }
      continue;
    }

    register(entryPath);
    collectPackages(join(entryPath, 'node_modules'));
  }
}

collectPackages(join(ROOT, 'node_modules'));

/** Resolves a package the way Node does: closest node_modules first, then upwards. */
function resolve(name, fromDir) {
  let dir = fromDir;
  while (true) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) {
      return candidate;
    }
    if (dir === ROOT) {
      return null;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

/** Breadth first walk over the dependency graph, starting at the given package names. */
function closure(startNames) {
  const seen = new Set();
  const queue = [];

  for (const name of startNames) {
    const dir = resolve(name, ROOT);
    const info = packages.get(name);
    if (dir && info) {
      seen.add(name);
      queue.push(info);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    const fromDir = current.paths[0];

    for (const name of [...current.deps, ...current.optionalDeps]) {
      if (seen.has(name)) {
        continue;
      }
      const dir = resolve(name, fromDir);
      const info = packages.get(name);
      if (!dir || !info) {
        continue;
      }
      seen.add(name);
      queue.push(info);
    }
  }

  return seen;
}

const rootManifest = readJson(join(ROOT, 'package.json'));
const runtimeRoots = Object.keys(rootManifest?.dependencies ?? {});
const devRoots = Object.keys(rootManifest?.devDependencies ?? {});

const runtimeSet = closure(runtimeRoots);
const devSet = closure(devRoots);

const directRuntime = new Set(runtimeRoots);
const directDev = new Set(devRoots);

function treeOf(name) {
  if (directRuntime.has(name) && !directDev.has(name)) {
    return 'runtime (direct)';
  }
  if (directDev.has(name)) {
    return 'dev (direct)';
  }
  if (runtimeSet.has(name) && !devSet.has(name)) {
    return 'runtime (transitive)';
  }
  return 'dev (transitive)';
}

/* -------------------------------------------------------------------------- */
/* Bundle mode: what actually ships inside the app                            */
/* -------------------------------------------------------------------------- */

function auditBundle(bundlePath) {
  const bundle = readFileSync(bundlePath, 'utf8');
  const names = new Set();

  for (const match of bundle.matchAll(/node_modules[\\/]((?:@[^\\/"']+[\\/])?[^\\/"']+)/g)) {
    names.add(match[1].replace(/\\/g, '/'));
  }

  const rows = [...names].sort().map((name) => {
    const manifest = readJson(join(ROOT, 'node_modules', ...name.split('/'), 'package.json'));
    const license = licenseOf(manifest);

    if (!manifest && VENDORED.has(name)) {
      return {
        name,
        version: '-',
        license: 'MIT (vendored)',
        status: 'allowed',
        note: VENDORED.get(name),
      };
    }
    if (!manifest) {
      return {
        name,
        version: '-',
        license: 'UNKNOWN',
        status: 'unknown',
        note: 'not installed, no documented exception',
      };
    }
    return { name, version: manifest.version ?? '?', license, status: classify(license), note: '' };
  });

  const problems = rows.filter((row) => row.status === 'blocked' || row.status === 'unknown');
  const review = rows.filter((row) => row.status === 'review');

  console.log(`Bundle: ${bundlePath}`);
  console.log(`Packages inside the bundle: ${rows.length}`);
  console.log(`Outside the allowlist: ${problems.length}`);
  console.log(`Permissive but outside the allowlist: ${review.length}\n`);

  for (const row of rows) {
    const flag = row.status === 'allowed' ? ' ' : '!';
    console.log(
      `${flag} ${row.name}@${row.version}  [${row.license}]${row.note ? `  ${row.note}` : ''}`,
    );
  }

  if (problems.length > 0) {
    console.log('\nPROBLEM PACKAGES:');
    for (const row of problems) {
      console.log(`  ${row.name}  [${row.license}]  ${row.note}`);
    }
  }

  return problems.length > 0 ? 1 : 0;
}

/* -------------------------------------------------------------------------- */
/* Dependency tree mode                                                       */
/* -------------------------------------------------------------------------- */

function auditTree() {
  const results = [...packages.values()].map((info) => ({
    ...info,
    status: classify(info.license),
    tree: treeOf(info.name),
  }));

  const blocked = results.filter((info) => info.status === 'blocked');
  const review = results.filter((info) => info.status === 'review');
  const direct = results.filter((info) => directRuntime.has(info.name) || directDev.has(info.name));

  console.log(`Installed packages: ${results.length}`);
  console.log(`Runtime tree (can reach the app bundle): ${runtimeSet.size}`);
  console.log(`Dev-only tree: ${devSet.size}`);
  console.log(`Direct dependencies: ${direct.length}`);
  console.log(`Not allowed: ${blocked.length}`);
  console.log(`Allowed but outside the allowlist: ${review.length}\n`);

  console.log('Direct dependencies:');
  for (const info of direct.sort((a, b) => a.name.localeCompare(b.name))) {
    console.log(`  ${info.name}@${info.version}  [${info.license}]  ${info.tree}  ${info.status}`);
  }

  if (review.length > 0) {
    console.log('\nOutside the allowlist (permissive, needs a note):');
    for (const info of review) {
      console.log(`  ${info.name}@${info.version}  [${info.license}]  ${info.tree}`);
    }
  }

  if (blocked.length > 0) {
    console.log('\nBlocked (not MIT/Apache-2.0/BSD/ISC):');
    for (const info of blocked) {
      // Being in the runtime tree does not mean being bundled: only the bundle audit proves that.
      const tree =
        runtimeSet.has(info.name) && !devSet.has(info.name) ? 'runtime tree' : 'dev tree';
      console.log(
        `  ${info.name}@${info.version}  [${info.license}]  ${tree}` +
          `${info.isCli ? ' (node CLI tooling)' : ''}  -> run the bundle audit to see if it ships`,
      );
    }
  }

  return blocked.length > 0 ? 1 : 0;
}

const bundleIndex = process.argv.indexOf('--bundle');
if (bundleIndex !== -1) {
  const bundlePath = process.argv[bundleIndex + 1];
  if (!bundlePath || !existsSync(bundlePath)) {
    console.error('Provide the path of a Metro bundle: --bundle <file>');
    process.exit(1);
  }
  process.exit(auditBundle(bundlePath));
}

process.exit(auditTree());
