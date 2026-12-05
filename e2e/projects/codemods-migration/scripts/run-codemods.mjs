import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

main();

function main() {
  const projectRoot = fs.realpathSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  );
  const codemodsDir = path.join(
    projectRoot,
    'node_modules/@openapi-qraft/react/dist/codemods'
  );
  const jscodeshiftBin = require.resolve('jscodeshift/bin/jscodeshift.js');

  runOptionsAndFiltersScenario(projectRoot, codemodsDir, jscodeshiftBin);
  runV2Scenario(projectRoot, codemodsDir, jscodeshiftBin);
  runV260Scenario(projectRoot, codemodsDir, jscodeshiftBin);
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
    generatedShim.includes('export function qraftShimQueryParams'),
    'generated shim file must export qraftShimQueryParams'
  );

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
    throw new Error(
      `jscodeshift exited with code ${String(result.status)} for ${label}:\n${result.stdout}\n${result.stderr}`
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
  const errorsMatch = cleanOutput.match(/(\d+)\s+errors/);
  const unmodifiedMatch = cleanOutput.match(/(\d+)\s+unmodified/);
  const skippedMatch = cleanOutput.match(/(\d+)\s+skipped/);
  const okMatch = cleanOutput.match(/(\d+)\s+ok/);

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
