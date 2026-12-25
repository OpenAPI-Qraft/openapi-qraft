import type { CliPresenter } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { createTerminalPresenter, isDebugEnabled } from '@qraft/plugin';
import { runAsyncAPI } from './runAsyncAPI.js';

export async function qraftAsyncapi(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: {
    presenter?: CliPresenter;
    debug?: boolean;
  }
) {
  const debug = cliOptions?.debug ?? isDebugEnabled(processArgv);
  const presenter = cliOptions?.presenter ?? createTerminalPresenter({ debug });

  const { ASYNCAPI_QRAFT_REDOC_CONFIG_KEY, resolveRedoclyPlan } =
    await import('@qraft/plugin/lib/resolveRedoclyPlan');

  const plan = await resolveRedoclyPlan(processArgv, processArgvParseOptions, {
    configKeys: [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY],
    presenter,
  });

  if (plan) {
    const { executeRedoclyPlan } =
      await import('@qraft/plugin/lib/executeRedoclyPlan');
    await executeRedoclyPlan(
      plan,
      {
        [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY]: (argv, parseOptions, task) =>
          runAsyncAPI(argv, parseOptions, task),
      },
      presenter,
      { debug }
    );
    return;
  }

  await presenter.runSingle({}, (task) =>
    runAsyncAPI(processArgv, processArgvParseOptions, task)
  );
}
