import type {
  CliPresenter,
  GenerationResult,
  TaskReporter,
} from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { createTerminalPresenter, isDebugEnabled } from '@qraft/plugin';

export interface RunCommandCliOptions {
  presenter?: CliPresenter;
  debug?: boolean;
}

export async function runCommand({
  configKey,
  run,
  processArgv,
  processArgvParseOptions,
  cliOptions,
}: {
  configKey: string;
  run: (
    argv: string[],
    parseOptions: ParseOptions | undefined,
    task: TaskReporter
  ) => Promise<GenerationResult | undefined>;
  processArgv: string[];
  processArgvParseOptions?: ParseOptions;
  cliOptions?: RunCommandCliOptions;
}): Promise<void> {
  const debug = cliOptions?.debug ?? isDebugEnabled(processArgv);
  const presenter = cliOptions?.presenter ?? createTerminalPresenter({ debug });

  const { resolveRedoclyPlan } =
    await import('@qraft/plugin/lib/resolveRedoclyPlan');

  const plan = await resolveRedoclyPlan(processArgv, processArgvParseOptions, {
    configKeys: [configKey],
    presenter,
  });

  if (plan) {
    const { executeRedoclyPlan } =
      await import('@qraft/plugin/lib/executeRedoclyPlan');
    await executeRedoclyPlan(
      plan,
      {
        [configKey]: (argv, parseOptions, task) =>
          run(argv, parseOptions, task),
      },
      presenter,
      { debug }
    );
    return;
  }

  await presenter.runSingle({}, (task) =>
    run(processArgv, processArgvParseOptions, task)
  );
}
