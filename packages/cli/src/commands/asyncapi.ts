import type { RunQraftCliContext } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { ASYNCAPI_QRAFT_REDOC_CONFIG_KEY } from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { runAsyncAPI } from './runAsyncAPI.js';
import { runCommand } from './runCommand.js';

export async function qraftAsyncapi(
  processArgv: string[],
  processArgvParseOptions: ParseOptions | undefined,
  cliContext: RunQraftCliContext
) {
  await runCommand({
    configKey: ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
    run: runAsyncAPI,
    processArgv,
    processArgvParseOptions,
    cliContext,
  });
}
