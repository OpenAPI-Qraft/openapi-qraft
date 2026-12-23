import type { Command } from 'commander';
import type { CliReporter } from './cliReporter.js';
import c from 'ansi-colors';
import { CommanderError } from 'commander';
import {
  createSpinnerReporter,
  defaultCliSpinner,
  getCliContext,
} from './cliReporter.js';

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
 * lowercase `error: ` prefix and trailing whitespace so Ora can format it cleanly.
 *
 * @returns The cleaned error message.
 */
export function formatCommanderOutputError(message: string): string {
  return message.replace(/^error:\s*/, '').trimEnd();
}

/**
 * Formats an unexpected error for terminal display without duplicating
 * `error.message` when `error.stack` already contains it, including
 * `AggregateError.errors` and `error.cause` chains.
 *
 * @returns A formatted string describing the unexpected error.
 */
export function formatUnexpectedError(
  error: unknown,
  seen: Set<unknown> = new Set()
): string {
  if (error instanceof Error) {
    if (seen.has(error)) {
      return `[Circular ${error.name}: ${error.message}]`;
    }
    seen.add(error);

    const base = error.stack
      ? error.stack.includes(error.message)
        ? error.stack
        : `${error.message}\n${error.stack}`
      : error.message;

    const parts: string[] = [base];

    if (hasErrorArray(error) && error.errors.length > 0) {
      const nested = error.errors
        .map(
          (nestedError, index) =>
            `  [${index}] ${indentLines(formatUnexpectedError(nestedError, seen), '  ')}`
        )
        .join('\n');
      parts.push(`Aggregate errors:\n${nested}`);
    }

    if ('cause' in error && error.cause !== undefined) {
      parts.push(
        `Caused by:\n${indentLines(formatUnexpectedError(error.cause, seen), '  ')}`
      );
    }

    return parts.join('\n');
  }

  if (typeof error === 'string') {
    return error;
  }

  return safeStringifyValue(error);
}

/**
 * Configures a Commander instance using the active CLI execution context (if any),
 * falling back to `fallbackReporter` or the default spinner reporter.
 *
 * @returns The `CliReporter` wired to `command`.
 */
export function configureCommandFromCliContext(
  command: Command,
  fallbackReporter?: CliReporter
): CliReporter {
  const cliContext = getCliContext();
  const reporter =
    cliContext?.reporter ??
    fallbackReporter ??
    createSpinnerReporter(defaultCliSpinner);

  configureCommandOutput(command, reporter, {
    suppressOutputError: cliContext?.suppressOutputError,
    exitOverride: cliContext?.exitOverride,
  });

  return reporter;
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

function hasErrorArray(error: Error): error is Error & { errors: unknown[] } {
  return (
    'errors' in error && Array.isArray((error as { errors?: unknown }).errors)
  );
}

function indentLines(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

function safeStringifyValue(value: unknown): string {
  try {
    const serialized = JSON.stringify(value, null, 2);
    if (serialized !== undefined) {
      return serialized;
    }
  } catch {
    // Fall through to safe string conversion for circular or non-serializable values.
  }

  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}
