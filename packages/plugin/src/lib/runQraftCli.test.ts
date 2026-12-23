import c from 'ansi-colors';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import { describe, expect, it, vi } from 'vitest';
import {
  configureCommandOutput,
  formatCommanderOutputError,
  formatUnexpectedError,
  QraftCliError,
} from './cliErrors.js';
import { runQraftCli } from './runQraftCli.js';

function createMockReporter() {
  return {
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

  it('sets exitCode 0 without failing for zero-exit CommanderError (e.g. help)', async () => {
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
  });

  it('does not double-print errors already rendered by Commander outputError', async () => {
    const reporter = createMockReporter();
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        const command = new Command();
        configureCommandOutput(command, reporter, { exitOverride: true });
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

  it('formats unexpected errors with stack trace without duplicating error.message', async () => {
    const reporter = createMockReporter();
    let exitCode: number | undefined;

    await runQraftCli(
      async () => {
        throw new Error('Unexpected disk failure');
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
    const output = c.unstyle(reporter.fail.mock.calls[0][0]);
    expect(output.split('Unexpected disk failure')).toHaveLength(2);
    expect(output).toMatch(/\n\s+at /);
  });

  it('formats non-Error, null-prototype, AggregateError, and cause chains cleanly', () => {
    expect(formatUnexpectedError('raw string error')).toBe('raw string error');
    expect(formatUnexpectedError({ reason: 'boom' })).toContain(
      '"reason": "boom"'
    );

    const nullProto = Object.assign(Object.create(null), { key: 'val' });
    expect(formatUnexpectedError(nullProto)).toContain('"key": "val"');

    const noStackError = new Error('no stack');
    noStackError.stack = undefined;
    expect(formatUnexpectedError(noStackError)).toBe('no stack');

    const rootCause = new Error('root cause');
    const wrapped = Object.assign(new Error('outer failure'), {
      cause: rootCause,
    });
    const formattedCause = formatUnexpectedError(wrapped);
    expect(formattedCause).toContain('outer failure');
    expect(formattedCause).toContain('Caused by:');
    expect(formattedCause).toContain('root cause');

    const aggregate = Object.assign(new Error('multiple failures'), {
      name: 'AggregateError',
      errors: [new Error('first sub-error'), new Error('second sub-error')],
    });
    const formattedAggregate = formatUnexpectedError(aggregate);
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
