import type { Options } from 'jscodeshift';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateToOptionsAndFiltersCodemod } from '@openapi-qraft/react-client-codemod';
import jscodeshiftModule from 'jscodeshift';
import { afterEach, describe, expect, it } from 'vitest';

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

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('migrate-to-options-and-filters typed file snapshots', () => {
  const defaultShimOptions: Options = {
    redocly: './redocly.yaml',
    'shim-path': path.join(bundlerFixturesDir, 'qraft-migration-shims.ts'),
  };

  const spaOptions: Options = {
    redocly: './redocly.yaml',
    'client-modules': './src/bundler/clients/spa/api/client.ts#default',
    'react-query-client': 'import',
    'pass-query-client-to-hooks': true,
    'query-client-import': '../../clients/spa/lib/queryClient#queryClient',
    'shim-path': path.join(bundlerFixturesDir, 'qraft-migration-shims.ts'),
  };

  it('generates and snapshots qraft-migration-shims.ts and skips transforming it', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-shim-snap-'));
    tempDirs.push(tempDir);
    const tempShimPath = path.join(tempDir, 'qraft-migration-shims.ts');

    const fixturePath = path.join(
      bundlerFixturesDir,
      'FetchFiltersCacheFixture.tsx'
    );
    const source = fs.readFileSync(fixturePath, 'utf-8');
    const output = runTransform(source, fixturePath, {
      dry: false,
      redocly: './redocly.yaml',
      'shim-path': tempShimPath,
    });
    expect(output).toBeDefined();
    expect(fs.existsSync(tempShimPath)).toBe(true);

    const shimContent = fs.readFileSync(tempShimPath, 'utf-8');
    await expect(shimContent).toMatchFileSnapshot(
      path.join(bundlerSnapshotsDir, 'qraft-migration-shims.ts')
    );

    expect(
      runTransform(shimContent, tempShimPath, {
        'shim-path': tempShimPath,
      })
    ).toBeUndefined();
    expect(
      runTransform(
        shimContent,
        path.join(bundlerSnapshotsDir, 'qraft-migration-shims.ts'),
        {
          'shim-path': path.join(
            bundlerSnapshotsDir,
            'qraft-migration-shims.ts'
          ),
        }
      )
    ).toBeUndefined();
  });

  it('supports custom and empty --shim-file-header when writing qraft-migration-shims.ts', () => {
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
    const eslintOutput = runTransform(source, fixturePath, {
      dry: false,
      redocly: './redocly.yaml',
      'shim-path': eslintShimPath,
      'shim-file-header': '/* eslint-disable */',
    });
    expect(eslintOutput).toBeDefined();
    const eslintContent = fs.readFileSync(eslintShimPath, 'utf-8');
    expect(
      eslintContent.startsWith(
        '/* eslint-disable */\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    const emptyHeaderShimPath = path.join(tempDir, 'no-header-shims.ts');
    const emptyHeaderOutput = runTransform(source, fixturePath, {
      dry: false,
      redocly: './redocly.yaml',
      'shim-path': emptyHeaderShimPath,
      'shim-file-header': '',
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
        options: defaultShimOptions,
      });
    }
  );

  it.each([
    {
      fixtureRelPath: 'ContextClientScenario.tsx',
      snapshotRelPath: 'ContextClientScenarioProvider.tsx',
      contextMode: 'provider' as const,
    },
    {
      fixtureRelPath: 'ContextClientScenario.tsx',
      snapshotRelPath: 'ContextClientScenarioApiOptions.tsx',
      contextMode: 'apiOptions' as const,
    },
  ])(
    'matches snapshot and is idempotent for $fixtureRelPath under contextQueryClient=$contextMode',
    async ({ fixtureRelPath, snapshotRelPath, contextMode }) => {
      const output = await transformFixtureAndVerifySnapshot({
        fixtureRelPath,
        snapshotRelPath,
        options: {
          ...defaultShimOptions,
          'context-query-client': contextMode,
        },
      });

      if (contextMode === 'provider') {
        expect(output).not.toContain('.queryClient');
      }
    }
  );

  it('matches snapshot and is idempotent for pre-created export default SPA fixture spa/SpaPolicyCard.tsx', async () => {
    await transformFixtureAndVerifySnapshot({
      fixtureRelPath: 'spa/SpaPolicyCard.tsx',
      snapshotRelPath: 'spa/SpaPolicyCard.tsx',
      options: spaOptions,
    });
  });

  it('matches snapshot and is idempotent for NodeNext explicit .js imports', async () => {
    const nodeNextFixtureOptions: Options = {
      redocly: './redocly.nodenext.yaml',
      'shim-path': path.join(nodenextFixturesDir, 'qraft-migration-shims.ts'),
    };
    const nodeNextSnapshotOptions: Options = {
      redocly: './redocly.nodenext.yaml',
      'shim-path': path.join(nodenextSnapshotsDir, 'qraft-migration-shims.ts'),
    };

    await transformFixtureAndVerifySnapshot({
      fixturesDir: nodenextFixturesDir,
      snapshotsDir: nodenextSnapshotsDir,
      fixtureRelPath: 'NodeNextFixture.tsx',
      snapshotRelPath: 'NodeNextFixture.tsx',
      options: nodeNextFixtureOptions,
      snapshotSecondPassOptions: nodeNextSnapshotOptions,
    });

    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'qraft-nodenext-shim-snap-')
    );
    tempDirs.push(tempDir);
    const tempShimPath = path.join(tempDir, 'qraft-migration-shims.ts');

    const fixturePath = path.join(nodenextFixturesDir, 'NodeNextFixture.tsx');
    const source = fs.readFileSync(fixturePath, 'utf-8');
    const writtenOutput = runTransform(source, fixturePath, {
      dry: false,
      redocly: './redocly.nodenext.yaml',
      'shim-path': tempShimPath,
    });
    expect(writtenOutput).toBeDefined();
    expect(fs.existsSync(tempShimPath)).toBe(true);

    const shimContent = fs.readFileSync(tempShimPath, 'utf-8');
    await expect(shimContent).toMatchFileSnapshot(
      path.join(nodenextSnapshotsDir, 'qraft-migration-shims.ts')
    );

    expect(
      runTransform(shimContent, tempShimPath, {
        redocly: './redocly.nodenext.yaml',
        'shim-path': tempShimPath,
      })
    ).toBeUndefined();
  });
});

async function transformFixtureAndVerifySnapshot(params: {
  readonly fixturesDir?: string;
  readonly snapshotsDir?: string;
  readonly fixtureRelPath: string;
  readonly snapshotRelPath: string;
  readonly options: Options;
  readonly snapshotSecondPassOptions?: Options;
}): Promise<string> {
  const baseFixturesDir = params.fixturesDir ?? bundlerFixturesDir;
  const baseSnapshotsDir = params.snapshotsDir ?? bundlerSnapshotsDir;
  const fixtureAbsPath = path.join(baseFixturesDir, params.fixtureRelPath);
  const snapshotAbsPath = path.join(baseSnapshotsDir, params.snapshotRelPath);
  const source = fs.readFileSync(fixtureAbsPath, 'utf-8');

  const firstPass = runTransform(source, fixtureAbsPath, params.options);
  expect(firstPass).toBeDefined();

  const secondPassOnFixturePath = runTransform(
    firstPass!,
    fixtureAbsPath,
    params.options
  );
  expect(secondPassOnFixturePath).toBeUndefined();

  const secondPassOnSnapshotPath = runTransform(
    firstPass!,
    snapshotAbsPath,
    params.snapshotSecondPassOptions ?? {
      ...params.options,
      'shim-path': path.join(baseSnapshotsDir, 'qraft-migration-shims.ts'),
    }
  );
  expect(secondPassOnSnapshotPath).toBeUndefined();

  await expect(firstPass).toMatchFileSnapshot(snapshotAbsPath);
  return firstPass!;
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
