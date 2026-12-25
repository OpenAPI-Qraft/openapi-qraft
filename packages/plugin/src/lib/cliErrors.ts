import type { Command } from 'commander';
import process from 'node:process';
import { CommanderError } from 'commander';

export interface QraftCliErrorOptions {
  code?: string;
  exitCode?: number;
  cause?: unknown;
}

export interface FormatUnexpectedErrorOptions {
  debug?: boolean;
}

const DEBUG_HINT =
  'Run with --debug or QRAFT_DEBUG=1 for the full stack trace.';

/**
 * Expected CLI validation, configuration, or schema error that should be
 * reported cleanly without a stack trace by default.
 */
export class QraftCliError extends CommanderError {
  override cause?: unknown;

  constructor(message: string, options?: QraftCliErrorOptions) {
    super(options?.exitCode ?? 1, options?.code ?? 'ERR_QRAFT_CLI', message);
    this.name = 'QraftCliError';
    if (options && 'cause' in options && options.cause !== undefined) {
      this.cause = options.cause;
    }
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
 * Checks whether CLI debug mode is enabled via `--debug` (before `--` in `argv`)
 * or via `QRAFT_DEBUG=1` / `QRAFT_DEBUG=true` in the environment.
 *
 * @returns `true` when verbose debug output and full stack traces should be enabled.
 */
export function isDebugEnabled(
  argv?: readonly string[],
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const envDebug = env.QRAFT_DEBUG?.trim().toLowerCase();
  if (envDebug === '1' || envDebug === 'true') {
    return true;
  }

  if (!argv) {
    return false;
  }

  for (const arg of argv) {
    if (arg === '--') {
      break;
    }

    if (arg === '--debug') {
      return true;
    }
  }

  return false;
}

/**
 * Configures a Commander instance so `runQraftCli` is the single owner of
 * error rendering and exit codes.
 *
 * @returns The configured Commander instance.
 */
export function configureQraftCommand<T extends Command>(command: T): T {
  return command.exitOverride().configureOutput({
    outputError: () => {},
  });
}

/**
 * Normalizes Commander's formatted error string by stripping its leading
 * lowercase `error: ` prefix and trailing whitespace.
 *
 * @returns The cleaned error message.
 */
export function formatCommanderOutputError(message: string): string {
  return message.replace(/^error:\s*/, '').trimEnd();
}

/**
 * Formats an unexpected error for terminal display.
 *
 * Without `debug`, prints only the error message and any `Caused by:` chain,
 * followed by a hint to re-run with `--debug` or `QRAFT_DEBUG=1`.
 * With `debug: true`, prints the full stack trace (including cause chains and
 * `AggregateError.errors`) without duplicating `error.message`.
 *
 * @returns A formatted string describing the unexpected error.
 */
export function formatUnexpectedError(
  error: unknown,
  options?: FormatUnexpectedErrorOptions
): string {
  const debug = Boolean(options?.debug);
  const body = formatUnexpectedErrorNode(error, new Set(), debug);

  if (debug) {
    return body;
  }

  return `${body}\n${DEBUG_HINT}`;
}

function formatUnexpectedErrorNode(
  error: unknown,
  seen: Set<unknown>,
  debug: boolean
): string {
  if (error instanceof Error) {
    if (seen.has(error)) {
      return `[Circular ${error.name}: ${error.message}]`;
    }
    seen.add(error);

    const base = debug
      ? error.stack
        ? error.stack.includes(error.message)
          ? error.stack
          : `${error.message}\n${error.stack}`
        : error.message
      : error.message || error.name;

    const parts: string[] = [base];

    if (hasErrorArray(error) && error.errors.length > 0) {
      const nested = error.errors
        .map(
          (nestedError, index) =>
            `  [${index}] ${indentLines(formatUnexpectedErrorNode(nestedError, seen, debug), '  ')}`
        )
        .join('\n');
      parts.push(`Aggregate errors:\n${nested}`);
    }

    if ('cause' in error && error.cause !== undefined) {
      parts.push(
        `Caused by:\n${indentLines(formatUnexpectedErrorNode(error.cause, seen, debug), '  ')}`
      );
    }

    return parts.join('\n');
  }

  if (typeof error === 'string') {
    return error;
  }

  return safeStringifyValue(error);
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
