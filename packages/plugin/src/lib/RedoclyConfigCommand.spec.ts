import '@qraft/test-utils/vitestFsMock';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { describe, expect, test } from 'vitest';

describe('RedoclyConfigCommand', () => {
  const redoclyConfigPath =
    dirname(
      createRequire(process.cwd()).resolve(
        '@openapi-qraft/test-fixtures/openapi.json'
      )
    ) + '/redocly.yaml';

  test('processes only x-openapi-qraft options', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');

    const command = new RedoclyConfigCommand();

    await expect(
      command.parseConfig(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (
            processArgv,
            processArgvParseOptions
          ) => [processArgv, processArgvParseOptions],
        },
        ['--redocly', redoclyConfigPath],
        {
          from: 'user',
        }
      )
    ).resolves.toMatchInlineSnapshot(`
      [
        [
          [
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
          {
            "from": "user",
          },
        ],
        [
          [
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
          {
            "from": "user",
          },
        ],
      ]
    `);
  });

  test('processes specific API entry', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');

    const command = new RedoclyConfigCommand();

    await expect(
      command.parseConfig(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (
            processArgv,
            processArgvParseOptions
          ) => [processArgv, processArgvParseOptions],
        },
        [
          'dummy-node',
          'dummy-qraft-bin',
          'main@internal',
          '--redocly',
          redoclyConfigPath,
        ]
      )
    ).resolves.toMatchInlineSnapshot(`
      [
        [
          [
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
          {
            "from": "user",
          },
        ],
      ]
    `);
  });

  test('fails when specific API entry is provided but not found', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');

    const command = new RedoclyConfigCommand();

    await expect(
      command.parseConfig(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (
            processArgv,
            processArgvParseOptions
          ) => [processArgv, processArgvParseOptions],
        },
        [
          'dummy-node',
          'dummy-qraft-bin',
          'main@internal',
          'not-existing-api',
          '--redocly',
          redoclyConfigPath,
        ]
      )
    ).rejects.toThrow(
      /not-existing-api.*not found in the Redocly configuration/i
    );
  });

  test('includes apiName and omits stack traces for expected CLI errors in forEachRedoclyAPIEntry', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { QraftCliError } = await import('./cliErrors.js');

    let caughtError: unknown;
    try {
      await RedoclyConfigCommand.forEachRedoclyAPIEntry(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
            main: ['main', '--output-dir', './out'],
            admin: ['admin', '--output-dir', './admin-out'],
          },
        },
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName]) => {
            if (apiName === 'admin') {
              throw new QraftCliError('Invalid --filter-callbacks value');
            }
            return apiName;
          },
        }
      );
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(QraftCliError);
    const message = (caughtError as Error).message;
    expect(message).toContain('Failed to generate API client for "admin":');
    expect(message).toContain('Invalid --filter-callbacks value');
    expect(message).not.toContain('The following errors occurred');
    expect(message).not.toContain('CommanderError:');
    expect(message).not.toMatch(/\n\s+at /);
  });

  test('includes apiName and avoids duplicating error.message for unexpected errors', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { QraftCliError } = await import('./cliErrors.js');

    let caughtError: unknown;
    try {
      await RedoclyConfigCommand.forEachRedoclyAPIEntry(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
            billing: ['billing', '--output-dir', './out'],
          },
        },
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
            throw new Error('Unexpected parser crash');
          },
        }
      );
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(QraftCliError);
    const message = (caughtError as Error).message;
    expect(message).toContain('Failed to generate API client for "billing":');
    expect(message.split('Unexpected parser crash')).toHaveLength(2);
    expect(message).toMatch(/\n\s+at /);
  });

  test('runs child callbacks with exitOverride and suppressed outputError context', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { getCliContext } = await import('./cliReporter.js');

    let observedContext: ReturnType<typeof getCliContext>;

    await RedoclyConfigCommand.forEachRedoclyAPIEntry(
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
          main: ['main', '--output-dir', './out'],
        },
      },
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
          observedContext = getCliContext();
          return 'ok';
        },
      }
    );

    expect(observedContext?.exitOverride).toBe(true);
    expect(observedContext?.suppressOutputError).toBe(true);
  });
});
