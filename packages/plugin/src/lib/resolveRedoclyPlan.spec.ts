import '@qraft/test-utils/vitestFsMock';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import { createNoopPresenter } from './cliPresenter.js';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from './getRedocAPIsToQraft.js';
import { normalizeOutputDirPath } from './QraftCommand.js';
import { buildRedoclyPlan, resolveRedoclyPlan } from './resolveRedoclyPlan.js';

describe('resolveRedoclyPlan', () => {
  const redoclyConfigPath =
    dirname(
      createRequire(process.cwd()).resolve(
        '@openapi-qraft/test-fixtures/openapi.json'
      )
    ) + '/redocly.yaml';

  test('returns undefined when --redocly is not specified', async () => {
    const plan = await resolveRedoclyPlan(
      ['./openapi.json', '-o', './out'],
      { from: 'user' },
      {
        configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
        presenter: createNoopPresenter(),
      }
    );

    expect(plan).toBeUndefined();
  });

  test('resolves all x-openapi-qraft entries and tracks skipped APIs inside presenter.phase', async () => {
    const presenter = createNoopPresenter();
    const phaseSpy = vi.spyOn(presenter, 'phase');

    const plan = await resolveRedoclyPlan(
      ['--redocly', redoclyConfigPath],
      { from: 'user' },
      {
        configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
        presenter,
      }
    );

    expect(phaseSpy).toHaveBeenCalledWith(
      'Loading Redocly configuration...',
      expect.any(Function)
    );
    expect(plan).toBeDefined();
    expect(plan?.skippedApiNames).toEqual(['not-gen']);
    expect(plan?.configKeysLabel).toBe('"x-openapi-qraft"');
    expect(plan?.relativeConfigPath).toBe('../test-fixtures/redocly.yaml');
    expect(plan?.entries).toMatchInlineSnapshot(`
      [
        {
          "apiName": "main",
          "argv": [
            "main",
            "--redocly",
            "../test-fixtures/redocly.yaml",
            "--output-dir",
            "../test-fixtures/src/api",
            "--plugin",
            "tanstack-query-react",
            "--plugin",
            "openapi-typescript",
            "--clean",
            "--explicit-import-extensions",
            "--openapi-types-file-name",
            "openapi.ts",
            "--filter-services",
            "/approval_policies/**",
            "/entities/**",
            "/files/**",
            "!/internal/**",
            "--operation-predefined-parameters",
            "/approval_policies/{approval_policy_id}/** => header.x-monite-entity-id",
            "--operation-predefined-parameters",
            "/entities/{entity_id}/documents => header.x-monite-version",
            "--operation-name-modifier",
            "/files/list:[a-zA-Z]+List ==> findAll",
          ],
          "configKey": "x-openapi-qraft",
          "outputDir": "../test-fixtures/src/api",
        },
        {
          "apiName": "main@internal",
          "argv": [
            "main@internal",
            "--redocly",
            "../test-fixtures/redocly.yaml",
            "--output-dir",
            "../test-fixtures/src/internal-api",
            "--plugin",
            "tanstack-query-react",
            "--plugin",
            "openapi-typescript",
            "--filter-services",
            "/internal/**",
          ],
          "configKey": "x-openapi-qraft",
          "outputDir": "../test-fixtures/src/internal-api",
        },
      ]
    `);
  });

  test('resolves a specific API entry with default node argv layout', async () => {
    const plan = await resolveRedoclyPlan(
      [
        'dummy-node',
        'dummy-qraft-bin',
        'main@internal',
        '--redocly',
        redoclyConfigPath,
      ],
      undefined,
      {
        configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
        presenter: createNoopPresenter(),
      }
    );

    expect(plan?.skippedApiNames).toEqual([]);
    expect(plan?.entries).toMatchInlineSnapshot(`
      [
        {
          "apiName": "main@internal",
          "argv": [
            "main@internal",
            "--redocly",
            "../test-fixtures/redocly.yaml",
            "--output-dir",
            "../test-fixtures/src/internal-api",
            "--plugin",
            "tanstack-query-react",
            "--plugin",
            "openapi-typescript",
            "--filter-services",
            "/internal/**",
          ],
          "configKey": "x-openapi-qraft",
          "outputDir": "../test-fixtures/src/internal-api",
        },
      ]
    `);
  });

  test('fails with ERR_API_NOT_FOUND when a specific API entry is not found', async () => {
    await expect(
      resolveRedoclyPlan(
        [
          'dummy-node',
          'dummy-qraft-bin',
          'main@internal',
          'not-existing-api',
          '--redocly',
          redoclyConfigPath,
        ],
        undefined,
        {
          configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
          presenter: createNoopPresenter(),
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_API_NOT_FOUND',
      exitCode: 1,
      message: expect.stringMatching(
        /not-existing-api.*not found in the Redocly configuration/i
      ),
    });
  });

  test('throws QraftCliError with ERR_MISSING_API_CONFIG when an explicit API lacks x-openapi-qraft', async () => {
    await expect(
      resolveRedoclyPlan(
        ['not-gen', '--redocly', redoclyConfigPath],
        { from: 'user' },
        {
          configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
          presenter: createNoopPresenter(),
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_MISSING_API_CONFIG',
      exitCode: 1,
    });

    await expect(
      resolveRedoclyPlan(
        ['not-gen', '--redocly', redoclyConfigPath],
        { from: 'user' },
        {
          configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
          presenter: createNoopPresenter(),
        }
      )
    ).rejects.toBeInstanceOf(QraftCliError);
  });

  test('buildRedoclyPlan loads and builds plan directly without Commander', async () => {
    const plan = await buildRedoclyPlan({
      redocly: redoclyConfigPath,
      apis: ['main@internal'],
      configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
    });

    expect(plan.skippedApiNames).toEqual([]);
    expect(plan.relativeConfigPath).toBe('../test-fixtures/redocly.yaml');
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0].apiName).toBe('main@internal');
  });

  test('resolves output-dir "." to cwd instead of filesystem root', async () => {
    const dotConfigPath = join(process.cwd(), '.redocly-dot-output-test.yaml');
    fs.writeFileSync(
      dotConfigPath,
      [
        'apis:',
        '  dot-api:',
        '    root: ./schema.json',
        '    x-openapi-qraft:',
        '      output-dir: .',
      ].join('\n')
    );

    try {
      const plan = await buildRedoclyPlan({
        redocly: dotConfigPath,
        configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
      });

      expect(plan.entries).toHaveLength(1);
      expect(plan.entries[0].outputDir).toBe('.');
      expect(plan.entries[0].argv).toContain('--output-dir');
      expect(
        plan.entries[0].argv[plan.entries[0].argv.indexOf('--output-dir') + 1]
      ).toBe('.');

      const resolvedUrl = normalizeOutputDirPath(plan.entries[0].outputDir!);
      expect(resolvedUrl.href).toBe(
        pathToFileURL(`${process.cwd()}${sep}`).href
      );
      expect(resolvedUrl.href).not.toBe('file:///');
    } finally {
      fs.rmSync(dotConfigPath, { force: true });
    }
  });

  test('throws QraftCliError with ERR_MISSING_APIS when no APIs match requested config keys', async () => {
    await expect(
      resolveRedoclyPlan(
        ['--redocly', redoclyConfigPath],
        { from: 'user' },
        {
          configKeys: ['x-nonexistent-qraft'],
          presenter: createNoopPresenter(),
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_MISSING_APIS',
      exitCode: 1,
    });
  });
});
