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

    expect(
      runTransform(shimContent, tempShimPath, {
        config: tempConfigPath,
      })
    ).toBeUndefined();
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
