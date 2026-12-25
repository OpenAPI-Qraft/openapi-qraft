import '@qraft/test-utils/vitestFsMock';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import c from 'ansi-colors';
import { describe, expect, test, vi } from 'vitest';
import { createNoopReporter } from './cliReporter.js';

function createMockReporter() {
  return {
    start: vi.fn(),
    update: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    succeed: vi.fn(),
    fail: vi.fn(),
    stop: vi.fn(),
  };
}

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

    const command = new RedoclyConfigCommand(undefined, {
      reporter: createNoopReporter(),
    });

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

    const command = new RedoclyConfigCommand(undefined, {
      reporter: createNoopReporter(),
    });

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

    const command = new RedoclyConfigCommand(undefined, {
      reporter: createNoopReporter(),
    });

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

  test('throws QraftCliError immediately when an explicit API lacks x-openapi-qraft', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { QraftCliError } = await import('./cliErrors.js');

    const command = new RedoclyConfigCommand(undefined, {
      reporter: createNoopReporter(),
    });

    await expect(
      command.parseConfig(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: () => 'ok',
        },
        ['not-gen', '--redocly', redoclyConfigPath],
        { from: 'user' }
      )
    ).rejects.toMatchObject({
      code: 'ERR_MISSING_API_CONFIG',
      exitCode: 1,
    });

    await expect(
      new RedoclyConfigCommand(undefined, {
        reporter: createNoopReporter(),
      }).parseConfig(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: () => 'ok',
        },
        ['not-gen', '--redocly', redoclyConfigPath],
        { from: 'user' }
      )
    ).rejects.toBeInstanceOf(QraftCliError);
  });

  test('collapses skipped APIs without --debug and lists them with --debug', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');

    const normalReporter = createMockReporter();
    await new RedoclyConfigCommand(undefined, {
      reporter: normalReporter,
    }).parseConfig(
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: () => 'ok',
      },
      ['--redocly', redoclyConfigPath],
      { from: 'user' }
    );

    const normalInfos = normalReporter.info.mock.calls.map(([msg]) =>
      c.unstyle(String(msg))
    );
    expect(normalInfos).toEqual([
      'Skipped 1 API without "x-openapi-qraft" (use --debug to list)',
    ]);
    expect(normalInfos.join('\n')).not.toContain('Loading Redocly');
    expect(normalInfos.join('\n')).not.toContain('bin ');

    const debugReporter = createMockReporter();
    await new RedoclyConfigCommand(undefined, {
      reporter: debugReporter,
      debug: true,
    }).parseConfig(
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: () => 'ok',
      },
      ['--redocly', redoclyConfigPath],
      { from: 'user' }
    );

    const debugInfos = debugReporter.info.mock.calls.map(([msg]) =>
      c.unstyle(String(msg))
    );
    expect(debugInfos).toContain(
      'Skipped 1 API without "x-openapi-qraft": not-gen'
    );
  });

  test('shows verbose bin command dump ONLY when --debug is enabled', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');

    const normalReporter = createMockReporter();
    await RedoclyConfigCommand.forEachRedoclyAPIEntry(
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
          main: ['main', '--output-dir', './out'],
        },
      },
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => 'ok',
      },
      { reporter: normalReporter, debug: false }
    );
    expect(normalReporter.info).not.toHaveBeenCalled();

    const debugReporter = createMockReporter();
    await RedoclyConfigCommand.forEachRedoclyAPIEntry(
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
          main: ['main', '--output-dir', './out'],
        },
      },
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => 'ok',
      },
      { reporter: debugReporter, debug: true }
    );
    expect(debugReporter.info).toHaveBeenCalledOnce();
    expect(c.unstyle(debugReporter.info.mock.calls[0][0])).toContain(
      'bin main --output-dir ./out'
    );
  });

  test('buffers multi-API output atomically with parent progress, nested warnings, and final summary', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { QraftCliError } = await import('./cliErrors.js');

    const reporter = createMockReporter();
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
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async (
            [apiName],
            _parseOptions,
            context
          ) => {
            expect(context?.isMultiApi).toBe(true);
            if (apiName === 'main') {
              context?.reporter.warn('Legacy syntax used');
              return { filesWritten: 5, outputDir: './out', durationMs: 12 };
            }
            throw new QraftCliError('Invalid --filter-callbacks value');
          },
        },
        { reporter, debug: false }
      );
    } catch (error) {
      caughtError = error;
    }

    expect(reporter.start).toHaveBeenCalledWith('Generating 2 APIs (0/2)...');
    expect(reporter.succeed).toHaveBeenCalledOnce();
    const succeedMsg = c.unstyle(reporter.succeed.mock.calls[0][0]);
    expect(succeedMsg).toContain('main → ./out (5 files,');
    expect(succeedMsg).toContain('Legacy syntax used');

    expect(reporter.fail).toHaveBeenCalledOnce();
    const failMsg = c.unstyle(reporter.fail.mock.calls[0][0]);
    expect(failMsg).toContain('admin → ./admin-out');
    expect(failMsg).toContain('Invalid --filter-callbacks value');
    expect(failMsg).not.toMatch(/\n\s+at /);

    expect(caughtError).toBeInstanceOf(QraftCliError);
    expect((caughtError as Error).message).toContain(
      'Generated 1 of 2 APIs (1 failed,'
    );

    // Under --debug, multi-API mode renders QraftCliError.cause too
    const debugReporter = createMockReporter();
    await expect(
      RedoclyConfigCommand.forEachRedoclyAPIEntry(
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
            main: ['main', '--output-dir', './out'],
            broken: ['broken', '--output-dir', './broken-out'],
          },
        },
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName]) => {
            if (apiName === 'broken') {
              throw new QraftCliError('Failed to read schema', {
                code: 'ERR_INVALID_OPENAPI_SCHEMA',
                cause: new Error('ENOENT: missing broken.yaml'),
              });
            }
            return { filesWritten: 1, outputDir: './out', durationMs: 5 };
          },
        },
        { reporter: debugReporter, debug: true }
      )
    ).rejects.toBeInstanceOf(QraftCliError);

    const debugFailMsg = c.unstyle(debugReporter.fail.mock.calls[0][0]);
    expect(debugFailMsg).toContain('Failed to read schema');
    expect(debugFailMsg).toContain('Caused by:');
    expect(debugFailMsg).toContain('ENOENT: missing broken.yaml');
  });

  test('includes apiName and respects debug flag for unexpected errors in single-API mode', async () => {
    const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
      await import('./RedoclyConfigCommand.js');
    const { QraftCliError } = await import('./cliErrors.js');

    let nonDebugError: unknown;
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
        },
        { reporter: createNoopReporter(), debug: false }
      );
    } catch (error) {
      nonDebugError = error;
    }

    expect(nonDebugError).toBeInstanceOf(QraftCliError);
    const nonDebugMsg = (nonDebugError as Error).message;
    expect(nonDebugMsg).toContain(
      'Failed to generate API client for "billing":'
    );
    expect(nonDebugMsg).toContain('Unexpected parser crash');
    expect(nonDebugMsg).toContain(
      'Run with --debug or QRAFT_DEBUG=1 for the full stack trace.'
    );
    expect(nonDebugMsg).not.toMatch(/\n\s+at /);

    let debugError: unknown;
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
        },
        { reporter: createNoopReporter(), debug: true }
      );
    } catch (error) {
      debugError = error;
    }

    expect(debugError).toBeInstanceOf(QraftCliError);
    const debugMsg = (debugError as Error).message;
    expect(debugMsg).toContain('Failed to generate API client for "billing":');
    expect(debugMsg.split('Unexpected parser crash')).toHaveLength(2);
    expect(debugMsg).toMatch(/\n\s+at /);
  });
});
