#!/usr/bin/env node
import type {
  CliReporter,
  QraftCommandExecutionResult,
  RunQraftCliOptions,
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
  createTerminalReporter,
  isDebugEnabled,
  runQraftCli,
} from '@qraft/plugin';
import {
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
  RedoclyConfigCommand,
} from '@qraft/plugin/lib/RedoclyConfigCommand';
import { Option } from 'commander';
import { builtInPlugins } from './builtInPlugins.js';
import { handleDeprecatedOptions } from './handleDeprecatedOptions.js';

export interface MainCliOptions {
  reporter?: CliReporter;
  debug?: boolean;
}

export function runCli(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: RunQraftCliOptions
) {
  return runQraftCli(
    (context) => main(processArgv, processArgvParseOptions, context),
    {
      argv: processArgv,
      ...cliOptions,
    }
  );
}

export async function main(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: MainCliOptions
) {
  const reporter = cliOptions?.reporter ?? createTerminalReporter();
  const debug = cliOptions?.debug ?? isDebugEnabled(processArgv);
  const argv = handleDeprecatedOptions(processArgv, (message) =>
    reporter.warn(message)
  );

  const redoclyConfigParseResult = await new RedoclyConfigCommand(undefined, {
    reporter,
    debug,
  }).parseConfig(
    {
      [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (apiArgv, parseOptions, context) =>
        qraft(apiArgv, parseOptions, context),
    },
    argv,
    processArgvParseOptions
  );

  if (redoclyConfigParseResult?.length) return;

  await qraft(argv, processArgvParseOptions, { reporter, debug });
}

async function qraft(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: {
    reporter?: CliReporter;
    debug?: boolean;
    isMultiApi?: boolean;
  }
): Promise<QraftCommandExecutionResult | undefined> {
  const command = new QraftCommand(undefined, {
    defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
    reporter: cliOptions?.reporter,
    debug: cliOptions?.debug,
    isMultiApi: cliOptions?.isMultiApi,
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

  await command.parseAsync(argv, processArgvParseOptions);

  return command.lastResult;
}
