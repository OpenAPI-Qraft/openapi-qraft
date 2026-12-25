import c from 'ansi-colors';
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
import {
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
  RedoclyConfigCommand,
} from './RedoclyConfigCommand.js';
import { runQraftCli } from './runQraftCli.js';

function createMockReporter() {
  return {
    start: vi.fn(),
    update: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    fail: vi.fn(),
    succeed: vi.fn(),
    stop: vi.fn(),
  };
}

describe('runQraftCli', () => {
  it('renders QraftCliError cleanly without a stack trace and sets exitCode 1', async () => {
    const reporter = createMockReporter();
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        throw new QraftCliError('Missing required plugin', {
          code: 'ERR_MISSING_PLUGIN',
        });
      },
      {
        reporter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(reporter.stop).toHaveBeenCalledOnce();
    expect(reporter.fail).toHaveBeenCalledOnce();
    const message = reporter.fail.mock.calls[0][0];
    expect(message).toContain('Missing required plugin');
    expect(message).not.toContain('QraftCliError');
    expect(message).not.toMatch(/\n\s+at /);
  });

  it('preserves cause on QraftCliError and includes cause stack only in debug mode', async () => {
    const rootCause = new Error('ENOENT: missing file');
    const cliError = new QraftCliError('Failed to load schema', {
      code: 'ERR_INVALID_SCHEMA',
      cause: rootCause,
    });
    expect(cliError.cause).toBe(rootCause);

    const normalReporter = createMockReporter();
    await runQraftCli(
      async () => {
        throw cliError;
      },
      {
        reporter: normalReporter,
        debug: false,
        onExitCode: () => {},
      }
    );
    const normalOutput = c.unstyle(normalReporter.fail.mock.calls[0][0]);
    expect(normalOutput).toBe('Failed to load schema');
    expect(normalOutput).not.toContain('Caused by:');

    const debugReporter = createMockReporter();
    await runQraftCli(
      async () => {
        throw cliError;
      },
      {
        reporter: debugReporter,
        debug: true,
        onExitCode: () => {},
      }
    );
    const debugOutput = c.unstyle(debugReporter.fail.mock.calls[0][0]);
    expect(debugOutput).toContain('Failed to load schema');
    expect(debugOutput).toContain('Caused by:');
    expect(debugOutput).toContain('ENOENT: missing file');
    expect(debugOutput).toMatch(/\n\s+at /);
  });

  it('preserves exitCode without calling fail for silent Commander errors (help/version)', async () => {
    const reporter = createMockReporter();
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        throw new CommanderError(0, 'commander.helpDisplayed', '(outputHelp)');
      },
      {
        reporter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(0);
    expect(reporter.fail).not.toHaveBeenCalled();
    expect(reporter.stop).toHaveBeenCalledOnce();

    const helpReporter = createMockReporter();
    let helpExitCode: number | undefined;
    await runQraftCli(
      async () => {
        throw new CommanderError(1, 'commander.help', '(outputHelp)');
      },
      {
        reporter: helpReporter,
        onExitCode: (code) => {
          helpExitCode = code;
        },
      }
    );

    expect(helpExitCode).toBe(1);
    expect(helpReporter.fail).not.toHaveBeenCalled();
    expect(helpReporter.stop).toHaveBeenCalledOnce();
  });

  it('classifies duck-typed expected CLI errors across duplicate package instances', async () => {
    const foreignCommanderError = Object.assign(
      new Error('error: unknown option --foo'),
      { code: 'commander.unknownOption', exitCode: 1 }
    );
    expect(isExpectedCliError(foreignCommanderError)).toBe(true);
    expect(isExpectedCliError(new Error('plain error'))).toBe(false);

    const reporter = createMockReporter();
    let exitCode: number | undefined;
    await runQraftCli(
      async () => {
        throw foreignCommanderError;
      },
      {
        reporter,
        env: {},
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(reporter.fail).toHaveBeenCalledOnce();
    const output = c.unstyle(reporter.fail.mock.calls[0][0]);
    expect(output).toBe('unknown option --foo');
    expect(output).not.toContain('Run with --debug');
  });

  it('does not duplicate stack traces or causes when single-API Redocly fails under --debug', async () => {
    const unexpectedReporter = createMockReporter();
    let unexpectedExitCode: number | undefined;
    await runQraftCli(
      async ({ reporter, debug }) => {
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
          { reporter, debug }
        );
      },
      {
        reporter: unexpectedReporter,
        debug: true,
        onExitCode: (code) => {
          unexpectedExitCode = code;
        },
      }
    );

    expect(unexpectedExitCode).toBe(1);
    expect(unexpectedReporter.fail).toHaveBeenCalledOnce();
    const unexpectedOutput = c.unstyle(
      unexpectedReporter.fail.mock.calls[0][0]
    );
    expect(unexpectedOutput).toContain(
      'Failed to generate API client for "billing":'
    );
    expect(unexpectedOutput.split('Unexpected parser crash')).toHaveLength(2);
    expect(unexpectedOutput).toMatch(/\n\s+at /);

    const expectedCauseReporter = createMockReporter();
    await runQraftCli(
      async ({ reporter, debug }) => {
        await RedoclyConfigCommand.forEachRedoclyAPIEntry(
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: {
              billing: ['billing', '--output-dir', './out'],
            },
          },
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async () => {
              throw new QraftCliError('Failed to read OpenAPI schema', {
                code: 'ERR_INVALID_OPENAPI_SCHEMA',
                cause: new Error('ENOENT: missing schema.yaml'),
              });
            },
          },
          { reporter, debug }
        );
      },
      {
        reporter: expectedCauseReporter,
        debug: true,
        onExitCode: () => {},
      }
    );

    expect(expectedCauseReporter.fail).toHaveBeenCalledOnce();
    const expectedOutput = c.unstyle(
      expectedCauseReporter.fail.mock.calls[0][0]
    );
    expect(expectedOutput.split('Failed to read OpenAPI schema')).toHaveLength(
      2
    );
    expect(expectedOutput.split('ENOENT: missing schema.yaml')).toHaveLength(2);
    expect(expectedOutput).toContain('Caused by:\n  Error: ENOENT:');
  });

  it('always stops reporter in finally even on success', async () => {
    const reporter = createMockReporter();

    await runQraftCli(
      async ({ reporter: activeReporter }) => {
        activeReporter.start('Working...');
      },
      {
        reporter,
        onExitCode: () => {},
      }
    );

    expect(reporter.stop).toHaveBeenCalledOnce();
  });

  it('acts as single error output owner with configureQraftCommand (no double-printing)', async () => {
    const reporter = createMockReporter();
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
        reporter,
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(reporter.fail).toHaveBeenCalledOnce();
    expect(reporter.fail.mock.calls[0][0]).toContain('Must end with .ts');
  });

  it('formats unexpected errors without stack trace by default and appends --debug hint', async () => {
    const reporter = createMockReporter();
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        const cause = new Error('EACCES: permission denied');
        throw new Error('Unexpected disk failure', { cause });
      },
      {
        reporter,
        env: {},
        argv: ['node', 'qraft', 'schema.json'],
        onExitCode: (code) => {
          exitCode = code;
        },
      }
    );

    expect(exitCode).toBe(1);
    expect(reporter.fail).toHaveBeenCalledOnce();
    const output = c.unstyle(reporter.fail.mock.calls[0][0]);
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
      const reporter = createMockReporter();
      let exitCode: number | undefined;

      await runQraftCli(
        async ({ debug }) => {
          expect(debug).toBe(true);
          throw new Error('Unexpected disk failure');
        },
        {
          ...runOptions,
          reporter,
          onExitCode: (code) => {
            exitCode = code;
          },
        }
      );

      expect(exitCode).toBe(1);
      expect(reporter.fail).toHaveBeenCalledOnce();
      const output = c.unstyle(reporter.fail.mock.calls[0][0]);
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
