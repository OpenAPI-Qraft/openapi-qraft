import c from 'ansi-colors';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import { describe, expect, it, vi } from 'vitest';
import {
  configureQraftCommand,
  formatCommanderOutputError,
  formatUnexpectedError,
  isDebugEnabled,
  QraftCliError,
} from './cliErrors.js';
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

  it('sets exitCode 0 without failing for zero-exit or commander.help CommanderError', async () => {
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

    expect(helpExitCode).toBe(0);
    expect(helpReporter.fail).not.toHaveBeenCalled();
    expect(helpReporter.stop).toHaveBeenCalledOnce();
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

    const aggregate = Object.assign(new Error('multiple failures'), {
      name: 'AggregateError',
      errors: [new Error('first sub-error'), new Error('second sub-error')],
    });
    const formattedAggregate = formatUnexpectedError(aggregate, {
      debug: true,
    });
    expect(formattedAggregate).toContain('multiple failures');
    expect(formattedAggregate).toContain('first sub-error');
    expect(formattedAggregate).toContain('second sub-error');

    expect(formatCommanderOutputError('error: unknown option\n')).toBe(
      'unknown option'
    );
    expect(formatCommanderOutputError('Error: keep capitalized')).toBe(
      'Error: keep capitalized'
    );
  });
});
