#!/usr/bin/env node
import type {
  GenerationResult,
  RunQraftCliContext,
  RunQraftCliOptions,
  TaskReporter,
} from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { QraftCommand } from '@openapi-qraft/plugin';
import {
  addCommandUsageWithPlugins,
  createFileHeader,
  extractArgvPluginOptions,
  setupPlugins,
} from '@qraft/cli-utils';
import {
  createTerminalPresenter,
  isDebugEnabled,
  runQraftCli,
} from '@qraft/plugin';
import { executeRedoclyPlan } from '@qraft/plugin/lib/executeRedoclyPlan';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { resolveRedoclyPlan } from '@qraft/plugin/lib/resolveRedoclyPlan';
import { Option } from 'commander';
import { builtInPlugins } from './builtInPlugins.js';
import { handleDeprecatedOptions } from './handleDeprecatedOptions.js';

export function runCli(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: RunQraftCliOptions
) {
  return runQraftCli(
    (context) => main(processArgv, processArgvParseOptions, context),
    {
      ...cliOptions,
      argv: cliOptions?.argv ?? processArgv,
    }
  );
}

export async function main(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: Partial<RunQraftCliContext>
) {
  const debug = cliOptions?.debug ?? isDebugEnabled(processArgv);
  const ownsPresenter = cliOptions?.presenter === undefined;
  const presenter = cliOptions?.presenter ?? createTerminalPresenter({ debug });

  try {
    const { argv, warnings } = handleDeprecatedOptions(processArgv);
    for (const warning of warnings) {
      presenter.warn(warning);
    }

    const plan = await resolveRedoclyPlan(argv, processArgvParseOptions, {
      configKeys: [OPENAPI_QRAFT_REDOC_CONFIG_KEY],
      presenter,
    });

    if (plan) {
      await executeRedoclyPlan(
        plan,
        {
          [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (apiArgv, parseOptions, task) =>
            qraft(apiArgv, parseOptions, task),
        },
        presenter,
        { debug }
      );
      return;
    }

    await presenter.runSingle({}, (task) =>
      qraft(argv, processArgvParseOptions, task)
    );
  } finally {
    if (ownsPresenter) {
      presenter.stop();
    }
  }
}

async function qraft(
  processArgv: string[],
  processArgvParseOptions: ParseOptions | undefined,
  task: TaskReporter
): Promise<GenerationResult | undefined> {
  const command = new QraftCommand(undefined, {
    defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
  });

  const { argv, plugins } = extractArgvPluginOptions(processArgv);

  if (plugins) {
    await setupPlugins({
      command,
      plugins,
      builtInPlugins,
      addUsage: addCommandUsageWithPlugins,
    });
  } else {
    await setupPlugins({
      command,
      plugins: [
        'tanstack-query-react',
      ] satisfies (keyof typeof builtInPlugins)[],
      builtInPlugins,
      addUsage: addCommandUsageWithPlugins,
    });

    command.addOption(
      new Option(
        '--plugin <name_1> --plugin <name_2>',
        `Specifies which generator plugins should be used for code generation`
      )
        .choices(Object.keys(builtInPlugins))
        .argParser(() => {
          throw new Error(
            'The plugin option must be processed before command parsing and should not be directly passed to the commander'
          );
        })
    );
  }

  return command.execute(argv, processArgvParseOptions, task);
}
