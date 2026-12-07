import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

const CODEMOD_BUNDLES = [
  'migrate-to-options-and-filters.cjs',
  'migrate-to-v2-codemod.cjs',
  'migrate-to-v2.6.0-codemod.cjs',
];

main();

function main() {
  const projectRoot = fs.realpathSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  );
  const installedCodemodsDir = path.join(
    projectRoot,
    'node_modules/@openapi-qraft/react/dist/codemods'
  );
  const jscodeshiftBin = require.resolve('jscodeshift/bin/jscodeshift.js');

  // Copy bundles outside the project tree so Node cannot resolve any
  // unintended runtime require() from this project's node_modules.
  const isolatedCodemodsDir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-codemod-isolated-'))
  );

  try {
    copyCodemodBundles(installedCodemodsDir, isolatedCodemodsDir);

    runOptionsAndFiltersScenario(
      projectRoot,
      isolatedCodemodsDir,
      jscodeshiftBin
    );
    runV2Scenario(projectRoot, isolatedCodemodsDir, jscodeshiftBin);
    runV260Scenario(projectRoot, isolatedCodemodsDir, jscodeshiftBin);
  } finally {
    fs.rmSync(isolatedCodemodsDir, { recursive: true, force: true });
  }
}

function copyCodemodBundles(sourceDir, destinationDir) {
  for (const bundleName of CODEMOD_BUNDLES) {
    fs.copyFileSync(
      path.join(sourceDir, bundleName),
      path.join(destinationDir, bundleName)
    );
  }
}

function runOptionsAndFiltersScenario(
  projectRoot,
  codemodsDir,
  jscodeshiftBin
) {
  const scenarioDir = path.join(projectRoot, 'work/options-and-filters');
  const transformPath = path.join(
    codemodsDir,
    'migrate-to-options-and-filters.cjs'
  );
  const petPanelPath = path.join(scenarioDir, 'src/features/pets/PetPanel.tsx');
  const shimPath = path.join(scenarioDir, 'src/api/qraft-migration-shims.ts');
  const originalPetPanel = fs.readFileSync(petPanelPath, 'utf-8');

  // Omit `--parser` so jscodeshift must pick up `parser = 'tsx'` from the bundle.
  runJscodeshiftCli({
    label: 'migrate-to-options-and-filters (--dry)',
    jscodeshiftBin,
    transformPath,
    cwd: scenarioDir,
    args: [
      '--dry',
      '--config',
      './qraft-codemod.json',
      './src/features/pets/PetPanel.tsx',
    ],
    expectedStats: { errors: 0, unmodified: 0, skipped: 0, ok: 1 },
  });
  assert.equal(
    fs.readFileSync(petPanelPath, 'utf-8'),
    originalPetPanel,
    '--dry run must not modify PetPanel.tsx'
  );
  assert.equal(
    fs.existsSync(shimPath),
    false,
    '--dry run must not write qraft-migration-shims.ts'
  );

  runJscodeshiftCli({
    label: 'migrate-to-options-and-filters (write)',
    jscodeshiftBin,
    transformPath,
    cwd: scenarioDir,
    args: [
      '--config',
      './qraft-codemod.json',
      './src/features/pets/PetPanel.tsx',
    ],
    expectedStats: { errors: 0, unmodified: 0, skipped: 0, ok: 1 },
  });
  assert.equal(
    fs.existsSync(shimPath),
    true,
    'write pass must lazily generate qraft-migration-shims.ts'
  );

  const migratedPetPanel = fs.readFileSync(petPanelPath, 'utf-8');
  const generatedShim = fs.readFileSync(shimPath, 'utf-8');
  assert.notEqual(
    migratedPetPanel,
    originalPetPanel,
    'write pass must transform PetPanel.tsx'
  );
  assert.ok(
    generatedShim.includes('type RegularOperationQueryKeyTuple'),
    'generated shim file must include required RegularOperationQueryKeyTuple helper type'
  );
  assert.ok(
    generatedShim.includes('export function qraftShimQueryParams'),
    'generated shim file must export qraftShimQueryParams'
  );
  for (const unusedShimName of [
    'qraftShimInfiniteQueryParams',
    'qraftShimSplitQueryOptions',
    'qraftShimSplitInfiniteQueryOptions',
    'qraftShimWithInfinitePages',
    'qraftShimQueryFilter',
  ]) {
    assert.equal(
      generatedShim.includes(`export function ${unusedShimName}`),
      false,
      `generated shim file must not export unused shim ${unusedShimName}`
    );
  }
  for (const unusedHelperType of [
    'InfiniteOperationQueryKeyTuple',
    'DistributiveOmit',
    'SplitOptionsRest',
    'ExtractLegacyQueryOptionsParams',
    'ExtractInfinitePagesValue',
    'ExtractInfinitePages',
  ]) {
    assert.equal(
      generatedShim.includes(`type ${unusedHelperType}`),
      false,
      `generated shim file must not include unused helper type ${unusedHelperType}`
    );
  }

  // Re-running on both the migrated TSX file and the generated shim must be a no-op.
  runJscodeshiftCli({
    label: 'migrate-to-options-and-filters (idempotent second pass)',
    jscodeshiftBin,
    transformPath,
    cwd: scenarioDir,
    args: [
      '--config',
      './qraft-codemod.json',
      './src/features/pets/PetPanel.tsx',
      './src/api/qraft-migration-shims.ts',
    ],
    expectedStats: { errors: 0, unmodified: 0, skipped: 2, ok: 0 },
  });
  assert.equal(
    fs.readFileSync(petPanelPath, 'utf-8'),
    migratedPetPanel,
    'second pass must leave PetPanel.tsx unchanged'
  );
  assert.equal(
    fs.readFileSync(shimPath, 'utf-8'),
    generatedShim,
    'second pass must leave qraft-migration-shims.ts unchanged'
  );
}

function runV2Scenario(projectRoot, codemodsDir, jscodeshiftBin) {
  const scenarioDir = path.join(projectRoot, 'work/v2');
  const transformPath = path.join(codemodsDir, 'migrate-to-v2-codemod.cjs');

  runJscodeshiftCli({
    label: 'migrate-to-v2-codemod',
    jscodeshiftBin,
    transformPath,
    cwd: scenarioDir,
    args: [
      '--parser',
      'tsx',
      '--api-client-variable-name',
      'oldQraft',
      './sample.tsx',
    ],
    expectedStats: { errors: 0, unmodified: 0, skipped: 0, ok: 1 },
  });
}

function runV260Scenario(projectRoot, codemodsDir, jscodeshiftBin) {
  const scenarioDir = path.join(projectRoot, 'work/v2.6.0');
  const transformPath = path.join(codemodsDir, 'migrate-to-v2.6.0-codemod.cjs');

  runJscodeshiftCli({
    label: 'migrate-to-v2.6.0-codemod',
    jscodeshiftBin,
    transformPath,
    cwd: scenarioDir,
    args: ['--parser', 'tsx', './sample.tsx'],
    expectedStats: { errors: 0, unmodified: 0, skipped: 0, ok: 1 },
  });
}

function runJscodeshiftCli({
  label,
  jscodeshiftBin,
  transformPath,
  cwd,
  args,
  expectedStats,
}) {
  const result = spawnSync(
    process.execPath,
    [jscodeshiftBin, '--fail-on-error', '-t', transformPath, ...args],
    {
      cwd,
      encoding: 'utf-8',
    }
  );

  if (result.error) {
    throw new Error(
      `Failed to spawn jscodeshift (${label}): ${result.error.message}`
    );
  }

  if (result.status !== 0) {
    const signalSuffix = result.signal ? `, signal ${result.signal}` : '';
    throw new Error(
      `jscodeshift exited with code ${String(result.status)}${signalSuffix} for ${label}:\n${result.stdout}\n${result.stderr}`
    );
  }

  const stats = parseJscodeshiftStats(result.stdout, label);
  assert.deepEqual(
    stats,
    expectedStats,
    `Unexpected jscodeshift stats for ${label}:\n${result.stdout}`
  );
  console.log(`Passed ${label}:`, stats);
}

function parseJscodeshiftStats(stdout, label) {
  const cleanOutput = stripAnsi(stdout);
  const errorsMatch = cleanOutput.match(/^\s*(\d+)\s+errors\s*$/m);
  const unmodifiedMatch = cleanOutput.match(/^\s*(\d+)\s+unmodified\s*$/m);
  const skippedMatch = cleanOutput.match(/^\s*(\d+)\s+skipped\s*$/m);
  const okMatch = cleanOutput.match(/^\s*(\d+)\s+ok\s*$/m);

  if (!errorsMatch || !unmodifiedMatch || !skippedMatch || !okMatch) {
    throw new Error(
      `Could not parse jscodeshift results for ${label}:\n${cleanOutput}`
    );
  }

  return {
    errors: Number(errorsMatch[1]),
    unmodified: Number(unmodifiedMatch[1]),
    skipped: Number(skippedMatch[1]),
    ok: Number(okMatch[1]),
  };
}

function stripAnsi(value) {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}
