import type { ParseOptions } from 'commander';
import type { RunCommandCliOptions } from './runCommand.js';
import { ASYNCAPI_QRAFT_REDOC_CONFIG_KEY } from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { runAsyncAPI } from './runAsyncAPI.js';
import { runCommand } from './runCommand.js';

export async function qraftAsyncapi(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: RunCommandCliOptions
) {
  await runCommand({
    configKey: ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
    run: runAsyncAPI,
    processArgv,
    processArgvParseOptions,
    cliOptions,
  });
}
