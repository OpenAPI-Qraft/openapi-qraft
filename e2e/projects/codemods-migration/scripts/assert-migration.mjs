import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';

const require = createRequire(import.meta.url);

const COMPARED_FILES = [
  'options-and-filters/src/features/pets/PetPanel.tsx',
  'options-and-filters/src/api/qraft-migration-shims.ts',
  'v2/sample.tsx',
  'v2.6.0/sample.tsx',
];

const REQUIRED_LICENSE_SNIPPETS = [
  '@trpc/upgrade',
  'Alex Johansson',
  'Permission is hereby granted, free of charge',
  'The above copyright notice and this permission notice shall be included in all',
  'THE SOFTWARE IS PROVIDED "AS IS"',
];

await main();

async function main() {
  const { update } = parseCliArgs(process.argv.slice(2));
  const projectRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
  );

  assertPackageArtifacts(projectRoot);
  await compareMigratedOutputs({ projectRoot, update });
}

function parseCliArgs(argv) {
  let update = false;

  for (const arg of argv) {
    if (arg === '--update') {
      update = true;
    } else {
      throw new Error(`Unknown argument "${arg}". Supported flags: --update`);
    }
  }

  return { update };
}

function assertPackageArtifacts(projectRoot) {
  const codemodsDir = path.join(
    projectRoot,
    'node_modules/@openapi-qraft/react/dist/codemods'
  );
  const optionsBundlePath = path.join(
    codemodsDir,
    'migrate-to-options-and-filters.cjs'
  );
  const v2BundlePath = path.join(codemodsDir, 'migrate-to-v2-codemod.cjs');
  const v260BundlePath = path.join(
    codemodsDir,
    'migrate-to-v2.6.0-codemod.cjs'
  );
  const schemaPath = path.join(
    codemodsDir,
    'migrate-to-options-and-filters.schema.json'
  );

  for (const bundlePath of [optionsBundlePath, v2BundlePath, v260BundlePath]) {
    assert.equal(
      fs.existsSync(bundlePath),
      true,
      `Missing codemod bundle: ${bundlePath}`
    );
    assert.ok(
      fs.readFileSync(bundlePath, 'utf-8').length > 0,
      `Codemod bundle is empty: ${bundlePath}`
    );
  }

  const optionsSource = fs.readFileSync(optionsBundlePath, 'utf-8');
  for (const snippet of REQUIRED_LICENSE_SNIPPETS) {
    assert.ok(
      optionsSource.includes(snippet),
      `Missing required @trpc/upgrade MIT license text in ${optionsBundlePath}: ${snippet}`
    );
  }

  const optionsMod = require(optionsBundlePath);
  assert.equal(isRecord(optionsMod), true);
  assert.equal(typeof optionsMod.default, 'function');
  assert.equal(optionsMod.parser, 'tsx');

  const v2Mod = require(v2BundlePath);
  assert.equal(isCallableTransform(v2Mod), true);

  const v260Mod = require(v260BundlePath);
  assert.equal(isCallableTransform(v260Mod), true);

  assert.equal(
    fs.existsSync(schemaPath),
    true,
    `Missing codemod config schema: ${schemaPath}`
  );
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
  assert.equal(isRecord(schema), true);
  assert.equal(schema.$schema, 'http://json-schema.org/draft-07/schema#');
  assert.equal(
    schema.$id,
    'https://unpkg.com/@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.schema.json'
  );
  assert.equal(schema.type, 'object');
  assert.equal(schema.additionalProperties, false);
  assert.ok(
    Array.isArray(schema.required) && schema.required.includes('clients')
  );

  assert.equal(isRecord(schema.properties), true);
  for (const propKey of [
    '$schema',
    'clients',
    'transforms',
    'unscopedFilterMode',
    'shim',
    'markUnmigratedTodo',
  ]) {
    assert.ok(
      propKey in schema.properties,
      `Schema properties missing "${propKey}"`
    );
  }

  assert.equal(isRecord(schema.definitions), true);
  for (const defKey of [
    'TransformGroup',
    'ClientModuleSelector',
    'ClientQueryClientConfig',
    'ClientConfig',
    'ShimConfig',
  ]) {
    assert.ok(
      defKey in schema.definitions,
      `Schema definitions missing "${defKey}"`
    );
  }

  console.log('Verified published @openapi-qraft/react codemod artifacts.');
}

async function compareMigratedOutputs({ projectRoot, update }) {
  const prettierConfig = JSON.parse(
    fs.readFileSync(path.join(projectRoot, '.prettierrc.json'), 'utf-8')
  );
  const mismatches = [];

  for (const relativePath of COMPARED_FILES) {
    const actualPath = path.join(projectRoot, 'work', relativePath);
    const expectedPath = path.join(projectRoot, 'expected', relativePath);

    assert.equal(
      fs.existsSync(actualPath),
      true,
      `Missing migrated output file: ${actualPath}`
    );

    const rawActual = fs.readFileSync(actualPath, 'utf-8');
    const formattedActual = (
      await prettier.format(rawActual, {
        ...prettierConfig,
        filepath: actualPath,
      })
    ).replaceAll('\r\n', '\n');

    if (update) {
      fs.mkdirSync(path.dirname(expectedPath), { recursive: true });
      fs.writeFileSync(expectedPath, formattedActual, 'utf-8');
      console.log(`Updated expected/${relativePath}`);
      continue;
    }

    if (!fs.existsSync(expectedPath)) {
      mismatches.push(`Missing expected file: expected/${relativePath}`);
      continue;
    }

    const expectedContent = fs
      .readFileSync(expectedPath, 'utf-8')
      .replaceAll('\r\n', '\n');

    if (formattedActual !== expectedContent) {
      mismatches.push(
        `Mismatch in expected/${relativePath}:\n${formatLineDiff(expectedContent, formattedActual)}`
      );
    }
  }

  if (mismatches.length > 0) {
    console.error(mismatches.join('\n\n'));
    console.error(
      '\nRun "node ./scripts/assert-migration.mjs --update" (or "npm run update:expected") to update expected files.'
    );
    process.exit(1);
  }

  if (!update) {
    console.log(
      `Verified ${String(COMPARED_FILES.length)} migrated files match expected/.`
    );
  }
}

function formatLineDiff(expected, actual) {
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');
  const maxLines = Math.max(expectedLines.length, actualLines.length);
  const diffLines = [];

  for (let index = 0; index < maxLines; index += 1) {
    const expLine = expectedLines[index];
    const actLine = actualLines[index];
    if (expLine === actLine) {
      continue;
    }

    const lineNumber = String(index + 1);
    if (expLine !== undefined) {
      diffLines.push(`- ${lineNumber}: ${expLine}`);
    }
    if (actLine !== undefined) {
      diffLines.push(`+ ${lineNumber}: ${actLine}`);
    }
  }

  const maxDiffLines = 60;
  if (diffLines.length > maxDiffLines) {
    return [
      ...diffLines.slice(0, maxDiffLines),
      `... (${String(diffLines.length - maxDiffLines)} more lines omitted)`,
    ].join('\n');
  }

  return diffLines.join('\n');
}

function isCallableTransform(value) {
  if (typeof value === 'function') {
    return true;
  }
  return isRecord(value) && typeof value.default === 'function';
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
