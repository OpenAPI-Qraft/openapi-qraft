import type { Command } from 'commander';
import type { CliReporter } from './cliReporter.js';
import c from 'ansi-colors';
import { CommanderError } from 'commander';

const renderedErrors = new WeakSet<object>();

export interface QraftCliErrorOptions {
  code?: string;
  exitCode?: number;
}

/**
 * Expected CLI validation or usage error that should be reported cleanly
 * without a stack trace.
 */
export class QraftCliError extends CommanderError {
  constructor(message: string, options?: QraftCliErrorOptions) {
    super(options?.exitCode ?? 1, options?.code ?? 'ERR_QRAFT_CLI', message);
    this.name = 'QraftCliError';
  }
}

/**
 * Checks whether an error is an expected CLI or Commander validation error.
 *
 * @returns `true` when `error` is a `CommanderError` (including `InvalidArgumentError` and `QraftCliError`).
 */
export function isExpectedCliError(error: unknown): error is CommanderError {
  return error instanceof CommanderError;
}

/**
 * Marks an error as already rendered to the terminal so outer CLI error
 * boundaries do not print it a second time.
 *
 * @returns Nothing.
 */
export function markCliErrorAsRendered(error: unknown): void {
  if (error && typeof error === 'object') {
    renderedErrors.add(error);
  }
}

/**
 * Checks whether an error was already rendered by Commander's `outputError`.
 *
 * @returns `true` if `error` was previously marked as rendered.
 */
export function isCliErrorAlreadyRendered(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && renderedErrors.has(error)
  );
}

/**
 * Normalizes Commander's formatted error string by stripping its leading
 * `error: ` prefix and trailing whitespace so Ora can format it cleanly.
 *
 * @returns The cleaned error message.
 */
export function formatCommanderOutputError(message: string): string {
  return message.replace(/^error:\s*/i, '').trimEnd();
}

/**
 * Formats an unexpected error for terminal display without duplicating
 * `error.message` when `error.stack` already contains it.
 *
 * @returns A formatted string describing the unexpected error.
 */
export function formatUnexpectedError(error: unknown): string {
  if (error instanceof Error) {
    if (error.stack) {
      return error.stack.includes(error.message)
        ? error.stack
        : `${error.message}\n${error.stack}`;
    }

    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  try {
    return JSON.stringify(error, null, 2) ?? String(error);
  } catch {
    return String(error);
  }
}

/**
 * Configures a Commander instance to render CLI errors through the provided
 * `CliReporter` and optionally enables `exitOverride()` for child invocations
 * or in-process tests.
 *
 * @returns Nothing.
 */
export function configureCommandOutput(
  command: Command,
  reporter: CliReporter,
  options?: {
    suppressOutputError?: boolean;
    exitOverride?: boolean;
  }
): void {
  const suppressOutputError = Boolean(options?.suppressOutputError);

  command.configureOutput({
    outputError: suppressOutputError
      ? () => {}
      : (str) => {
          const formatted = formatCommanderOutputError(str);
          if (formatted) {
            reporter.fail(c.red(formatted));
          }
        },
  });

  if (options?.exitOverride) {
    command.exitOverride((error) => {
      if (!suppressOutputError && error.exitCode !== 0) {
        markCliErrorAsRendered(error);
      }

      throw error;
    });
  }
}
