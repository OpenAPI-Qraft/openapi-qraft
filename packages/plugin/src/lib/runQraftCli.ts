import type { CliReporter } from './cliReporter.js';
import process from 'node:process';
import c from 'ansi-colors';
import {
  formatCommanderOutputError,
  formatUnexpectedError,
  isCliErrorAlreadyRendered,
  isExpectedCliError,
} from './cliErrors.js';
import { createSpinnerReporter, runWithCliContext } from './cliReporter.js';
import { QraftCommand } from './QraftCommand.js';

export interface RunQraftCliOptions {
  reporter?: CliReporter;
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
    options?.reporter ?? createSpinnerReporter(QraftCommand.spinner);
  const setExitCode =
    options?.onExitCode ??
    ((exitCode: number) => {
      process.exitCode = exitCode;
    });

  try {
    await runWithCliContext({ reporter }, run);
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

      setExitCode(error.exitCode || 1);
      return;
    }

    reporter.fail(c.red(formatUnexpectedError(error)));
    setExitCode(1);
  }
}
