import type { Config } from '@redocly/openapi-core';
import { isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { QraftCliError } from './cliErrors.js';

export const OPENAPI_QRAFT_REDOC_CONFIG_KEY = 'x-openapi-qraft';
export const ASYNCAPI_QRAFT_REDOC_CONFIG_KEY = 'x-asyncapi-qraft';

export interface GetRedocAPIsToQraftOptions {
  onWarning?: (message: string) => void;
  onSkippedApi?: (apiName: string) => void;
}

/**
 * Extracts Qraft-configured APIs from a loaded Redocly configuration.
 *
 * @returns A map of API name to normalized Redocly API configuration.
 * @throws {QraftCliError} When the Redocly config is missing `apis`/`configFile`,
 * an explicit `apiName` lacks `configKey`, or a configured API is missing `output-dir`.
 */
export function getRedocAPIsToQraft(
  redoc: Config,
  cwd: URL,
  configKey: string = OPENAPI_QRAFT_REDOC_CONFIG_KEY,
  apiName?: string,
  options?: GetRedocAPIsToQraftOptions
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

  const onWarning = options?.onWarning ?? console.warn;

  const apisToQraftEntries = Object.entries(redoc.apis)
    .map(([itemApiName, api]) => {
      if (apiName && apiName !== itemApiName) return;

      const qraftConfig =
        configKey in api
          ? (api as Record<string, unknown>)[configKey]
          : undefined;

      if (!qraftConfig) {
        if (apiName) {
          throw new QraftCliError(
            `API "${itemApiName}" is missing an "${configKey}" key. See https://openapi-qraft.github.io/openapi-qraft/docs/codegen/CLI/redocly-config.`,
            { code: 'ERR_MISSING_API_CONFIG' }
          );
        }

        if (options?.onSkippedApi) {
          return void options.onSkippedApi(itemApiName);
        }

        return void onWarning(
          `API ${itemApiName} is missing an \`${configKey}\` key. Skipping...`
        );
      }

      if (typeof qraftConfig !== 'object') {
        throw new QraftCliError(
          `API "${itemApiName}" has an invalid "${configKey}" key. See https://openapi-qraft.github.io/openapi-qraft/docs/codegen/CLI/redocly-config.`,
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
