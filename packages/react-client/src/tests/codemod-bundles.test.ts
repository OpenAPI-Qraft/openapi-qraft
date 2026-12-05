import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jscodeshiftModule from 'jscodeshift';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const testFileDir = path.dirname(fileURLToPath(import.meta.url));
const reactClientRoot = path.resolve(testFileDir, '../..');
const codemodPackageRoot = path.resolve(
  reactClientRoot,
  '../react-client-codemod'
);
const codemodDistDir = path.join(reactClientRoot, 'dist/codemods');

const BUNDLE_FILENAMES = {
  optionsAndFilters: 'migrate-to-options-and-filters.cjs',
  v2: 'migrate-to-v2-codemod.cjs',
  v260: 'migrate-to-v2.6.0-codemod.cjs',
} as const;

const BUNDLE_PATHS = {
  optionsAndFilters: path.join(
    codemodDistDir,
    BUNDLE_FILENAMES.optionsAndFilters
  ),
  v2: path.join(codemodDistDir, BUNDLE_FILENAMES.v2),
  v260: path.join(codemodDistDir, BUNDLE_FILENAMES.v260),
} as const;

const SCHEMA_FILENAME = 'migrate-to-options-and-filters.schema.json';
const DIST_SCHEMA_PATH = path.join(codemodDistDir, SCHEMA_FILENAME);
const SOURCE_SCHEMA_PATH = path.join(
  codemodPackageRoot,
  'schemas',
  SCHEMA_FILENAME
);

const tempDirs: string[] = [];

interface RunnerResult {
  readonly error: number;
  readonly nochange: number;
  readonly ok: number;
  readonly skip: number;
  readonly stats: Record<string, number>;
}

type JscodeshiftRunFn = (
  transformFile: string,
  paths: readonly string[],
  options: Record<string, unknown>
) => Promise<RunnerResult>;

beforeAll(() => {
  ensureCodemodBundlesBuilt();
}, 30_000);

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('dist/codemods bundles E2E', () => {
  it('ships self-contained CJS bundles with only node:* externals and expected exports', () => {
    for (const bundlePath of Object.values(BUNDLE_PATHS)) {
      expect(fs.existsSync(bundlePath)).toBe(true);
      const source = fs.readFileSync(bundlePath, 'utf-8');
      expect(source.length).toBeGreaterThan(0);

      const { requires, dynamicImports } = collectRequireSpecifiers(source);
      expect(dynamicImports).toBe(0);
      for (const specifier of requires) {
        expect(specifier).toMatch(/^node:/);
      }
      expect(requires).not.toContain('js-yaml');
      expect(requires).not.toContain('jscodeshift');
      expect(requires).not.toContain('@openapi-qraft/react-client-codemod');
    }

    const v2Source = fs.readFileSync(BUNDLE_PATHS.v2, 'utf-8');
    const v260Source = fs.readFileSync(BUNDLE_PATHS.v260, 'utf-8');
    expect(collectRequireSpecifiers(v2Source).requires).toEqual([]);
    expect(collectRequireSpecifiers(v260Source).requires).toEqual([]);

    const optionsSource = fs.readFileSync(
      BUNDLE_PATHS.optionsAndFilters,
      'utf-8'
    );
    expect(optionsSource).toContain('@trpc/upgrade');
    expect(optionsSource).toContain('Alex Johansson');
    expect(optionsSource).toContain(
      'Permission is hereby granted, free of charge'
    );
    expect(optionsSource).toContain(
      'The above copyright notice and this permission notice shall be included in all'
    );
    expect(optionsSource).toContain('THE SOFTWARE IS PROVIDED "AS IS"');

    const optionsMod: unknown = require(BUNDLE_PATHS.optionsAndFilters);
    expect(isRecord(optionsMod)).toBe(true);
    if (isRecord(optionsMod)) {
      expect(typeof optionsMod.default).toBe('function');
      expect(optionsMod.parser).toBe('tsx');
    }

    const v2Mod: unknown = require(BUNDLE_PATHS.v2);
    expect(isCallableTransform(v2Mod)).toBe(true);

    const v260Mod: unknown = require(BUNDLE_PATHS.v260);
    expect(isCallableTransform(v260Mod)).toBe(true);
  });

  it('ships migrate-to-options-and-filters.schema.json matching the source schema', () => {
    expect(fs.existsSync(DIST_SCHEMA_PATH)).toBe(true);

    const distRaw = fs.readFileSync(DIST_SCHEMA_PATH, 'utf-8');
    const sourceRaw = fs.readFileSync(SOURCE_SCHEMA_PATH, 'utf-8');

    const distParsed: unknown = JSON.parse(distRaw);
    const sourceParsed: unknown = JSON.parse(sourceRaw);

    expect(isRecord(distParsed)).toBe(true);
    expect(distParsed).toEqual(sourceParsed);
    expect(distRaw).toBe(sourceRaw);
  });

  it(
    'runs migrate-to-options-and-filters.cjs end-to-end via jscodeshift Runner, writes shims lazily, respects --dry, and is idempotent',
    { timeout: 20_000 },
    async () => {
      const run = await loadJscodeshiftRunner();
      const workspaceDir = createTempDir('qraft-bundle-e2e-');

      const configPath = path.join(workspaceDir, 'qraft-codemod.json');
      fs.writeFileSync(
        configPath,
        JSON.stringify(
          {
            clients: [
              {
                modules: [
                  {
                    filePath: './src/api/client.ts',
                    export: 'default',
                  },
                ],
              },
            ],
            shim: {
              filePath: './src/api/qraft-migration-shims.ts',
              importExtension: '.js',
            },
            markUnmigratedTodo: true,
          },
          null,
          2
        ),
        'utf-8'
      );

      const clientPath = path.join(workspaceDir, 'src/api/client.ts');
      fs.mkdirSync(path.dirname(clientPath), { recursive: true });
      fs.writeFileSync(
        clientPath,
        [
          "import { createAPIClient } from './index.js';",
          'export default createAPIClient({ requestFn, baseUrl: "/api" });',
        ].join('\n'),
        'utf-8'
      );

      const fixturePath = path.join(
        workspaceDir,
        'src/features/pets/PetPanel.tsx'
      );
      fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
      const originalSource = [
        "import petClient from '../../api/client.js';",
        '',
        'interface PetPanelProps {',
        '  petId: number;',
        '  dynamicParamsOrKey: { path: { petId: number } };',
        '}',
        '',
        'export function PetPanel({ petId, dynamicParamsOrKey }: PetPanelProps) {',
        '  const { data } = petClient.pet.getPetById.useQuery({ path: { petId } });',
        '  const updatePet = petClient.pet.updatePet.useMutation({ path: { petId } });',
        '  const isFetching =',
        '    petClient.pet.getPetById.useIsFetching({ parameters: { path: { petId } } });',
        '',
        '  async function onRefresh() {',
        '    await petClient.pet.getPetById.fetchQuery({',
        '      parameters: { path: { petId } },',
        '      staleTime: 5_000,',
        '    });',
        '    await petClient.pet.getPetById.invalidateQueries();',
        '    await petClient.pet.getPetById.invalidateQueries({ infinite: true });',
        '    const cached = petClient.pet.getPetById.getQueryData({ path: { petId } });',
        '    const dynamicCached = petClient.pet.getPetById.getQueryData(dynamicParamsOrKey);',
        '    const kept = petClient.pet.getPetById.getQueriesData();',
        '    return { cached, dynamicCached, kept };',
        '  }',
        '',
        '  return (',
        '    <div data-fetching={isFetching}>',
        '      <span>{data?.name}</span>',
        '      <button onClick={() => updatePet.mutate({ name: "Rex" })}>Save</button>',
        '      <button onClick={() => void onRefresh()}>Refresh</button>',
        '    </div>',
        '  );',
        '}',
        '',
      ].join('\n');
      fs.writeFileSync(fixturePath, originalSource, 'utf-8');

      const shimPath = path.join(
        workspaceDir,
        'src/api/qraft-migration-shims.ts'
      );

      // Omit `parser` so jscodeshift must pick up `parser = 'tsx'` from the CJS bundle.
      const commonOptions: Record<string, unknown> = {
        print: false,
        verbose: 0,
        silent: true,
        babel: false,
        cwd: workspaceDir,
        config: './qraft-codemod.json',
      };

      const dryResult = await run(
        BUNDLE_PATHS.optionsAndFilters,
        [fixturePath],
        {
          ...commonOptions,
          dry: true,
        }
      );
      expect(dryResult).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 1,
        skip: 0,
      });
      expect(fs.readFileSync(fixturePath, 'utf-8')).toBe(originalSource);
      expect(fs.existsSync(shimPath)).toBe(false);

      const writeResult = await run(
        BUNDLE_PATHS.optionsAndFilters,
        [fixturePath],
        {
          ...commonOptions,
          dry: false,
        }
      );
      expect(writeResult).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 1,
        skip: 0,
      });

      expect(fs.existsSync(shimPath)).toBe(true);
      const shimContent = fs.readFileSync(shimPath, 'utf-8');
      expect(shimContent).toContain('export function qraftShimQueryParams');

      const migratedSource = fs.readFileSync(fixturePath, 'utf-8');
      expect(migratedSource).toContain("from '@tanstack/react-query'");
      expect(migratedSource).toContain(
        "from '../../api/qraft-migration-shims.js'"
      );
      expect(migratedSource).toContain('const queryClient = useQueryClient();');
      expect(migratedSource).toContain(
        'useQuery(petClient.pet.getPetById.queryOptions({ path: { petId } }))'
      );
      expect(migratedSource).toContain(
        'useMutation(petClient.pet.updatePet.mutationOptions({ path: { petId } }))'
      );
      expect(migratedSource).toContain(
        'useIsFetching(petClient.pet.getPetById.queryFilter({\n      parameters: { path: { petId } }\n    }))'
      );
      expect(migratedSource).toContain('queryClient.fetchQuery(');
      expect(migratedSource).toContain(
        'petClient.pet.getPetById.queryOptions({ path: { petId } }, {\n      staleTime: 5_000\n    })'
      );
      expect(migratedSource).toContain(
        'queryClient.invalidateQueries({\n      queryKey: [petClient.pet.getPetById.schema]\n    })'
      );
      expect(migratedSource).toContain(
        'queryClient.invalidateQueries(petClient.pet.getPetById.infiniteQueryFilter())'
      );
      expect(migratedSource).toContain(
        'queryClient.getQueryData(petClient.pet.getPetById.getQueryKey({ path: { petId } }))'
      );
      expect(migratedSource).toContain(
        'queryClient.getQueryData(\n      petClient.pet.getPetById.getQueryKey(qraftShimQueryParams(dynamicParamsOrKey))\n    )'
      );
      expect(migratedSource).toContain(
        '// TODO(@openapi-qraft/codemod): getQueriesData was kept intentionally to preserve Qraft type inference'
      );

      // Re-running on both the migrated TSX file and the generated shim file must be a no-op.
      const secondPassResult = await run(
        BUNDLE_PATHS.optionsAndFilters,
        [fixturePath, shimPath],
        {
          ...commonOptions,
          dry: false,
        }
      );
      expect(secondPassResult).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 0,
        skip: 2,
      });
      expect(fs.readFileSync(fixturePath, 'utf-8')).toBe(migratedSource);
    }
  );

  it(
    'executes copied migrate-to-options-and-filters.cjs from an isolated temp directory without node_modules',
    { timeout: 15_000 },
    async () => {
      const run = await loadJscodeshiftRunner();
      const isolatedDir = createTempDir('qraft-bundle-isolated-');
      const copiedBundlePath = path.join(
        isolatedDir,
        'migrate-to-options-and-filters.cjs'
      );
      fs.copyFileSync(BUNDLE_PATHS.optionsAndFilters, copiedBundlePath);

      const configPath = path.join(isolatedDir, 'qraft-codemod.json');
      fs.writeFileSync(
        configPath,
        JSON.stringify(
          {
            clients: [{ names: ['api'] }],
          },
          null,
          2
        ),
        'utf-8'
      );

      const targetPath = path.join(isolatedDir, 'src/PetCard.tsx');
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(
        targetPath,
        [
          'export function PetCard({ petId }: { petId: number }) {',
          '  const { data } = api.pet.getPetById.useQuery({ path: { petId } });',
          '  return <span>{data?.name}</span>;',
          '}',
          '',
        ].join('\n'),
        'utf-8'
      );

      const result = await run(copiedBundlePath, [targetPath], {
        dry: false,
        print: false,
        verbose: 0,
        silent: true,
        babel: false,
        cwd: isolatedDir,
        config: './qraft-codemod.json',
      });
      expect(result).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 1,
        skip: 0,
      });

      const updated = fs.readFileSync(targetPath, 'utf-8');
      expect(updated).toContain(
        "import { useQuery } from '@tanstack/react-query';"
      );
      expect(updated).toContain(
        'useQuery(api.pet.getPetById.queryOptions({ path: { petId } }))'
      );
    }
  );

  it(
    'runs migrate-to-v2-codemod.cjs end-to-end via jscodeshift Runner',
    { timeout: 15_000 },
    async () => {
      const run = await loadJscodeshiftRunner();
      const workspaceDir = createTempDir('qraft-bundle-v2-');
      const fixturePath = path.join(workspaceDir, 'sample.tsx');
      fs.writeFileSync(
        fixturePath,
        [
          'oldQraft.files.getFiles.invalidateQueries(queryClient);',
          'const query = oldQraft.files.getFiles.useQuery(params, opts, queryClient);',
          '',
        ].join('\n'),
        'utf-8'
      );

      const result = await run(BUNDLE_PATHS.v2, [fixturePath], {
        dry: false,
        print: false,
        verbose: 0,
        silent: true,
        babel: false,
        parser: 'tsx',
        'api-client-variable-name': 'oldQraft',
      });
      expect(result).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 1,
        skip: 0,
      });

      expect(fs.readFileSync(fixturePath, 'utf-8')).toBe(
        [
          'oldQraft.files.getFiles.invalidateQueries();',
          'const query = oldQraft.files.getFiles.useQuery(params, opts);',
          '',
        ].join('\n')
      );
    }
  );

  it(
    'runs migrate-to-v2.6.0-codemod.cjs end-to-end via jscodeshift Runner',
    { timeout: 15_000 },
    async () => {
      const run = await loadJscodeshiftRunner();
      const workspaceDir = createTempDir('qraft-bundle-v260-');
      const fixturePath = path.join(workspaceDir, 'sample.tsx');
      fs.writeFileSync(
        fixturePath,
        [
          "import { qraftAPIClient } from '@openapi-qraft/react-client';",
          'const api = qraftAPIClient<Services, Callbacks>(services, callbacks, options);',
          '',
        ].join('\n'),
        'utf-8'
      );

      const result = await run(BUNDLE_PATHS.v260, [fixturePath], {
        dry: false,
        print: false,
        verbose: 0,
        silent: true,
        babel: false,
        parser: 'tsx',
      });
      expect(result).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 1,
        skip: 0,
      });

      expect(fs.readFileSync(fixturePath, 'utf-8')).toBe(
        [
          "import { qraftAPIClient } from '@openapi-qraft/react-client';",
          'const api = qraftAPIClient(services, callbacks, options);',
          '',
        ].join('\n')
      );
    }
  );
});

function ensureCodemodBundlesBuilt(): void {
  const allArtifactsPresent =
    Object.values(BUNDLE_PATHS).every((bundlePath) =>
      fs.existsSync(bundlePath)
    ) && fs.existsSync(DIST_SCHEMA_PATH);
  if (allArtifactsPresent) {
    return;
  }

  const codemodEntry = path.join(
    codemodPackageRoot,
    'dist/transforms/migrate-to-options-and-filters/index.js'
  );
  if (!fs.existsSync(codemodEntry)) {
    const tscBin = require.resolve('typescript/bin/tsc');
    const tscResult = spawnSync(
      process.execPath,
      [tscBin, '--project', 'tsconfig.build.json'],
      {
        cwd: codemodPackageRoot,
        encoding: 'utf-8',
      }
    );
    if (tscResult.status !== 0) {
      throw new Error(
        `Failed to build @openapi-qraft/react-client-codemod:\n${tscResult.stdout}\n${tscResult.stderr}`
      );
    }
  }

  const rollupBin = require.resolve('rollup/dist/bin/rollup');
  const rollupResult = spawnSync(
    process.execPath,
    [rollupBin, '--config', 'rollup.config.mjs'],
    {
      cwd: reactClientRoot,
      env: { ...process.env, NODE_ENV: 'production' },
      encoding: 'utf-8',
    }
  );
  if (rollupResult.status !== 0) {
    throw new Error(
      `Failed to build @openapi-qraft/react Rollup bundles:\n${rollupResult.stdout}\n${rollupResult.stderr}`
    );
  }
}

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function loadJscodeshiftRunner(): Promise<JscodeshiftRunFn> {
  // @ts-expect-error - jscodeshift/src/Runner has no TypeScript declarations
  const runnerModule: unknown = await import('jscodeshift/src/Runner');
  if (isRecord(runnerModule) && typeof runnerModule.run === 'function') {
    return runnerModule.run as JscodeshiftRunFn;
  }
  throw new Error('Expected jscodeshift/src/Runner to export run()');
}

function collectRequireSpecifiers(source: string): {
  readonly requires: string[];
  readonly dynamicImports: number;
} {
  const j = jscodeshiftModule.withParser('babel');
  const root = j(source);
  const requires: string[] = [];

  root
    .find(j.CallExpression, {
      callee: { type: 'Identifier', name: 'require' },
    })
    .forEach((callPath) => {
      const args = callPath.node.arguments;
      expect(args).toHaveLength(1);
      const arg0 = args[0];
      expect(arg0?.type === 'StringLiteral' || arg0?.type === 'Literal').toBe(
        true
      );
      if (arg0 && 'value' in arg0 && typeof arg0.value === 'string') {
        requires.push(arg0.value);
      }
    });

  const dynamicImports = root.find(j.ImportExpression).size();
  return { requires, dynamicImports };
}

function isCallableTransform(value: unknown): boolean {
  if (typeof value === 'function') {
    return true;
  }
  return isRecord(value) && typeof value.default === 'function';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
