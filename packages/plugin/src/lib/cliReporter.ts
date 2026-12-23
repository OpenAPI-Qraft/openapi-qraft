import type { Ora } from 'ora';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface CliReporter {
  info(message: string): void;
  warn(message: string): void;
  fail(message: string): void;
  succeed(message: string): void;
  stop(): void;
}

export interface CliExecutionContext {
  reporter: CliReporter;
  exitOverride?: boolean;
  suppressOutputError?: boolean;
}

const cliContextStorage = new AsyncLocalStorage<CliExecutionContext>();

/**
 * Runs a function within the given CLI execution context so nested option
 * parsers, helpers, and child commands share the active reporter and error
 * handling mode without threading extra parameters through pure signatures.
 *
 * @returns The return value of `fn`.
 */
export function runWithCliContext<T>(
  context: CliExecutionContext,
  fn: () => T
): T {
  return cliContextStorage.run(context, fn);
}

/**
 * Returns the active CLI execution context, if any.
 *
 * @returns The active `CliExecutionContext` or `undefined` outside CLI execution.
 */
export function getCliContext(): CliExecutionContext | undefined {
  return cliContextStorage.getStore();
}

/**
 * Returns the active CLI reporter, if any.
 *
 * @returns The active `CliReporter` or `undefined` outside CLI execution.
 */
export function getCliReporter(): CliReporter | undefined {
  return cliContextStorage.getStore()?.reporter;
}

/**
 * Emits a warning through the active CLI reporter when running inside a CLI
 * command, or falls back to `console.warn` when invoked programmatically.
 *
 * @returns Nothing.
 */
export function reportCliWarning(message: string): void {
  const reporter = getCliReporter();
  if (reporter) {
    return reporter.warn(message);
  }

  console.warn(message);
}

/**
 * Emits an error through the active CLI reporter when running inside a CLI
 * command, or falls back to `console.error` when invoked programmatically.
 *
 * @returns Nothing.
 */
export function reportCliError(message: string): void {
  const reporter = getCliReporter();
  if (reporter) {
    return reporter.fail(message);
  }

  console.error(message);
}

/**
 * Wraps an Ora spinner in a `CliReporter` that preserves active spinner state
 * across `info` and `warn` messages.
 *
 * @returns A `CliReporter` backed by the given Ora spinner.
 */
export function createSpinnerReporter(spinner: Ora): CliReporter {
  return {
    info(message) {
      const wasSpinning = spinner.isSpinning;
      const previousText = spinner.text;
      spinner.info(message);
      if (wasSpinning) {
        spinner.start(previousText);
      }
    },
    warn(message) {
      const wasSpinning = spinner.isSpinning;
      const previousText = spinner.text;
      spinner.warn(message);
      if (wasSpinning) {
        spinner.start(previousText);
      }
    },
    fail(message) {
      spinner.fail(message);
    },
    succeed(message) {
      spinner.succeed(message);
    },
    stop() {
      if (spinner.isSpinning) {
        spinner.stop();
      }
    },
  };
}
