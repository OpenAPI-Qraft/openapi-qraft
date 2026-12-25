import type { CliReporter } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { runOpenAPI } from './runOpenAPI.js';

export async function qraftOpenapi(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: {
    reporter?: CliReporter;
    debug?: boolean;
  }
) {
  const { RedoclyConfigCommand, OPENAPI_QRAFT_REDOC_CONFIG_KEY } =
    await import('@qraft/plugin/lib/RedoclyConfigCommand');

  const redoclyConfigParseResult = await new RedoclyConfigCommand(
    undefined,
    cliOptions
  ).parseConfig(
    {
      [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: (argv, parseOptions, context) =>
        runOpenAPI(argv, parseOptions, context),
    },
    processArgv,
    processArgvParseOptions
  );

  if (redoclyConfigParseResult?.length) return;

  await runOpenAPI(processArgv, processArgvParseOptions, cliOptions);
}
