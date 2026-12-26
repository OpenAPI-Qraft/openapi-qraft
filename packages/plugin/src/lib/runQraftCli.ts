import type { CliPresenter } from './cliPresenter.js';
import process from 'node:process';
import {
  isDebugEnabled,
  isExpectedCliError,
  isSilentCommanderError,
} from './cliErrors.js';
import { createTerminalPresenter } from './cliPresenter.js';

export interface RunQraftCliContext {
  presenter: CliPresenter;
  debug: boolean;
}

export interface RunQraftCliOptions {
  presenter?: CliPresenter;
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  debug?: boolean;
  onExitCode?: (exitCode: number) => void;
}

/**
 * Runs a Qraft CLI entrypoint as the single owner of CLI error rendering and
 * exit codes, ensuring active presenters are always stopped on exit.
 *
 * @returns A promise that resolves once CLI execution and error reporting complete.
 */
export async function runQraftCli(
  run: (context: RunQraftCliContext) => Promise<void>,
  options?: RunQraftCliOptions
): Promise<void> {
  const debug =
    options?.debug ??
    isDebugEnabled(options?.argv, options?.env ?? process.env);
  const presenter = options?.presenter ?? createTerminalPresenter({ debug });
  const setExitCode =
    options?.onExitCode ??
    ((exitCode: number) => {
      process.exitCode = exitCode;
    });

  try {
    await run({ presenter, debug });
  } catch (error) {
    if (isExpectedCliError(error)) {
      if (isSilentCommanderError(error)) {
        setExitCode(error.exitCode);
        return;
      }

      setExitCode(error.exitCode > 0 ? error.exitCode : 1);
      presenter.error(error);
      return;
    }

    setExitCode(1);
    presenter.error(error);
  } finally {
    presenter.stop();
  }
}
