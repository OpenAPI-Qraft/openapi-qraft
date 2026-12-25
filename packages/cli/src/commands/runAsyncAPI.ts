import type { CliReporter, QraftCommandExecutionResult } from '@qraft/plugin';
import {
  addCommandUsageWithPlugins,
  createFileHeader,
  extractArgvPluginOptions,
  hasHelpOption,
  setupPlugins,
} from '@qraft/cli-utils';
import { QraftCliError } from '@qraft/plugin';
import { Option, ParseOptions } from 'commander';
import { asyncApiBuiltInPlugins } from '../builtInPlugins.js';

export async function runAsyncAPI(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: {
    reporter?: CliReporter;
    debug?: boolean;
    isMultiApi?: boolean;
  }
): Promise<QraftCommandExecutionResult | undefined> {
  const { QraftCommand } = await import('@qraft/asyncapi-plugin');

  const command = new QraftCommand('qraft asyncapi', {
    defaultFileHeader: createFileHeader('@qraft/cli'),
    reporter: cliOptions?.reporter,
    debug: cliOptions?.debug,
    isMultiApi: cliOptions?.isMultiApi,
  });

  const { argv, plugins } = extractArgvPluginOptions(processArgv);

  if (plugins) {
    await setupPlugins({
      command,
      plugins,
      builtInPlugins: asyncApiBuiltInPlugins,
      addUsage: addCommandUsageWithPlugins,
    });
  } else {
    command.addOption(
      new Option(
        '--plugin <name_1> --plugin <name_2>',
        `Specifies which generator plugins should be used for code generation`
      )
        .choices(Object.keys(asyncApiBuiltInPlugins))
        .argParser(() => {
          throw new Error(
            'The plugin option must be processed before command parsing and should not be directly passed to the commander'
          );
        })
    );

    if (!hasHelpOption(argv)) {
      throw new QraftCliError(
        `Plugin must be explicitly specified for asyncapi command. Available plugins: ${Object.keys(asyncApiBuiltInPlugins).join(', ')}`,
        { code: 'ERR_MISSING_PLUGIN' }
      );
    }
  }

  await command.parseAsync(argv, processArgvParseOptions);

  return command.lastResult;
}
