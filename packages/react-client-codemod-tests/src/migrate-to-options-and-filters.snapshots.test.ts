import type { Options } from 'jscodeshift';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateToOptionsAndFiltersCodemod } from '@openapi-qraft/react-client-codemod';
import jscodeshiftModule from 'jscodeshift';
import { afterEach, describe, expect, it } from 'vitest';

interface ClientModuleSelectorConfig {
  readonly filePath?: string;
  readonly importSpecifiers?: readonly string[];
  readonly export?: string;
}

type ClientQueryClientStrategyConfig =
  | {
      readonly source?: 'useQueryClient';
      readonly passToHooks?: boolean;
      readonly importFrom?: string;
      readonly importName?: string;
      readonly isDefault?: boolean;
    }
  | {
      readonly source: 'import';
      readonly importFrom: string;
      readonly importName?: string;
      readonly isDefault?: boolean;
      readonly passToHooks?: boolean;
    }
  | {
      readonly source: 'context';
      readonly importFrom?: string;
      readonly importName?: string;
      readonly isDefault?: boolean;
    };

interface ClientTestConfig {
  readonly factory?: string;
  readonly context?: string;
  readonly importFrom?: string;
  readonly outputDir?: string;
  readonly modules?: readonly ClientModuleSelectorConfig[];
  readonly names?: readonly string[];
  readonly queryClient?: ClientQueryClientStrategyConfig;
}

interface ShimTestConfig {
  readonly filePath?: string;
  readonly importFrom?: string;
  readonly importExtension?: '.js' | '.ts' | '';
  readonly fileHeader?: string;
}

interface CodemodTestConfig {
  readonly clients: readonly ClientTestConfig[];
  readonly shim?: ShimTestConfig;
}

const testFileDir = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(testFileDir, '..');
const bundlerDir = path.join(testFileDir, 'bundler');
const bundlerFixturesDir = path.join(bundlerDir, 'fixtures');
const bundlerSnapshotsDir = path.join(bundlerDir, 'snapshots');
const nodenextDir = path.join(testFileDir, 'nodenext');
const nodenextFixturesDir = path.join(nodenextDir, 'fixtures');
const nodenextSnapshotsDir = path.join(nodenextDir, 'snapshots');

const jscodeshift = jscodeshiftModule.withParser('tsx');
const tempDirs: string[] = [];

const spaClients: readonly ClientTestConfig[] = [
  {
    modules: [
      {
        filePath: path.join(bundlerDir, 'clients/spa/api/client.ts'),
        export: 'default',
      },
    ],
    queryClient: {
      source: 'import',
      importFrom: path.join(bundlerDir, 'clients/spa/lib/queryClient'),
      importName: 'queryClient',
      passToHooks: true,
    },
  },
];

const nodenextClients: readonly ClientTestConfig[] = [
  {
    modules: [
      {
        filePath: path.join(nodenextDir, 'clients/nodenextClient.ts'),
        export: 'api',
      },
    ],
  },
  {
    factory: 'createContextAPIClient',
    context: 'APIClientContext',
    outputDir: path.join(nodenextDir, 'generated/api'),
  },
];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('migrate-to-options-and-filters typed file snapshots', () => {
  const defaultBundlerConfig: CodemodTestConfig = {
    clients: createBundlerClients(),
    shim: {
      filePath: path.join(bundlerFixturesDir, 'qraft-migration-shims.ts'),
    },
  };

  const spaConfig: CodemodTestConfig = {
    clients: spaClients,
    shim: {
      filePath: path.join(bundlerFixturesDir, 'qraft-migration-shims.ts'),
    },
  };

  const nodeNextConfig: CodemodTestConfig = {
    clients: nodenextClients,
    shim: {
      filePath: path.join(nodenextFixturesDir, 'qraft-migration-shims.ts'),
      importExtension: '.js',
    },
  };

  const nodeNextSnapshotConfig: CodemodTestConfig = {
    clients: nodenextClients,
    shim: {
      filePath: path.join(nodenextSnapshotsDir, 'qraft-migration-shims.ts'),
      importExtension: '.js',
    },
  };

  it('generates and snapshots qraft-migration-shims.ts and skips transforming it', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-shim-snap-'));
    tempDirs.push(tempDir);
    const tempShimPath = path.join(tempDir, 'qraft-migration-shims.ts');
    const tempConfigPath = writeTempConfig({
      clients: createBundlerClients(),
      shim: { filePath: tempShimPath },
    });

    const fixturePath = path.join(
      bundlerFixturesDir,
      'FetchFiltersCacheFixture.tsx'
    );
    const source = fs.readFileSync(fixturePath, 'utf-8');
    const output = runTransform(source, fixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    expect(output).toBeDefined();
    expect(fs.existsSync(tempShimPath)).toBe(true);

    const shimContent = fs.readFileSync(tempShimPath, 'utf-8');
    await expect(shimContent).toMatchFileSnapshot(
      path.join(bundlerSnapshotsDir, 'qraft-migration-shims.ts')
    );

    expect(
      runTransform(shimContent, tempShimPath, {
        config: tempConfigPath,
      })
    ).toBeUndefined();

    const snapshotShimConfigPath = writeTempConfig({
      clients: createBundlerClients(),
      shim: {
        filePath: path.join(bundlerSnapshotsDir, 'qraft-migration-shims.ts'),
      },
    });
    expect(
      runTransform(
        shimContent,
        path.join(bundlerSnapshotsDir, 'qraft-migration-shims.ts'),
        {
          config: snapshotShimConfigPath,
        }
      )
    ).toBeUndefined();
  });

  it('supports custom and empty shim.fileHeader when writing qraft-migration-shims.ts', () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'qraft-shim-header-snap-')
    );
    tempDirs.push(tempDir);

    const fixturePath = path.join(
      bundlerFixturesDir,
      'FetchFiltersCacheFixture.tsx'
    );
    const source = fs.readFileSync(fixturePath, 'utf-8');

    const eslintShimPath = path.join(tempDir, 'eslint-shims.ts');
    const eslintConfigPath = writeTempConfig({
      clients: createBundlerClients(),
      shim: {
        filePath: eslintShimPath,
        fileHeader: '/* eslint-disable */',
      },
    });
    const eslintOutput = runTransform(source, fixturePath, {
      dry: false,
      config: eslintConfigPath,
    });
    expect(eslintOutput).toBeDefined();
    const eslintContent = fs.readFileSync(eslintShimPath, 'utf-8');
    expect(
      eslintContent.startsWith(
        '/* eslint-disable */\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    const emptyHeaderShimPath = path.join(tempDir, 'no-header-shims.ts');
    const emptyHeaderConfigPath = writeTempConfig({
      clients: createBundlerClients(),
      shim: {
        filePath: emptyHeaderShimPath,
        fileHeader: '',
      },
    });
    const emptyHeaderOutput = runTransform(source, fixturePath, {
      dry: false,
      config: emptyHeaderConfigPath,
    });
    expect(emptyHeaderOutput).toBeDefined();
    const emptyHeaderContent = fs.readFileSync(emptyHeaderShimPath, 'utf-8');
    expect(
      emptyHeaderContent.startsWith('type RegularOperationQueryKeyTuple')
    ).toBe(true);
  });

  it('incrementally merges shims across multiple fixtures without duplicating declarations', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-shim-merge-'));
    tempDirs.push(tempDir);
    const tempShimPath = path.join(tempDir, 'qraft-migration-shims.ts');
    const tempConfigPath = writeTempConfig({
      clients: createBundlerClients(),
      shim: { filePath: tempShimPath },
    });

    const queryableFixturePath = path.join(
      bundlerFixturesDir,
      'QueryableWriteFixture.tsx'
    );
    const queryableSource = fs.readFileSync(queryableFixturePath, 'utf-8');
    const queryableOutput = runTransform(
      queryableSource,
      queryableFixturePath,
      {
        dry: false,
        config: tempConfigPath,
      }
    );
    expect(queryableOutput).toBeDefined();
    expect(fs.existsSync(tempShimPath)).toBe(true);

    const afterQueryableWrite = fs.readFileSync(tempShimPath, 'utf-8');
    expect(afterQueryableWrite).toMatch(
      /export function qraftShimQueryParams\b/
    );
    expect(afterQueryableWrite).not.toMatch(
      /export function qraftShimQueryFilter\b/
    );
    expect(afterQueryableWrite).not.toMatch(
      /export function qraftShimSplitQueryOptions\b/
    );
    expect(collectExportedFunctionImplementations(afterQueryableWrite)).toEqual(
      ['qraftShimQueryParams']
    );
    expect(collectTopLevelTypeAliases(afterQueryableWrite)).toEqual([
      'RegularOperationQueryKeyTuple',
    ]);

    const unscopedFixturePath = path.join(
      bundlerFixturesDir,
      'UnscopedInvalidationScenario.tsx'
    );
    const unscopedSource = fs.readFileSync(unscopedFixturePath, 'utf-8');
    const unscopedOutput = runTransform(unscopedSource, unscopedFixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    expect(unscopedOutput).toBeDefined();

    const afterUnscopedInvalidation = fs.readFileSync(tempShimPath, 'utf-8');
    expect(afterUnscopedInvalidation).toMatch(
      /export function qraftShimQueryParams\b/
    );
    expect(afterUnscopedInvalidation).toMatch(
      /export function qraftShimQueryFilter\b/
    );
    expect(afterUnscopedInvalidation).not.toMatch(
      /export function qraftShimInfiniteQueryParams\b/
    );
    expect(afterUnscopedInvalidation).not.toMatch(
      /export function qraftShimSplitQueryOptions\b/
    );
    expect(afterUnscopedInvalidation).not.toMatch(
      /export function qraftShimSplitInfiniteQueryOptions\b/
    );
    expect(afterUnscopedInvalidation).not.toMatch(
      /export function qraftShimWithInfinitePages\b/
    );
    expect(
      collectExportedFunctionImplementations(afterUnscopedInvalidation)
    ).toEqual(['qraftShimQueryParams', 'qraftShimQueryFilter']);
    expect(collectTopLevelTypeAliases(afterUnscopedInvalidation)).toEqual([
      'RegularOperationQueryKeyTuple',
      'DistributiveOmit',
      'SplitOptionsRest',
    ]);

    const queriesFixturePath = path.join(
      bundlerFixturesDir,
      'QueriesAndSuspenseScenario.tsx'
    );
    const queriesSource = fs.readFileSync(queriesFixturePath, 'utf-8');
    const queriesOutput = runTransform(queriesSource, queriesFixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    expect(queriesOutput).toBeDefined();

    const afterQueriesAndSuspense = fs.readFileSync(tempShimPath, 'utf-8');
    expect(afterQueriesAndSuspense).toMatch(
      /export function qraftShimQueryParams\b/
    );
    expect(afterQueriesAndSuspense).toMatch(
      /export function qraftShimQueryFilter\b/
    );
    expect(afterQueriesAndSuspense).toMatch(
      /export function qraftShimSplitQueryOptions\b/
    );
    expect(afterQueriesAndSuspense).not.toMatch(
      /export function qraftShimInfiniteQueryParams\b/
    );
    expect(afterQueriesAndSuspense).not.toMatch(
      /export function qraftShimSplitInfiniteQueryOptions\b/
    );
    expect(afterQueriesAndSuspense).not.toMatch(
      /export function qraftShimWithInfinitePages\b/
    );
    expect(
      collectExportedFunctionImplementations(afterQueriesAndSuspense)
    ).toEqual([
      'qraftShimQueryParams',
      'qraftShimQueryFilter',
      'qraftShimSplitQueryOptions',
    ]);
    expect(collectTopLevelTypeAliases(afterQueriesAndSuspense)).toEqual([
      'RegularOperationQueryKeyTuple',
      'DistributiveOmit',
      'SplitOptionsRest',
      'ExtractLegacyQueryOptionsParams',
    ]);

    runTransform(queryableSource, queryableFixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    runTransform(unscopedSource, unscopedFixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    expect(fs.readFileSync(tempShimPath, 'utf-8')).toBe(
      afterQueriesAndSuspense
    );

    expect(
      runTransform(afterQueriesAndSuspense, tempShimPath, {
        dry: false,
        config: tempConfigPath,
      })
    ).toBeUndefined();
    expect(fs.readFileSync(tempShimPath, 'utf-8')).toBe(
      afterQueriesAndSuspense
    );
  });

  it.each([
    'HooksAndQueriesFixture.tsx',
    'FetchFiltersCacheFixture.tsx',
    'QueryableWriteFixture.tsx',
    'BasicHooksScenario.tsx',
    'QueriesAndSuspenseScenario.tsx',
    'UnscopedInvalidationScenario.tsx',
    'OptimisticCacheScenario.tsx',
    'ImperativeFetchScenario.tsx',
    'SkipTokenQueryFixture.tsx',
    'CallbacksMigrationScenario.tsx',
  ] as const)(
    'matches snapshot and is idempotent for %s',
    async (fixtureRelPath) => {
      await transformFixtureAndVerifySnapshot({
        fixtureRelPath,
        snapshotRelPath: fixtureRelPath,
        codemodConfig: defaultBundlerConfig,
      });
    }
  );

  it.each([
    {
      fixtureRelPath: 'ContextClientScenario.tsx',
      snapshotRelPath: 'ContextClientScenarioProvider.tsx',
      queryClientSource: 'useQueryClient' as const,
    },
    {
      fixtureRelPath: 'ContextClientScenario.tsx',
      snapshotRelPath: 'ContextClientScenarioApiOptions.tsx',
      queryClientSource: 'context' as const,
    },
  ])(
    'matches snapshot and is idempotent for $fixtureRelPath under queryClient.source=$queryClientSource',
    async ({ fixtureRelPath, snapshotRelPath, queryClientSource }) => {
      const output = await transformFixtureAndVerifySnapshot({
        fixtureRelPath,
        snapshotRelPath,
        codemodConfig: {
          clients: createBundlerClients(queryClientSource),
          shim: defaultBundlerConfig.shim,
        },
      });

      if (queryClientSource === 'useQueryClient') {
        expect(output).not.toContain('.queryClient');
      }
    }
  );

  it('matches snapshot and is idempotent for pre-created export default SPA fixture spa/SpaPolicyCard.tsx', async () => {
    await transformFixtureAndVerifySnapshot({
      fixtureRelPath: 'spa/SpaPolicyCard.tsx',
      snapshotRelPath: 'spa/SpaPolicyCard.tsx',
      codemodConfig: spaConfig,
    });
  });

  it('matches snapshot and is idempotent for NodeNext explicit .js imports', async () => {
    await transformFixtureAndVerifySnapshot({
      fixturesDir: nodenextFixturesDir,
      snapshotsDir: nodenextSnapshotsDir,
      fixtureRelPath: 'NodeNextFixture.tsx',
      snapshotRelPath: 'NodeNextFixture.tsx',
      codemodConfig: nodeNextConfig,
      snapshotSecondPassConfig: nodeNextSnapshotConfig,
    });

    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'qraft-nodenext-shim-snap-')
    );
    tempDirs.push(tempDir);
    const tempShimPath = path.join(tempDir, 'qraft-migration-shims.ts');
    const tempConfigPath = writeTempConfig({
      clients: nodenextClients,
      shim: {
        filePath: tempShimPath,
        importExtension: '.js',
      },
    });

    const fixturePath = path.join(nodenextFixturesDir, 'NodeNextFixture.tsx');
    const source = fs.readFileSync(fixturePath, 'utf-8');
    const writtenOutput = runTransform(source, fixturePath, {
      dry: false,
      config: tempConfigPath,
    });
    expect(writtenOutput).toBeDefined();
    expect(fs.existsSync(tempShimPath)).toBe(true);

    const shimContent = fs.readFileSync(tempShimPath, 'utf-8');
    await expect(shimContent).toMatchFileSnapshot(
      path.join(nodenextSnapshotsDir, 'qraft-migration-shims.ts')
    );

    expect(shimContent).toMatch(/export function qraftShimQueryParams\b/);
    expect(shimContent).toMatch(/export function qraftShimSplitQueryOptions\b/);
    expect(shimContent).not.toMatch(
      /export function qraftShimInfiniteQueryParams\b/
    );
    expect(shimContent).not.toMatch(
      /export function qraftShimSplitInfiniteQueryOptions\b/
    );
    expect(shimContent).not.toMatch(
      /export function qraftShimWithInfinitePages\b/
    );
    expect(shimContent).not.toMatch(/export function qraftShimQueryFilter\b/);
    expect(collectExportedFunctionImplementations(shimContent)).toEqual([
      'qraftShimQueryParams',
      'qraftShimSplitQueryOptions',
    ]);
    expect(collectTopLevelTypeAliases(shimContent)).toEqual([
      'RegularOperationQueryKeyTuple',
      'DistributiveOmit',
      'SplitOptionsRest',
      'ExtractLegacyQueryOptionsParams',
    ]);

    expect(
      runTransform(shimContent, tempShimPath, {
        config: tempConfigPath,
      })
    ).toBeUndefined();
  });

  it('matches snapshot and is idempotent for NodeNext callbacks migration', async () => {
    await transformFixtureAndVerifySnapshot({
      fixturesDir: nodenextFixturesDir,
      snapshotsDir: nodenextSnapshotsDir,
      fixtureRelPath: 'NodeNextCallbacksFixture.tsx',
      snapshotRelPath: 'NodeNextCallbacksFixture.tsx',
      codemodConfig: nodeNextConfig,
      snapshotSecondPassConfig: nodeNextSnapshotConfig,
    });
  });
});

function createBundlerClients(
  contextQueryClientSource: 'useQueryClient' | 'context' = 'useQueryClient'
): readonly ClientTestConfig[] {
  const contextQueryClient: ClientQueryClientStrategyConfig =
    contextQueryClientSource === 'context'
      ? { source: 'context' }
      : { source: 'useQueryClient' };

  return [
    {
      modules: [
        {
          filePath: path.join(bundlerDir, 'clients/apiClient.ts'),
          export: 'api',
        },
        {
          filePath: path.join(bundlerDir, 'clients/queryableWriteClient.ts'),
          export: 'api',
        },
      ],
    },
    {
      factory: 'createAPIClient',
      context: 'APIClientContext',
      outputDir: path.join(bundlerDir, 'generated/context-api'),
      queryClient: contextQueryClient,
    },
    {
      factory: 'createAllCallbacksReactAPIClient',
      context: 'InternalReactAPIClientContext',
      outputDir: path.join(bundlerDir, 'generated/context-api'),
      queryClient: contextQueryClient,
    },
  ];
}

async function transformFixtureAndVerifySnapshot(params: {
  readonly fixturesDir?: string;
  readonly snapshotsDir?: string;
  readonly fixtureRelPath: string;
  readonly snapshotRelPath: string;
  readonly codemodConfig: CodemodTestConfig;
  readonly snapshotSecondPassConfig?: CodemodTestConfig;
}): Promise<string> {
  const baseFixturesDir = params.fixturesDir ?? bundlerFixturesDir;
  const baseSnapshotsDir = params.snapshotsDir ?? bundlerSnapshotsDir;
  const fixtureAbsPath = path.join(baseFixturesDir, params.fixtureRelPath);
  const snapshotAbsPath = path.join(baseSnapshotsDir, params.snapshotRelPath);
  const source = fs.readFileSync(fixtureAbsPath, 'utf-8');

  const fixtureConfigPath = writeTempConfig(params.codemodConfig);
  const snapshotConfigPath = writeTempConfig(
    params.snapshotSecondPassConfig ?? {
      ...params.codemodConfig,
      shim: {
        ...params.codemodConfig.shim,
        filePath: path.join(baseSnapshotsDir, 'qraft-migration-shims.ts'),
      },
    }
  );

  const firstPass = runTransform(source, fixtureAbsPath, {
    config: fixtureConfigPath,
  });
  expect(firstPass).toBeDefined();

  const secondPassOnFixturePath = runTransform(firstPass!, fixtureAbsPath, {
    config: fixtureConfigPath,
  });
  expect(secondPassOnFixturePath).toBeUndefined();

  const secondPassOnSnapshotPath = runTransform(firstPass!, snapshotAbsPath, {
    config: snapshotConfigPath,
  });
  expect(secondPassOnSnapshotPath).toBeUndefined();

  await expect(firstPass).toMatchFileSnapshot(snapshotAbsPath);
  return firstPass!;
}

function writeTempConfig(config: CodemodTestConfig): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-codemod-config-'));
  tempDirs.push(dir);
  const configPath = path.join(dir, 'qraft-codemod.json');
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  return configPath;
}

function runTransform(
  source: string,
  filePath: string,
  options: Options
): string | undefined {
  return migrateToOptionsAndFiltersCodemod(
    { source, path: filePath },
    {
      jscodeshift,
      j: jscodeshift,
      stats: () => {},
      report: () => {},
    },
    {
      cwd: packageRoot,
      dry: true,
      ...options,
    }
  );
}

function collectExportedFunctionImplementations(source: string): string[] {
  const root = jscodeshift(source);
  const program = root.find(jscodeshift.Program).nodes()[0];
  const exportedNames: string[] = [];

  for (const statement of program?.body ?? []) {
    if (
      jscodeshift.ExportNamedDeclaration.check(statement) &&
      jscodeshift.FunctionDeclaration.check(statement.declaration) &&
      jscodeshift.Identifier.check(statement.declaration.id)
    ) {
      exportedNames.push(statement.declaration.id.name);
    }
  }

  return exportedNames;
}

function collectTopLevelTypeAliases(source: string): string[] {
  const root = jscodeshift(source);
  const program = root.find(jscodeshift.Program).nodes()[0];
  const typeAliasNames: string[] = [];

  for (const statement of program?.body ?? []) {
    if (
      jscodeshift.TSTypeAliasDeclaration.check(statement) &&
      jscodeshift.Identifier.check(statement.id)
    ) {
      typeAliasNames.push(statement.id.name);
    }
  }

  return typeAliasNames;
}
