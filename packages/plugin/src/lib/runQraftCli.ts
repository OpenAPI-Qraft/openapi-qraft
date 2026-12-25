import type { CliReporter } from './cliReporter.js';
import process from 'node:process';
import c from 'ansi-colors';
import {
  formatCommanderOutputError,
  formatUnexpectedError,
  isDebugEnabled,
  isExpectedCliError,
} from './cliErrors.js';
import { createTerminalReporter } from './cliReporter.js';

export interface RunQraftCliContext {
  reporter: CliReporter;
  debug: boolean;
}

export interface RunQraftCliOptions {
  reporter?: CliReporter;
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  debug?: boolean;
  onExitCode?: (exitCode: number) => void;
}

/**
 * Runs a Qraft CLI entrypoint as the single owner of CLI error rendering and
 * exit codes, ensuring active reporters are always stopped on exit.
 *
 * @returns A promise that resolves once CLI execution and error reporting complete.
 */
export async function runQraftCli(
  run: (context: RunQraftCliContext) => Promise<void>,
  options?: RunQraftCliOptions
): Promise<void> {
  const reporter = options?.reporter ?? createTerminalReporter();
  const debug =
    options?.debug ??
    isDebugEnabled(options?.argv, options?.env ?? process.env);
  const setExitCode =
    options?.onExitCode ??
    ((exitCode: number) => {
      process.exitCode = exitCode;
    });

  try {
    await run({ reporter, debug });
  } catch (error) {
    if (isExpectedCliError(error)) {
      if (error.exitCode === 0 || error.code === 'commander.help') {
        setExitCode(0);
        return;
      }

      const message = formatCommanderOutputError(error.message);
      if (message) {
        const rendered =
          debug && 'cause' in error && error.cause !== undefined
            ? `${message}\nCaused by:\n${formatUnexpectedError(error.cause, { debug: true })}`
            : message;
        reporter.fail(c.red(rendered));
      }

      setExitCode(error.exitCode > 0 ? error.exitCode : 1);
      return;
    }

    reporter.fail(c.red(formatUnexpectedError(error, { debug })));
    setExitCode(1);
  } finally {
    reporter.stop();
  }
}
