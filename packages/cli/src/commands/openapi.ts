import type { ParseOptions } from 'commander';
import type { RunCommandCliOptions } from './runCommand.js';
import { OPENAPI_QRAFT_REDOC_CONFIG_KEY } from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { runCommand } from './runCommand.js';
import { runOpenAPI } from './runOpenAPI.js';

export async function qraftOpenapi(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: RunCommandCliOptions
) {
  await runCommand({
    configKey: OPENAPI_QRAFT_REDOC_CONFIG_KEY,
    run: runOpenAPI,
    processArgv,
    processArgvParseOptions,
    cliOptions,
  });
}
