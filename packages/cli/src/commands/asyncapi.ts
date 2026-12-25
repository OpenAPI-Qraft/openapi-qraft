import type { CliReporter } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { runAsyncAPI } from './runAsyncAPI.js';

export async function qraftAsyncapi(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: {
    reporter?: CliReporter;
    debug?: boolean;
  }
) {
  const { RedoclyConfigCommand, ASYNCAPI_QRAFT_REDOC_CONFIG_KEY } =
    await import('@qraft/plugin/lib/RedoclyConfigCommand');

  const redoclyConfigParseResult = await new RedoclyConfigCommand(
    undefined,
    cliOptions
  ).parseConfig(
    {
      [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY]: (argv, parseOptions, context) =>
        runAsyncAPI(argv, parseOptions, context),
    },
    processArgv,
    processArgvParseOptions
  );

  if (redoclyConfigParseResult?.length) return;

  await runAsyncAPI(processArgv, processArgvParseOptions, cliOptions);
}
