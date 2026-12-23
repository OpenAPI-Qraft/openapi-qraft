import type { Config } from '@redocly/openapi-core';
import { isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Ora } from 'ora';
import { QraftCliError } from './cliErrors.js';
import { reportCliWarning } from './cliReporter.js';

export const OPENAPI_QRAFT_REDOC_CONFIG_KEY = 'x-openapi-qraft';
export const ASYNCAPI_QRAFT_REDOC_CONFIG_KEY = 'x-asyncapi-qraft';

export function getRedocAPIsToQraft(
  redoc: Config,
  cwd: URL,
  _spinner: Ora,
  configKey: string = OPENAPI_QRAFT_REDOC_CONFIG_KEY,
  apiName?: string
) {
  const hasRedoclyApis = Object.keys(redoc?.apis ?? {}).length > 0;
  if (!hasRedoclyApis) {
    throw new QraftCliError(
      'No "apis" found in Redocly config. Please specify the APIs to be generated.',
      { code: 'ERR_MISSING_APIS' }
    );
  }
  if (!redoc.configFile) {
    throw new QraftCliError(
      'No "configFile" found in Redocly config. Please specify the path to the Redocly config file.',
      { code: 'ERR_MISSING_CONFIG_FILE' }
    );
  }

  const configRoot = isAbsolute(redoc.configFile)
    ? new URL(pathToFileURL(redoc.configFile))
    : new URL(redoc.configFile, cwd);

  const apisToQraftEntries = Object.entries(redoc.apis)
    .map(([itemApiName, api]) => {
      if (apiName && apiName !== itemApiName) return;

      const qraftConfig =
        configKey in api
          ? (api as Record<string, unknown>)[configKey]
          : undefined;

      if (!qraftConfig) {
        return void reportCliWarning(
          `API ${itemApiName} is missing an \`${configKey}\` key. Skipping...`
        );
      }

      if (typeof qraftConfig !== 'object') {
        throw new QraftCliError(
          `API ${itemApiName} is missing an \`${configKey}\` key. See https://openapi-qraft.github.io/openapi-qraft/docs/codegen/CLI/redocly-config.`,
          { code: 'ERR_MISSING_API_CONFIG' }
        );
      }

      const {
        o,
        ['output-dir']: outputPath = o,
        ...qraftConfigRest
      } = qraftConfig as {
        ['output-dir']?: string;
        o?: string;
      };

      if (!outputPath) {
        throw new QraftCliError(
          `API ${itemApiName} is missing an "output-dir" key. See https://openapi-qraft.github.io/openapi-qraft/docs/codegen/CLI/redocly-config.`,
          { code: 'ERR_MISSING_API_OUTPUT' }
        );
      }

      return [
        itemApiName,
        {
          ...api,
          root: new URL(api.root, configRoot),
          [configKey]: {
            ...qraftConfigRest,
            ['output-dir']: fileURLToPath(new URL(outputPath, configRoot)),
          },
        },
      ] as const;
    })
    .filter((api) => !!api);

  return Object.fromEntries(apisToQraftEntries);
}
