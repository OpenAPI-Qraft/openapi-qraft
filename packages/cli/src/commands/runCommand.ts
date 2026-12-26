import type {
  GenerationResult,
  RunQraftCliContext,
  TaskReporter,
} from '@qraft/plugin';
import type { ParseOptions } from 'commander';

export async function runCommand({
  configKey,
  run,
  processArgv,
  processArgvParseOptions,
  cliContext,
}: {
  configKey: string;
  run: (
    argv: string[],
    parseOptions: ParseOptions | undefined,
    task: TaskReporter
  ) => Promise<GenerationResult | undefined>;
  processArgv: string[];
  processArgvParseOptions: ParseOptions | undefined;
  cliContext: RunQraftCliContext;
}): Promise<void> {
  const { presenter, debug } = cliContext;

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
