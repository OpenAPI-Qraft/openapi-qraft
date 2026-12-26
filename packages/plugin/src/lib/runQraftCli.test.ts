import { stripVTControlCharacters } from 'node:util';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import { describe, expect, it, vi } from 'vitest';
import {
  configureQraftCommand,
  formatCliError,
  formatCommanderOutputError,
  formatUnexpectedError,
  isDebugEnabled,
  isExpectedCliError,
  QraftCliError,
} from './cliErrors.js';
import { createTerminalPresenter } from './cliPresenter.js';
import { executeRedoclyPlan } from './executeRedoclyPlan.js';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from './getRedocAPIsToQraft.js';
import { runQraftCli } from './runQraftCli.js';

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
  const errorSpy = vi.spyOn(presenter, 'error');
  const stopSpy = vi.spyOn(presenter, 'stop');

  return {
    presenter,
    errorSpy,
    stopSpy,
    chunks,
    plainOutput: () => stripVTControlCharacters(chunks.join('')),
  };
}

describe('runQraftCli', () => {
  it('renders QraftCliError cleanly without a stack trace and sets exitCode 1', async () => {
    const { presenter, errorSpy, stopSpy, plainOutput } =
      createCapturedPresenter(false);
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        throw new QraftCliError('Missing required plugin', {
          code: 'ERR_MISSING_PLUGIN',
        });
      },
      {
        presenter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(stopSpy).toHaveBeenCalledOnce();
    expect(errorSpy).toHaveBeenCalledOnce();
    const output = plainOutput();
    expect(output).toContain('Missing required plugin');
    expect(output).not.toContain('QraftCliError');
    expect(output).not.toMatch(/\n\s+at /);
  });

  it('preserves cause on QraftCliError and includes cause stack only in debug mode', async () => {
    const cliErrorWithoutCause = new QraftCliError('No cause');
    expect(
      Object.prototype.hasOwnProperty.call(cliErrorWithoutCause, 'cause')
    ).toBe(false);

    const rootCause = new Error('ENOENT: missing file');
    const cliError = new QraftCliError('Failed to load schema', {
      code: 'ERR_INVALID_SCHEMA',
      cause: rootCause,
    });
    expect(cliError.cause).toBe(rootCause);

    const normal = createCapturedPresenter(false);
    await runQraftCli(
      async () => {
        throw cliError;
      },
      {
        presenter: normal.presenter,
        debug: false,
        onExitCode: () => {},
      }
    );
    const normalOutput = normal.plainOutput().trim();
    expect(normalOutput).toContain('Failed to load schema');
    expect(normalOutput).not.toContain('Caused by:');

    const debug = createCapturedPresenter(true);
    await runQraftCli(
      async () => {
        throw cliError;
      },
      {
        presenter: debug.presenter,
        debug: true,
        onExitCode: () => {},
      }
    );
    const debugOutput = debug.plainOutput();
    expect(debugOutput).toContain('Failed to load schema');
    expect(debugOutput).toContain('Caused by:');
    expect(debugOutput).toContain('ENOENT: missing file');
    expect(debugOutput).toMatch(/\n\s+at /);
  });

  it('preserves exitCode without calling presenter.error for silent Commander errors (help/version)', async () => {
    const helpDisplayed = createCapturedPresenter(false);
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        throw new CommanderError(0, 'commander.helpDisplayed', '(outputHelp)');
      },
      {
        presenter: helpDisplayed.presenter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(0);
    expect(helpDisplayed.errorSpy).not.toHaveBeenCalled();
    expect(helpDisplayed.stopSpy).toHaveBeenCalledOnce();
    expect(helpDisplayed.plainOutput()).toBe('');

    const helpNonZero = createCapturedPresenter(false);
    let helpExitCode: number | undefined;
    await runQraftCli(
      async () => {
        throw new CommanderError(1, 'commander.help', '(outputHelp)');
      },
      {
        presenter: helpNonZero.presenter,
        onExitCode: (code) => {
          helpExitCode = code;
        },
      }
    );

    expect(helpExitCode).toBe(1);
    expect(helpNonZero.errorSpy).not.toHaveBeenCalled();
    expect(helpNonZero.stopSpy).toHaveBeenCalledOnce();
    expect(helpNonZero.plainOutput()).toBe('');
  });

  it('classifies duck-typed expected CLI errors across duplicate package instances', async () => {
    const foreignCommanderError = Object.assign(
      new Error('error: unknown option --foo'),
      { code: 'commander.unknownOption', exitCode: 1 }
    );
    expect(isExpectedCliError(foreignCommanderError)).toBe(true);
    expect(isExpectedCliError(new Error('plain error'))).toBe(false);

    const captured = createCapturedPresenter(false);
    let exitCode: number | undefined;
    await runQraftCli(
      async () => {
        throw foreignCommanderError;
      },
      {
        presenter: captured.presenter,
        env: {},
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(captured.errorSpy).toHaveBeenCalledOnce();
    const output = captured.plainOutput();
    expect(output).toContain('unknown option --foo');
    expect(output).not.toContain('error: unknown option');
    expect(output).not.toContain('Run with --debug');
  });

  it('does not duplicate stack traces or causes when single-API Redocly fails under --debug', async () => {
    const singlePlan = {
      configFile: '/repo/redocly.yaml',
      relativeConfigPath: 'redocly.yaml',
      skippedApiNames: [],
      configKeysLabel: '"x-openapi-qraft"',
      entries: [
        {
          apiName: 'billing',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['billing', '--output-dir', './out'],
          outputDir: './out',
        },
      ],
    };

    const unexpected = createCapturedPresenter(true);
    let unexpectedExitCode: number | undefined;
    await runQraftCli(
      async ({ presenter, debug }) => {
        await executeRedoclyPlan(
          singlePlan,
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
              throw new Error('Unexpected parser crash');
            },
          },
          presenter,
          { debug }
        );
      },
      {
        presenter: unexpected.presenter,
        debug: true,
        onExitCode: (code) => {
          unexpectedExitCode = code;
        },
      }
    );

    expect(unexpectedExitCode).toBe(1);
    expect(unexpected.errorSpy).toHaveBeenCalledOnce();
    const unexpectedOutput = unexpected.plainOutput();
    expect(unexpectedOutput).toContain(
      'Failed to generate API client for "billing":'
    );
    expect(unexpectedOutput.split('Unexpected parser crash')).toHaveLength(2);
    expect(unexpectedOutput).toMatch(/\n\s+at /);

    const expectedCause = createCapturedPresenter(true);
    await runQraftCli(
      async ({ presenter, debug }) => {
        await executeRedoclyPlan(
          singlePlan,
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
              throw new QraftCliError('Failed to read OpenAPI schema', {
                code: 'ERR_INVALID_OPENAPI_SCHEMA',
                cause: new Error('ENOENT: missing schema.yaml'),
              });
            },
          },
          presenter,
          { debug }
        );
      },
      {
        presenter: expectedCause.presenter,
        debug: true,
        onExitCode: () => {},
      }
    );

    expect(expectedCause.errorSpy).toHaveBeenCalledOnce();
    const expectedOutput = expectedCause.plainOutput();
    expect(expectedOutput.split('Failed to read OpenAPI schema')).toHaveLength(
      2
    );
    expect(expectedOutput.split('ENOENT: missing schema.yaml')).toHaveLength(2);
    expect(expectedOutput).toContain('Caused by:\n  Error: ENOENT:');
  });

  it('prints multi-API Redocly failure summary exactly once without duplicate lines', async () => {
    const multiPlan = {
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
        {
          apiName: 'broken',
          configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
          argv: ['broken', '--output-dir', './broken'],
          outputDir: './broken',
        },
      ],
    };

    const captured = createCapturedPresenter(false);
    let exitCode: number | undefined;
    await runQraftCli(
      async ({ presenter, debug }) => {
        await executeRedoclyPlan(
          multiPlan,
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async ([apiName]) => {
              if (apiName === 'broken') {
                throw new QraftCliError('Broken schema');
              }
              return { filesWritten: 2, outputDir: './out', durationMs: 4 };
            },
          },
          presenter,
          { debug }
        );
      },
      {
        presenter: captured.presenter,
        debug: false,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    const output = captured.plainOutput();
    expect(output.split('Generated 1 of 2 APIs (1 failed,')).toHaveLength(2);
    expect(output.split('Broken schema')).toHaveLength(2);
  });

  it('sets exitCode before calling presenter.error so rendering errors cannot leave exitCode unset', async () => {
    const events: string[] = [];
    const captured = createCapturedPresenter(false);
    vi.spyOn(captured.presenter, 'error').mockImplementation(() => {
      events.push('error');
      throw new Error('EPIPE');
    });

    await expect(
      runQraftCli(
        async () => {
          throw new QraftCliError('Broken input', { exitCode: 2 });
        },
        {
          presenter: captured.presenter,
          onExitCode: (code) => {
            events.push(`exit:${code}`);
          },
        }
      )
    ).rejects.toThrow('EPIPE');

    expect(events).toEqual(['exit:2', 'error']);
    expect(captured.stopSpy).toHaveBeenCalledOnce();
  });

  it('falls back to error.code when an expected CLI error has an empty message', () => {
    expect(
      formatCliError(new QraftCliError('', { code: 'ERR_EMPTY_MSG' }))
    ).toBe('ERR_EMPTY_MSG');
  });

  it('always stops presenter in finally even on success', async () => {
    const captured = createCapturedPresenter(false);

    await runQraftCli(
      async ({ presenter }) => {
        await presenter.phase('Working...', async () => {});
      },
      {
        presenter: captured.presenter,
        onExitCode: () => {},
      }
    );

    expect(captured.stopSpy).toHaveBeenCalledOnce();
  });

  it('acts as single error output owner with configureQraftCommand (no double-printing)', async () => {
    const captured = createCapturedPresenter(false);
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        const command = configureQraftCommand(new Command());
        command.option('--file <name>', 'file', () => {
          throw new InvalidArgumentError('Must end with .ts');
        });
        await command.parseAsync(['--file', 'bad.js'], { from: 'user' });
      },
      {
        presenter: captured.presenter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(captured.errorSpy).toHaveBeenCalledOnce();
    expect(captured.plainOutput()).toContain('Must end with .ts');
  });

  it('formats unexpected errors without stack trace by default and appends --debug hint', async () => {
    const captured = createCapturedPresenter(false);
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        const cause = new Error('EACCES: permission denied');
        throw new Error('Unexpected disk failure', { cause });
      },
      {
        presenter: captured.presenter,
        env: {},
        argv: ['node', 'qraft', 'schema.json'],
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(captured.errorSpy).toHaveBeenCalledOnce();
    const output = captured.plainOutput();
    expect(output).toContain('Unexpected disk failure');
    expect(output).toContain('Caused by:');
    expect(output).toContain('EACCES: permission denied');
    expect(output).toContain(
      'Run with --debug or QRAFT_DEBUG=1 for the full stack trace.'
    );
    expect(output).not.toMatch(/\n\s+at /);
  });

  it('prints full stack trace for unexpected errors when --debug or QRAFT_DEBUG=1 is set', async () => {
    for (const runOptions of [
      { argv: ['node', 'qraft', '--debug', 'schema.json'], env: {} },
      { argv: ['node', 'qraft', 'schema.json'], env: { QRAFT_DEBUG: '1' } },
      { argv: ['node', 'qraft', 'schema.json'], env: { QRAFT_DEBUG: 'true' } },
    ]) {
      const captured = createCapturedPresenter(true);
      let exitCode: number | undefined;

      await runQraftCli(
        async ({ debug }) => {
          expect(debug).toBe(true);
          throw new Error('Unexpected disk failure');
        },
        {
          ...runOptions,
          presenter: captured.presenter,
          onExitCode: (code) => {
            exitCode = code;
          },
        }
      );

      expect(exitCode).toBe(1);
      expect(captured.errorSpy).toHaveBeenCalledOnce();
      const output = captured.plainOutput();
      expect(output.split('Unexpected disk failure')).toHaveLength(2);
      expect(output).toMatch(/\n\s+at /);
      expect(output).not.toContain('Run with --debug');
    }
  });

  it('detects --debug only before -- terminator and via QRAFT_DEBUG env var', () => {
    expect(isDebugEnabled(['node', 'qraft', '--debug'], {})).toBe(true);
    expect(isDebugEnabled(['node', 'qraft', '--', '--debug'], {})).toBe(false);
    expect(isDebugEnabled(['node', 'qraft'], { QRAFT_DEBUG: '1' })).toBe(true);
    expect(isDebugEnabled(['node', 'qraft'], { QRAFT_DEBUG: 'TRUE' })).toBe(
      true
    );
    expect(isDebugEnabled(['node', 'qraft'], { QRAFT_DEBUG: '0' })).toBe(false);
    expect(isDebugEnabled(undefined, {})).toBe(false);
  });

  it('formats non-Error, null-prototype, AggregateError, and cause chains cleanly', () => {
    expect(formatUnexpectedError('raw string error', { debug: true })).toBe(
      'raw string error'
    );
    expect(
      formatUnexpectedError({ reason: 'boom' }, { debug: true })
    ).toContain('"reason": "boom"');

    const nullProto = Object.assign(Object.create(null), { key: 'val' });
    expect(formatUnexpectedError(nullProto, { debug: true })).toContain(
      '"key": "val"'
    );

    const noStackError = new Error('no stack');
    noStackError.stack = undefined;
    expect(formatUnexpectedError(noStackError, { debug: true })).toBe(
      'no stack'
    );

    const rootCause = new Error('root cause');
    const wrapped = new Error('outer failure', { cause: rootCause });
    const formattedCauseDebug = formatUnexpectedError(wrapped, { debug: true });
    expect(formattedCauseDebug).toContain('outer failure');
    expect(formattedCauseDebug).toContain('Caused by:');
    expect(formattedCauseDebug).toContain('root cause');
    expect(formattedCauseDebug).toMatch(/\n\s+at /);

    const formattedCauseConcise = formatUnexpectedError(wrapped, {
      debug: false,
    });
    expect(formattedCauseConcise).toContain('outer failure');
    expect(formattedCauseConcise).toContain('Caused by:');
    expect(formattedCauseConcise).toContain('root cause');
    expect(formattedCauseConcise).toContain(
      'Run with --debug or QRAFT_DEBUG=1 for the full stack trace.'
    );
    expect(formattedCauseConcise).not.toMatch(/\n\s+at /);

    const sharedLeaf = new Error('shared leaf error');
    const aggregate = Object.assign(new Error('multiple failures'), {
      name: 'AggregateError',
      errors: [sharedLeaf, sharedLeaf],
    });
    const formattedAggregate = formatUnexpectedError(aggregate, {
      debug: false,
    });
    expect(formattedAggregate).toContain('  [0] shared leaf error');
    expect(formattedAggregate).toContain('  [1] shared leaf error');
    expect(formattedAggregate).not.toContain('[Circular');

    const cyclicA = new Error('cyclic A');
    const cyclicB = new Error('cyclic B', { cause: cyclicA });
    cyclicA.cause = cyclicB;
    expect(formatUnexpectedError(cyclicA, { debug: false })).toContain(
      '[Circular Error: cyclic A]'
    );

    expect(
      formatCliError(
        new QraftCliError('Schema error', {
          cause: new Error('ENOENT'),
        }),
        { debug: true }
      )
    ).toContain('Schema error\nCaused by:\n  Error: ENOENT');

    expect(formatCommanderOutputError('error: unknown option\n')).toBe(
      'unknown option'
    );
    expect(formatCommanderOutputError('Error: keep capitalized')).toBe(
      'Error: keep capitalized'
    );
  });
});
