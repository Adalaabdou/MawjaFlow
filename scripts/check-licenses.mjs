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

/**
 * Exceptions approved by the project owner on 2026-12-21 as "build-time only".
 *
 * They belong to the Expo CLI toolchain and never reach a user. The bundle audit keeps
 * NO exception list: if one of these packages ever shows up in the shipped bundle, the
 * bundle audit fails. That is the safety net for this approval.
 */
const APPROVED_EXCEPTIONS = new Map([
  ['lightningcss', 'MPL-2.0 - CSS transformer of @expo/metro-config'],
  ['lightningcss-win32-x64-msvc', 'MPL-2.0 - prebuilt Windows binary of lightningcss'],
  ['caniuse-lite', 'CC-BY-4.0 - browser support data for browserslist'],
  ['minimatch', 'BlueOak-1.0.0 - glob matcher (v10+ re-licensed by its maintainer)'],
  ['@isaacs/nonrecursive-glob-match', 'BlueOak-1.0.0 - internals of minimatch v10+'],
  ['graceful-fs', 'BlueOak-1.0.0 - file system helpers of the Metro file map'],
  ['sax', 'BlueOak-1.0.0 - XML parser used by xml2js'],
  ['argparse', 'Python-2.0 - CLI argument parsing'],
  ['big-integer', 'Unlicense - binary plist parsing'],
  ['stream-buffers', 'Unlicense - binary plist creation'],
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

/** Installed package metadata, keyed by `name@version`. */
const packages = new Map();

/** Maps an installed directory to its `name@version` key. */
const dirToKey = new Map();

function register(dir) {
  const manifest = readJson(join(dir, 'package.json'));
  if (!manifest?.name) {
    return null;
  }
  // Keyed by name AND version: one package can be installed twice with two licences
  // (minimatch ships an ISC v3 and a BlueOak v10/v11).
  const key = `${manifest.name}@${manifest.version ?? '0.0.0'}`;
  let info = packages.get(key);
  if (!info) {
    info = {
      name: manifest.name,
      version: manifest.version ?? '0.0.0',
      license: licenseOf(manifest),
      deps: Object.keys(manifest.dependencies ?? {}),
      optionalDeps: Object.keys(manifest.optionalDependencies ?? {}),
      // Node CLI tooling: never bundled into the mobile app.
      isCli: Boolean(manifest.bin),
      paths: [],
    };
    packages.set(key, info);
  }
  info.paths.push(dir);
  dirToKey.set(dir, key);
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
    const key = dir ? dirToKey.get(dir) : null;
    if (key) {
      seen.add(key);
      queue.push(packages.get(key));
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    const fromDir = current.paths[0];

    for (const name of [...current.deps, ...current.optionalDeps]) {
      const dir = resolve(name, fromDir);
      const key = dir ? dirToKey.get(dir) : null;
      if (!key || seen.has(key)) {
        continue;
      }
      seen.add(key);
      queue.push(packages.get(key));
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

function treeOf(info) {
  const key = `${info.name}@${info.version}`;
  if (directRuntime.has(info.name) && !directDev.has(info.name)) {
    return 'runtime (direct)';
  }
  if (directDev.has(info.name)) {
    return 'dev (direct)';
  }
  if (runtimeSet.has(key) && !devSet.has(key)) {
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

  // Only real package path segments are collected. The loose pattern also matched
  // strings such as `"/node_modules/"` inside an embedded package.json and the
  // `node_modules/.bin` helper directory, which is not a package.
  for (const match of bundle.matchAll(
    /node_modules[\\/]((?:@[A-Za-z0-9._-]+[\\/])?[A-Za-z0-9][A-Za-z0-9._-]*)/g,
  )) {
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
    tree: treeOf(info),
  }));

  // An approved exception covers every version of that package name.
  const isApproved = (info) => APPROVED_EXCEPTIONS.has(info.name);

  const blocked = results.filter(
    (info) => (info.status === 'blocked' || info.status === 'unknown') && !isApproved(info),
  );
  const approved = results.filter(
    (info) =>
      (info.status === 'blocked' || info.status === 'unknown' || info.status === 'review') &&
      isApproved(info),
  );
  const review = results.filter((info) => info.status === 'review' && !isApproved(info));
  const direct = results.filter((info) => directRuntime.has(info.name) || directDev.has(info.name));

  console.log(`Installed packages: ${results.length}`);
  console.log(`Runtime tree (can reach the app bundle): ${runtimeSet.size}`);
  console.log(`Dev-only tree: ${devSet.size}`);
  console.log(`Direct dependencies: ${direct.length}`);
  console.log(`Not allowed: ${blocked.length}`);
  console.log(`Approved build-time exceptions: ${approved.length}`);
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

  if (approved.length > 0) {
    console.log('\nApproved build-time exceptions (must never reach the app bundle):');
    for (const info of approved) {
      console.log(`  ${info.name}@${info.version}  ${APPROVED_EXCEPTIONS.get(info.name)}`);
    }
  }

  if (blocked.length > 0) {
    console.log('\nBlocked (not MIT/Apache-2.0/BSD/ISC and not approved):');
    for (const info of blocked) {
      // Being in the runtime tree does not mean being bundled: only the bundle audit proves that.
      const key = `${info.name}@${info.version}`;
      const tree = runtimeSet.has(key) && !devSet.has(key) ? 'runtime tree' : 'dev tree';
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
