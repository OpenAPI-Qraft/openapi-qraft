import type { CliReporter } from './cliReporter.js';
import process from 'node:process';
import c from 'ansi-colors';
import {
  formatCommanderOutputError,
  formatUnexpectedError,
  isCliErrorAlreadyRendered,
  isExpectedCliError,
} from './cliErrors.js';
import {
  createSpinnerReporter,
  defaultCliSpinner,
  runWithCliContext,
} from './cliReporter.js';

export interface RunQraftCliOptions {
  reporter?: CliReporter;
  exitOverride?: boolean;
  onExitCode?: (exitCode: number) => void;
}

/**
 * Runs a Qraft CLI entrypoint within a shared CLI reporter context, rendering
 * expected CLI/validation errors cleanly without stack traces and unexpected
 * errors without duplicating `error.message`.
 *
 * @returns A promise that resolves once CLI execution and error reporting complete.
 */
export async function runQraftCli(
  run: () => Promise<void>,
  options?: RunQraftCliOptions
): Promise<void> {
  const reporter =
    options?.reporter ?? createSpinnerReporter(defaultCliSpinner);
  const exitOverride = options?.exitOverride ?? true;
  const setExitCode =
    options?.onExitCode ??
    ((exitCode: number) => {
      process.exitCode = exitCode;
    });

  try {
    await runWithCliContext({ reporter, exitOverride }, run);
  } catch (error) {
    reporter.stop();

    if (isExpectedCliError(error)) {
      if (error.exitCode === 0) {
        setExitCode(0);
        return;
      }

      if (!isCliErrorAlreadyRendered(error)) {
        const message = formatCommanderOutputError(error.message);
        if (message) {
          reporter.fail(c.red(message));
        }
      }

      setExitCode(error.exitCode > 0 ? error.exitCode : 1);
      return;
    }

    reporter.fail(c.red(formatUnexpectedError(error)));
    setExitCode(1);
  }
}
