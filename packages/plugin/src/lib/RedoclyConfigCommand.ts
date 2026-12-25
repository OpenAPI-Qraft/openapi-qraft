import type { CliReporter } from './cliReporter.js';
import type { QraftCommandExecutionResult } from './QraftCommand.js';
import { relative } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { CONFIG_FILE_NAMES } from '@redocly/openapi-core';
import c from 'ansi-colors';
import { Command, Option, ParseOptions } from 'commander';
import {
  configureQraftCommand,
  formatCommanderOutputError,
  formatUnexpectedError,
  isExpectedCliError,
  QraftCliError,
} from './cliErrors.js';
import {
  createBufferedReporter,
  createTerminalReporter,
  getCliSymbols,
} from './cliReporter.js';
import {
  ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
  getRedocAPIsToQraft,
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
} from './getRedocAPIsToQraft.js';
import { loadRedoclyConfig } from './loadRedoclyConfig.js';
import { maybeEscapeShellArg } from './maybeEscapeShellArg.js';
import { parseConfigToArgs } from './parseConfigToArgs.js';

export { ASYNCAPI_QRAFT_REDOC_CONFIG_KEY, OPENAPI_QRAFT_REDOC_CONFIG_KEY };

export const redoclyOption = createRedoclyOption();

export function createRedoclyOption() {
  const bin = c.gray.underline('bin');
  const __redocly = c.yellow('--redocly');

  const examples = [
    `${bin} ${__redocly}`,
    `${bin} ${c.green('my-api')} ${__redocly}`,
    `${bin} ${c.green('my-api@v1 my-api@v2')} ${__redocly}`,
    `${bin} ${__redocly} ${c.yellow.underline('./my-redocly-config.yaml')}`,
  ].map((example) => `${c.italic.yellow(example)}`);

  return new Option(
    '--redocly [config]',
    [
      c.bold(`Use the Redocly configuration to generate multiple API clients`),
      `If the [config] parameter is not specified, the default Redocly configuration will be used: [${CONFIG_FILE_NAMES.join(' | ')}].`,
      `For more information about this option, use the command: ${c.yellow.italic('--redocly-help')}`,
      `${c.underline('Examples:')}`,
      ...examples.map((example) => `${c.gray('$')} ${example}`),
    ].join('\n')
  );
}

export interface RedoclyCallbackContext {
  reporter: CliReporter;
  debug: boolean;
  isMultiApi: boolean;
}

export interface RedoclyConfigCommandOptions {
  reporter?: CliReporter;
  debug?: boolean;
}

export interface ForEachRedoclyAPIEntryOptions {
  reporter?: CliReporter;
  debug?: boolean;
}

export type ConfigKeyCallbacks<T> = {
  [configKey: string]: CallbackFn<T>;
};

export class RedoclyConfigCommand extends Command {
  protected readonly cwd: URL;
  protected configKeys: string[] = [];
  protected debug: boolean;
  protected skippedApiNames: string[] = [];
  protected wasRedoclyRequested = false;

  /**
   * Redocly API grouped by configKey
   * { [configKey]: { [apiName]: argv[] } }
   */
  protected parsedAPIsByConfigKey: RedoclyQraftAPIsByConfigKey = {};

  private _reporter: CliReporter | undefined;

  constructor(name?: string, options?: RedoclyConfigCommandOptions) {
    super(name);
    this.cwd = pathToFileURL(`${process.cwd()}/`);
    this._reporter = options?.reporter;
    this.debug = Boolean(options?.debug);
    configureQraftCommand(this);

    this.usage(c.green('[apis...] --redocly <config>'))
      .argument(
        '[apis...]',
        'Optional list of Redocly APIs for which to generate API clients. If not specified, clients for all APIs will be generated.'
      )
      .allowUnknownOption(true)
      .helpOption('--redocly-help', 'Display help for the `--redocly` option')
      .option('--debug', 'Show verbose output and full stack traces for errors')
      .addOption(redoclyOption)
      .action(async (apis: string[] = [], args) => {
        const redocly = args.redocly;

        if (!redocly) return;

        this.wasRedoclyRequested = true;
        this.debug = Boolean(this.debug || args.debug);
        this.skippedApiNames = [];

        const reporter = this.reporter;

        reporter.start('Loading Redocly configuration...');

        try {
          const redoc = await loadRedoclyConfig(redocly || true, this.cwd);

          const redocConfigFile = redoc.configFile;

          if (!redocConfigFile) {
            throw new QraftCliError(
              'No "configFile" found in the Redocly configuration. Please specify the correct path to the Redocly configuration file.',
              { code: 'ERR_MISSING_CONFIG_FILE' }
            );
          }

          type RawApisMap = ReturnType<typeof getRedocAPIsToQraft>;
          const allRawApisByConfigKey: Record<string, RawApisMap> = {};

          for (const configKey of this.configKeys) {
            const apisForKey = getRedocAPIsToQraft(
              redoc,
              this.cwd,
              configKey,
              undefined,
              {
                onSkippedApi: () => {},
              }
            );
            if (Object.keys(apisForKey).length > 0) {
              allRawApisByConfigKey[configKey] = apisForKey;
            }
          }

          const definedApiNames = new Set(Object.keys(redoc.apis ?? {}));
          const configuredApiNames = new Set(
            Object.values(allRawApisByConfigKey).flatMap((apisMap) =>
              Object.keys(apisMap)
            )
          );

          if (apis.length) {
            const notFoundAPIs = apis.filter(
              (inputAPIName) => !definedApiNames.has(inputAPIName)
            );

            if (notFoundAPIs.length) {
              throw new QraftCliError(
                `The specified API${
                  notFoundAPIs.length > 1 ? 's' : ''
                } ${c.red(notFoundAPIs.join(', '))} ${notFoundAPIs.length > 1 ? 'were' : 'was'} not found in the Redocly configuration.`,
                { code: 'ERR_API_NOT_FOUND' }
              );
            }

            const unconfiguredAPIs = apis.filter(
              (inputAPIName) => !configuredApiNames.has(inputAPIName)
            );

            if (unconfiguredAPIs.length) {
              const keysLabel = formatConfigKeysLabel(this.configKeys);
              throw new QraftCliError(
                `The specified API${
                  unconfiguredAPIs.length > 1 ? 's' : ''
                } ${c.red(unconfiguredAPIs.join(', '))} ${
                  unconfiguredAPIs.length > 1 ? 'are' : 'is'
                } missing ${keysLabel} configuration in the Redocly file.`,
                { code: 'ERR_MISSING_API_CONFIG' }
              );
            }
          } else {
            this.skippedApiNames = [...definedApiNames].filter(
              (name) => !configuredApiNames.has(name)
            );
          }

          for (const [configKey, apisForKey] of Object.entries(
            allRawApisByConfigKey
          )) {
            const filteredEntries = Object.entries(apisForKey).filter(
              ([apiName]) => !apis.length || apis.includes(apiName)
            );

            if (filteredEntries.length === 0) continue;

            this.parsedAPIsByConfigKey[configKey] = {};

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

              const cwd = fileURLToPath(this.cwd);

              this.parsedAPIsByConfigKey[configKey][apiName] = [
                apiName,
                ...parseConfigToArgs({
                  redocly: relative(cwd, redocConfigFile),
                  'output-dir': relative(cwd, outputDir),
                  ...(globalQraftConfig && typeof globalQraftConfig === 'object'
                    ? globalQraftConfig
                    : undefined),
                  ...apiQraftConfig,
                }),
              ];
            }
          }
        } finally {
          reporter.stop();
        }
      });
  }

  protected get reporter(): CliReporter {
    this._reporter ??= createTerminalReporter();
    return this._reporter;
  }

  async parseConfig<T>(
    callbacks: ConfigKeyCallbacks<T>,
    argv: readonly string[],
    options?: ParseOptions
  ): Promise<T[] | undefined> {
    this.configKeys = Object.keys(callbacks);

    await this.parseAsync(argv, options);

    if (this.skippedApiNames.length > 0) {
      const keysLabel = formatConfigKeysLabel(this.configKeys);
      const count = this.skippedApiNames.length;
      const apiWord = count === 1 ? 'API' : 'APIs';

      if (this.debug) {
        this.reporter.info(
          `Skipped ${count} ${apiWord} without ${keysLabel}: ${this.skippedApiNames.join(', ')}`
        );
      } else {
        this.reporter.info(
          `Skipped ${count} ${apiWord} without ${keysLabel} (use --debug to list)`
        );
      }
    }

    const hasAnyAPIs = Object.values(this.parsedAPIsByConfigKey).some(
      (apis) => Object.keys(apis).length > 0
    );

    if (!hasAnyAPIs) {
      if (this.wasRedoclyRequested) {
        const keysLabel = formatConfigKeysLabel(this.configKeys);
        throw new QraftCliError(
          `No APIs with ${keysLabel} configuration found in the Redocly configuration.`,
          { code: 'ERR_MISSING_APIS' }
        );
      }

      return;
    }

    return RedoclyConfigCommand.forEachRedoclyAPIEntry(
      this.parsedAPIsByConfigKey,
      callbacks,
      {
        reporter: this.reporter,
        debug: this.debug,
      }
    );
  }

  static async forEachRedoclyAPIEntry<T>(
    apisByConfigKey: RedoclyQraftAPIsByConfigKey,
    callbacks: ConfigKeyCallbacks<T>,
    options?: ForEachRedoclyAPIEntryOptions
  ): Promise<T[]> {
    const reporter = options?.reporter ?? createTerminalReporter();
    const debug = Boolean(options?.debug);

    const scheduledEntries: Array<{
      apiName: string;
      argv: string[];
      outputDir: string | undefined;
      callback: CallbackFn<T>;
    }> = [];

    for (const [configKey, apis] of Object.entries(apisByConfigKey)) {
      const callback = callbacks[configKey];
      if (!callback) continue;

      for (const [apiName, argv] of Object.entries(apis)) {
        scheduledEntries.push({
          apiName,
          argv,
          outputDir: extractOutputDirArg(argv),
          callback,
        });
      }
    }

    if (scheduledEntries.length === 0) {
      return [];
    }

    if (scheduledEntries.length === 1) {
      return await runSingleRedoclyAPI(scheduledEntries[0], {
        reporter,
        debug,
      });
    }

    return await runMultipleRedoclyAPIs(scheduledEntries, {
      reporter,
      debug,
    });
  }
}

async function runSingleRedoclyAPI<T>(
  entry: {
    apiName: string;
    argv: string[];
    callback: CallbackFn<T>;
  },
  { reporter, debug }: { reporter: CliReporter; debug: boolean }
): Promise<T[]> {
  if (debug) {
    reporter.info(formatDebugCommandDump(entry.apiName, entry.argv));
  }

  try {
    const result = await entry.callback(
      entry.argv,
      { from: 'user' },
      { reporter, debug, isMultiApi: false }
    );
    return [result];
  } catch (error) {
    reporter.stop();

    if (
      isExpectedCliError(error) &&
      (error.exitCode === 0 || error.code === 'commander.help')
    ) {
      return [];
    }

    const exitCode =
      isExpectedCliError(error) && error.exitCode > 0 ? error.exitCode : 1;

    throw new QraftCliError(
      formatRedoclyAPIError(entry.apiName, error, debug),
      {
        code: 'ERR_REDOCLY_GENERATION_FAILED',
        exitCode,
        cause: error,
      }
    );
  }
}

async function runMultipleRedoclyAPIs<T>(
  entries: Array<{
    apiName: string;
    argv: string[];
    outputDir: string | undefined;
    callback: CallbackFn<T>;
  }>,
  { reporter, debug }: { reporter: CliReporter; debug: boolean }
): Promise<T[]> {
  const totalCount = entries.length;
  const totalStart = performance.now();
  const symbols = getCliSymbols();
  let completedCount = 0;
  let totalFilesWritten = 0;
  let hasFileCounts = false;

  const orderedResults: Array<{ hasValue: boolean; value?: T }> = entries.map(
    () => ({ hasValue: false })
  );
  const allErrors: RedoclyAPIError[] = [];

  reporter.start(`Generating ${totalCount} APIs (0/${totalCount})...`);

  await Promise.allSettled(
    entries.map(async (entry, index) => {
      const childReporter = createBufferedReporter();
      const apiStart = performance.now();

      if (debug) {
        childReporter.info(formatDebugCommandDump(entry.apiName, entry.argv));
      }

      try {
        const value = await entry.callback(
          entry.argv,
          { from: 'user' },
          { reporter: childReporter, debug, isMultiApi: true }
        );
        const durationMs = Math.round(performance.now() - apiStart);
        completedCount += 1;
        orderedResults[index] = { hasValue: true, value };

        const executionResult = isExecutionResult(value) ? value : undefined;
        const outputDir = executionResult?.outputDir ?? entry.outputDir;

        if (executionResult) {
          totalFilesWritten += executionResult.filesWritten;
          hasFileCounts = true;
        }

        const meta = executionResult
          ? `(${executionResult.filesWritten} ${executionResult.filesWritten === 1 ? 'file' : 'files'}, ${durationMs}ms)`
          : `(${durationMs}ms)`;

        const lines = [
          `${c.bold(entry.apiName)}${outputDir ? ` → ${outputDir}` : ''} ${c.dim(meta)}`,
          ...childReporter.warnings.map(
            (warning) => `  ${c.yellow(symbols.warn)} ${warning}`
          ),
          ...(debug
            ? childReporter.infos.map(
                (info) => `  ${c.blue(symbols.info)} ${info}`
              )
            : []),
        ];

        reporter.succeed(lines.join('\n'));
      } catch (error) {
        const durationMs = Math.round(performance.now() - apiStart);
        completedCount += 1;

        if (
          isExpectedCliError(error) &&
          (error.exitCode === 0 || error.code === 'commander.help')
        ) {
          return;
        }

        allErrors.push({ apiName: entry.apiName, error });

        const details = formatRedoclyErrorDetails(error, debug);
        const lines = [
          `${c.bold(entry.apiName)}${entry.outputDir ? ` → ${entry.outputDir}` : ''} ${c.dim(`(${durationMs}ms)`)}`,
          ...childReporter.warnings.map(
            (warning) => `  ${c.yellow(symbols.warn)} ${warning}`
          ),
          ...(debug
            ? childReporter.infos.map(
                (info) => `  ${c.blue(symbols.info)} ${info}`
              )
            : []),
          ...indentLines(c.red(details), '  ').split('\n'),
        ];

        reporter.fail(lines.join('\n'));
      } finally {
        if (completedCount < totalCount) {
          reporter.start(
            `Generating ${totalCount} APIs (${completedCount}/${totalCount})...`
          );
        }
      }
    })
  );

  reporter.stop();

  const totalDurationMs = Math.round(performance.now() - totalStart);

  if (allErrors.length > 0) {
    const exitCode = Math.max(
      1,
      ...allErrors.map(({ error }) =>
        isExpectedCliError(error) && error.exitCode > 0 ? error.exitCode : 1
      )
    );
    const succeededCount = totalCount - allErrors.length;

    throw new QraftCliError(
      `Generated ${succeededCount} of ${totalCount} APIs (${allErrors.length} failed, ${totalDurationMs}ms)`,
      { code: 'ERR_REDOCLY_GENERATION_FAILED', exitCode }
    );
  }

  const summaryMeta = hasFileCounts
    ? `${totalFilesWritten} ${totalFilesWritten === 1 ? 'file' : 'files'}, ${totalDurationMs}ms`
    : `${totalDurationMs}ms`;

  reporter.succeed(
    c.green(`Generated ${totalCount} APIs`) + ` ${c.dim(`(${summaryMeta})`)}`
  );

  return orderedResults
    .filter((item): item is { hasValue: true; value: T } => item.hasValue)
    .map((item) => item.value);
}

function formatDebugCommandDump(apiName: string, argv: string[]): string {
  const [openAPIDocument = '', ...apiProcessArgv] = argv;
  return (
    `Generating API client for ${c.magenta(apiName)} with the following parameters:\n` +
    c.gray.italic('bin ') +
    `${c.green.italic(openAPIDocument)} ` +
    apiProcessArgv
      .map((arg) =>
        arg.startsWith('--')
          ? c.yellow.italic(arg)
          : c.yellow.italic.underline(maybeEscapeShellArg(arg))
      )
      .join(' ')
  );
}

function formatRedoclyErrorDetails(error: unknown, debug: boolean): string {
  return isExpectedCliError(error)
    ? formatCommanderOutputError(error.message)
    : formatUnexpectedError(error, { debug });
}

function formatRedoclyAPIError(
  apiName: string,
  error: unknown,
  debug: boolean
): string {
  const details = formatRedoclyErrorDetails(error, debug);
  return `Failed to generate API client for "${apiName}":\n${details}`;
}

function formatConfigKeysLabel(configKeys: readonly string[]): string {
  if (configKeys.length <= 1) {
    return `"${configKeys[0] ?? OPENAPI_QRAFT_REDOC_CONFIG_KEY}"`;
  }

  return configKeys.map((key) => `"${key}"`).join(' or ');
}

function extractOutputDirArg(argv: readonly string[]): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--output-dir' || arg === '-o') {
      return argv[i + 1];
    }
    if (arg.startsWith('--output-dir=')) {
      return arg.slice('--output-dir='.length);
    }
  }

  return undefined;
}

function isExecutionResult(
  value: unknown
): value is QraftCommandExecutionResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'filesWritten' in value &&
    typeof (value as { filesWritten?: unknown }).filesWritten === 'number' &&
    'outputDir' in value &&
    typeof (value as { outputDir?: unknown }).outputDir === 'string' &&
    'durationMs' in value &&
    typeof (value as { durationMs?: unknown }).durationMs === 'number'
  );
}

function indentLines(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

type RedoclyAPIError = {
  apiName: string;
  error: unknown;
};

type CallbackFn<T> = (
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  context?: RedoclyCallbackContext
) => T | Promise<T>;

type RedoclyQraftAPIsByConfigKey = {
  [configKey: string]: {
    [apiName: string]: string[];
  };
};
