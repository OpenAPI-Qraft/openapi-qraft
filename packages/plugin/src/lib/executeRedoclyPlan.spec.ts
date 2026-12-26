import type { RedoclyExecutionPlan } from './resolveRedoclyPlan.js';
import { stripVTControlCharacters } from 'node:util';
import { CommanderError } from 'commander';
import { describe, expect, test, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import {
  createNoopPresenter,
  createTerminalPresenter,
} from './cliPresenter.js';
import { executeRedoclyPlan } from './executeRedoclyPlan.js';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from './getRedocAPIsToQraft.js';

function createCapturedPresenter(debug = false) {
  const chunks: string[] = [];
  const stream = {
    isTTY: false,
    write: vi.fn((chunk: string) => {
      chunks.push(chunk);
      return true;
    }),
  } as unknown as NodeJS.WriteStream;

  const presenter = createTerminalPresenter({ stream, debug });

  return {
    presenter,
    chunks,
    plainOutput: () => stripVTControlCharacters(chunks.join('')),
  };
}

function createPlan(
  overrides?: Partial<RedoclyExecutionPlan>
): RedoclyExecutionPlan {
  return {
    configFile: '/repo/redocly.yaml',
    relativeConfigPath: 'redocly.yaml',
    skippedApiNames: [],
    configKeysLabel: '"x-openapi-qraft"',
    entries: [
      {
        apiName: 'main',
        configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
        argv: ['main', '--output-dir', './out'],
        outputDir: './out',
      },
    ],
    ...overrides,
  };
}

describe('executeRedoclyPlan', () => {
  test('reports skipped APIs collapsed without --debug and expanded with --debug', async () => {
    const normal = createCapturedPresenter(false);
    await executeRedoclyPlan(
      createPlan({ skippedApiNames: ['not-gen'] }),
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => ({
          filesWritten: 1,
          outputDir: './out',
          durationMs: 5,
        }),
      },
      normal.presenter,
      { debug: false }
    );

    const normalOutput = normal.plainOutput();
    expect(normalOutput).toContain(
      'Skipped 1 API without "x-openapi-qraft" (use --debug to list)'
    );
    expect(normalOutput).not.toContain('not-gen');
    expect(normalOutput).not.toContain('bin main');

    const debug = createCapturedPresenter(true);
    await executeRedoclyPlan(
      createPlan({ skippedApiNames: ['not-gen'] }),
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => ({
          filesWritten: 1,
          outputDir: './out',
          durationMs: 5,
        }),
      },
      debug.presenter,
      { debug: true }
    );

    const debugOutput = debug.plainOutput();
    expect(debugOutput).toContain(
      'Skipped 1 API without "x-openapi-qraft": not-gen'
    );
    expect(debugOutput).toContain('bin main --output-dir ./out');

    const plural = createCapturedPresenter(false);
    await executeRedoclyPlan(
      createPlan({
        skippedApiNames: ['api-a', 'api-b'],
        configKeysLabel: '"x-openapi-qraft" or "x-asyncapi-qraft"',
      }),
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => ({
          filesWritten: 1,
          outputDir: './out',
          durationMs: 5,
        }),
      },
      plural.presenter,
      { debug: false }
    );
    expect(plural.plainOutput()).toContain(
      'Skipped 2 APIs without "x-openapi-qraft" or "x-asyncapi-qraft" (use --debug to list)'
    );
  });

  test('passes subtitle and task reporter in single-API mode', async () => {
    const { presenter, plainOutput } = createCapturedPresenter(false);

    const results = await executeRedoclyPlan(
      createPlan({ relativeConfigPath: '../redocly.yaml' }),
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async (argv, parseOptions, task) => {
          expect(argv).toEqual(['main', '--output-dir', './out']);
          expect(parseOptions).toEqual({ from: 'user' });
          task.begin('OpenAPI Qraft 1.0.0');
          task.pluginDone({
            name: 'openapi-typescript',
            filesCount: 1,
            durationMs: 4,
          });
          return { filesWritten: 1, outputDir: './out', durationMs: 8 };
        },
      },
      presenter,
      { debug: false }
    );

    expect(results).toEqual([
      { filesWritten: 1, outputDir: './out', durationMs: 8 },
    ]);
    const output = plainOutput();
    expect(output).toContain('OpenAPI Qraft 1.0.0 (../redocly.yaml → main)');
    expect(output).toContain('openapi-typescript (1 file, 4ms)');
    expect(output).toContain('Generated 1 file in ./out (8ms)');
  });

  test('includes apiName and respects debug flag for unexpected errors in single-API mode', async () => {
    const plan = createPlan({
      entries: [
        {
          apiName: 'billing',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['billing', '--output-dir', './out'],
          outputDir: './out',
        },
      ],
    });

    let nonDebugError: unknown;
    try {
      await executeRedoclyPlan(
        plan,
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
            throw new Error('Unexpected parser crash');
          },
        },
        createNoopPresenter(),
        { debug: false }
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
      await executeRedoclyPlan(
        plan,
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
            throw new Error('Unexpected parser crash');
          },
        },
        createNoopPresenter(),
        { debug: true }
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

  test('handles silent Commander errors cleanly in single-API mode', async () => {
    await expect(
      executeRedoclyPlan(
        createPlan(),
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
            throw new CommanderError(0, 'commander.helpDisplayed', '(help)');
          },
        },
        createNoopPresenter(),
        { debug: false }
      )
    ).resolves.toEqual([]);

    const nonZeroHelp = new CommanderError(1, 'commander.help', '(help)');
    await expect(
      executeRedoclyPlan(
        createPlan(),
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
            throw nonZeroHelp;
          },
        },
        createNoopPresenter(),
        { debug: false }
      )
    ).rejects.toBe(nonZeroHelp);
  });

  test('buffers multi-API output atomically with nested warnings, debug cause, and summary QraftCliError', async () => {
    const multiPlan = createPlan({
      entries: [
        {
          apiName: 'main',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['main', '--output-dir', './out'],
          outputDir: './out',
        },
        {
          apiName: 'admin',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['admin', '--output-dir', './admin-out'],
          outputDir: './admin-out',
        },
      ],
    });

    const normal = createCapturedPresenter(false);
    let caughtError: unknown;
    try {
      await executeRedoclyPlan(
        multiPlan,
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName], _opts, task) => {
            if (apiName === 'main') {
              task.warn('Legacy syntax used');
              return { filesWritten: 5, outputDir: './out', durationMs: 12 };
            }
            throw new QraftCliError('Invalid --filter-callbacks value', {
              exitCode: 2,
            });
          },
        },
        normal.presenter,
        { debug: false }
      );
    } catch (error) {
      caughtError = error;
    }

    const normalOutput = normal.plainOutput();
    expect(normalOutput).toContain('main → ./out (5 files,');
    expect(normalOutput).toContain('Legacy syntax used');
    expect(normalOutput).toContain('admin → ./admin-out');
    expect(normalOutput).toContain('Invalid --filter-callbacks value');
    expect(normalOutput).not.toMatch(/\n\s+at /);

    expect(caughtError).toBeInstanceOf(QraftCliError);
    expect((caughtError as QraftCliError).exitCode).toBe(2);
    expect((caughtError as Error).message).toContain(
      'Generated 1 of 2 APIs (1 failed,'
    );

    // Under --debug, multi-API mode renders QraftCliError.cause and command dumps
    const debug = createCapturedPresenter(true);
    await expect(
      executeRedoclyPlan(
        multiPlan,
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName]) => {
            if (apiName === 'admin') {
              throw new QraftCliError('Failed to read schema', {
                code: 'ERR_INVALID_OPENAPI_SCHEMA',
                cause: new Error('ENOENT: missing admin.yaml'),
              });
            }
            return { filesWritten: 1, outputDir: './out', durationMs: 5 };
          },
        },
        debug.presenter,
        { debug: true }
      )
    ).rejects.toBeInstanceOf(QraftCliError);

    const debugOutput = debug.plainOutput();
    expect(debugOutput).toContain('bin main --output-dir ./out');
    expect(debugOutput).toContain('Failed to read schema');
    expect(debugOutput).toContain('Caused by:');
    expect(debugOutput).toContain('ENOENT: missing admin.yaml');
  });

  test('executes distinct configKey groups sequentially while keeping same-group entries parallel', async () => {
    const ASYNCAPI_KEY = 'x-asyncapi-qraft';
    const events: string[] = [];

    let resolveOpenApiFirst!: () => void;
    let resolveOpenApiSecond!: () => void;
    const openApiFirstDone = new Promise<void>((resolve) => {
      resolveOpenApiFirst = resolve;
    });
    const openApiSecondDone = new Promise<void>((resolve) => {
      resolveOpenApiSecond = resolve;
    });
    let openApiStartedCount = 0;
    let resolveBothOpenApiStarted!: () => void;
    const bothOpenApiStarted = new Promise<void>((resolve) => {
      resolveBothOpenApiStarted = resolve;
    });

    const mixedPlan = createPlan({
      configKeysLabel: '"x-openapi-qraft" or "x-asyncapi-qraft"',
      entries: [
        {
          apiName: 'openapi-a',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['openapi-a', '--output-dir', './out'],
          outputDir: './out',
        },
        {
          apiName: 'openapi-b',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['openapi-b', '--output-dir', './out'],
          outputDir: './out',
        },
        {
          apiName: 'asyncapi-a',
          configKey: ASYNCAPI_KEY,
          argv: ['asyncapi-a', '--output-dir', './out'],
          outputDir: './out',
        },
        {
          apiName: 'asyncapi-b',
          configKey: ASYNCAPI_KEY,
          argv: ['asyncapi-b', '--output-dir', './out'],
          outputDir: './out',
        },
      ],
    });

    const executionPromise = executeRedoclyPlan(
      mixedPlan,
      {
        [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName]) => {
          events.push(`start:${apiName}`);
          openApiStartedCount += 1;
          if (openApiStartedCount === 2) {
            resolveBothOpenApiStarted();
          }

          if (apiName === 'openapi-a') {
            await openApiFirstDone;
            events.push('fail:openapi-a');
            throw new QraftCliError('openapi-a failed', { exitCode: 1 });
          }

          await openApiSecondDone;
          events.push('end:openapi-b');
          return { filesWritten: 1, outputDir: './out', durationMs: 5 };
        },
        [ASYNCAPI_KEY]: async ([apiName]) => {
          events.push(`start:${apiName}`);
          await Promise.resolve();
          events.push(`end:${apiName}`);
          return { filesWritten: 1, outputDir: './out', durationMs: 5 };
        },
      },
      createNoopPresenter(),
      { debug: false }
    );

    // Wait until both OpenAPI entries have started in parallel
    await bothOpenApiStarted;
    expect(events).toEqual(['start:openapi-a', 'start:openapi-b']);

    // Finishing only the first OpenAPI entry (with error) must NOT start AsyncAPI yet
    resolveOpenApiFirst();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(events).toEqual([
      'start:openapi-a',
      'start:openapi-b',
      'fail:openapi-a',
    ]);

    // Finishing the second OpenAPI entry unblocks AsyncAPI even though openapi-a failed
    resolveOpenApiSecond();
    await expect(executionPromise).rejects.toMatchObject({
      code: 'ERR_REDOCLY_GENERATION_FAILED',
      message: expect.stringContaining('Generated 3 of 4 APIs (1 failed,'),
    });

    const openApiEndIndex = events.indexOf('end:openapi-b');
    const asyncApiFirstStartIndex = events.indexOf('start:asyncapi-a');
    const asyncApiSecondStartIndex = events.indexOf('start:asyncapi-b');
    expect(asyncApiFirstStartIndex).toBeGreaterThan(openApiEndIndex);
    expect(asyncApiSecondStartIndex).toBeGreaterThan(openApiEndIndex);
  });
});
