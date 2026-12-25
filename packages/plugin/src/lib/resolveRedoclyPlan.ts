import type { ParseOptions } from 'commander';
import type { CliPresenter } from './cliPresenter.js';
import { relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { CONFIG_FILE_NAMES } from '@redocly/openapi-core';
import { Command, Option } from 'commander';
import { configureQraftCommand, QraftCliError } from './cliErrors.js';
import { createNoopPresenter } from './cliPresenter.js';
import {
  ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
  getRedocAPIsToQraft,
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
} from './getRedocAPIsToQraft.js';
import { loadRedoclyConfig } from './loadRedoclyConfig.js';
import { parseConfigToArgs } from './parseConfigToArgs.js';

export { ASYNCAPI_QRAFT_REDOC_CONFIG_KEY, OPENAPI_QRAFT_REDOC_CONFIG_KEY };

export interface RedoclyAPIEntry {
  apiName: string;
  configKey: string;
  argv: string[];
  outputDir: string | undefined;
}

export interface RedoclyExecutionPlan {
  configFile: string;
  relativeConfigPath: string;
  skippedApiNames: string[];
  configKeysLabel: string;
  entries: RedoclyAPIEntry[];
}

export interface ResolveRedoclyPlanOptions {
  configKeys: readonly string[];
  presenter?: CliPresenter;
  cwd?: URL;
}

/**
 * Creates the Commander `--redocly [config]` option definition with usage examples.
 *
 * @returns A configured Commander `Option`.
 */
export function createRedoclyOption(): Option {
  const examples = [
    'bin --redocly',
    'bin my-api --redocly',
    'bin my-api@v1 my-api@v2 --redocly',
    'bin --redocly ./my-redocly-config.yaml',
  ];

  return new Option(
    '--redocly [config]',
    [
      'Use the Redocly configuration to generate multiple API clients',
      `If the [config] parameter is not specified, the default Redocly configuration will be used: [${CONFIG_FILE_NAMES.join(' | ')}].`,
      'For more information about this option, use the command: --redocly-help',
      'Examples:',
      ...examples.map((example) => `$ ${example}`),
    ].join('\n')
  );
}

export const redoclyOption = createRedoclyOption();

/**
 * Parses `[apis...] --redocly [config]` (and `--redocly-help`) from `argv`.
 * Returns `undefined` when `--redocly` was not specified; otherwise loads and
 * validates the Redocly configuration and produces a normalized execution plan.
 *
 * @returns A `RedoclyExecutionPlan` when `--redocly` is active, or `undefined` otherwise.
 * @throws {QraftCliError} When the Redocly config is missing, invalid, or lacks requested APIs.
 */
export async function resolveRedoclyPlan(
  argv: readonly string[],
  parseOptions: ParseOptions | undefined,
  options: ResolveRedoclyPlanOptions
): Promise<RedoclyExecutionPlan | undefined> {
  const cwd = options.cwd ?? pathToFileURL(`${process.cwd()}/`);
  const presenter = options.presenter ?? createNoopPresenter();
  const configKeys = options.configKeys;

  let plan: RedoclyExecutionPlan | undefined;

  const command = configureQraftCommand(new Command())
    .usage('[apis...] --redocly <config>')
    .argument(
      '[apis...]',
      'Optional list of Redocly APIs for which to generate API clients. If not specified, clients for all APIs will be generated.'
    )
    .allowUnknownOption(true)
    .helpOption('--redocly-help', 'Display help for the `--redocly` option')
    .option('--debug', 'Show verbose output and full stack traces for errors')
    .addOption(createRedoclyOption())
    .action(
      async (apis: string[] = [], args: { redocly?: string | boolean }) => {
        const redocly = args.redocly;
        if (!redocly) return;

        plan = await presenter.phase(
          'Loading Redocly configuration...',
          async () => {
            const redoc =
              typeof redocly === 'string'
                ? await loadRedoclyConfig(redocly, cwd)
                : await loadRedoclyConfig(true, cwd);

            const redocConfigFile = redoc.configFile;
            if (!redocConfigFile) {
              throw new QraftCliError(
                'No "configFile" found in the Redocly configuration. Please specify the correct path to the Redocly configuration file.',
                { code: 'ERR_MISSING_CONFIG_FILE' }
              );
            }

            type RawApisMap = ReturnType<typeof getRedocAPIsToQraft>;
            const allRawApisByConfigKey: Record<string, RawApisMap> = {};

            for (const configKey of configKeys) {
              const apisForKey = getRedocAPIsToQraft(
                redoc,
                cwd,
                configKey,
                undefined,
                { onWarning: () => {} }
              );
              if (Object.keys(apisForKey).length > 0) {
                allRawApisByConfigKey[configKey] = apisForKey;
              }
            }

            const configKeysLabel = formatConfigKeysLabel(configKeys);
            const definedApiNames = new Set(Object.keys(redoc.apis ?? {}));
            const configuredApiNames = new Set(
              Object.values(allRawApisByConfigKey).flatMap((apisMap) =>
                Object.keys(apisMap)
              )
            );

            let skippedApiNames: string[] = [];

            if (apis.length > 0) {
              const notFoundAPIs = apis.filter(
                (inputAPIName) => !definedApiNames.has(inputAPIName)
              );

              if (notFoundAPIs.length > 0) {
                throw new QraftCliError(
                  `The specified API${notFoundAPIs.length > 1 ? 's' : ''} ${notFoundAPIs.join(', ')} ${notFoundAPIs.length > 1 ? 'were' : 'was'} not found in the Redocly configuration.`,
                  { code: 'ERR_API_NOT_FOUND' }
                );
              }

              const unconfiguredAPIs = apis.filter(
                (inputAPIName) => !configuredApiNames.has(inputAPIName)
              );

              if (unconfiguredAPIs.length > 0) {
                throw new QraftCliError(
                  `The specified API${unconfiguredAPIs.length > 1 ? 's' : ''} ${unconfiguredAPIs.join(', ')} ${unconfiguredAPIs.length > 1 ? 'are' : 'is'} missing ${configKeysLabel} configuration in the Redocly file.`,
                  { code: 'ERR_MISSING_API_CONFIG' }
                );
              }
            } else {
              skippedApiNames = [...definedApiNames].filter(
                (name) => !configuredApiNames.has(name)
              );
            }

            const cwdPath = fileURLToPath(cwd);
            const relativeConfigPath = relative(cwdPath, redocConfigFile);
            const entries: RedoclyAPIEntry[] = [];

            for (const [configKey, apisForKey] of Object.entries(
              allRawApisByConfigKey
            )) {
              const filteredEntries = Object.entries(apisForKey).filter(
                ([apiName]) => apis.length === 0 || apis.includes(apiName)
              );

              for (const [apiName, api] of filteredEntries) {
                const globalQraftConfig =
                  configKey in redoc.rawConfig
                    ? (redoc.rawConfig as Record<string, unknown>)[configKey]
                    : undefined;

                const apiQraftConfigWithOutput = (
                  api as unknown as Record<string, unknown>
                )[configKey] as { ['output-dir']: string };
                const { ['output-dir']: outputDir, ...apiQraftConfig } =
                  apiQraftConfigWithOutput;

                const relativeOutputDir = relative(cwdPath, outputDir);

                entries.push({
                  apiName,
                  configKey,
                  outputDir: relativeOutputDir,
                  argv: [
                    apiName,
                    ...parseConfigToArgs({
                      redocly: relativeConfigPath,
                      'output-dir': relativeOutputDir,
                      ...(globalQraftConfig &&
                      typeof globalQraftConfig === 'object'
                        ? globalQraftConfig
                        : undefined),
                      ...apiQraftConfig,
                    }),
                  ],
                });
              }
            }

            if (entries.length === 0) {
              throw new QraftCliError(
                `No APIs with ${configKeysLabel} configuration found in the Redocly configuration.`,
                { code: 'ERR_MISSING_APIS' }
              );
            }

            return {
              configFile: redocConfigFile,
              relativeConfigPath,
              skippedApiNames,
              configKeysLabel,
              entries,
            };
          }
        );
      }
    );

  await command.parseAsync(argv, parseOptions);

  return plan;
}

function formatConfigKeysLabel(configKeys: readonly string[]): string {
  if (configKeys.length <= 1) {
    return `"${configKeys[0] ?? OPENAPI_QRAFT_REDOC_CONFIG_KEY}"`;
  }

  return configKeys.map((key) => `"${key}"`).join(' or ');
}
