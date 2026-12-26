import type { RunQraftCliContext } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { runCommand } from './runCommand.js';
import { runOpenAPI } from './runOpenAPI.js';

export async function qraftOpenapi(
  processArgv: string[],
  processArgvParseOptions: ParseOptions | undefined,
  cliContext: RunQraftCliContext
) {
  await runCommand({
    configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
    run: runOpenAPI,
    processArgv,
    processArgvParseOptions,
    cliContext,
  });
}
