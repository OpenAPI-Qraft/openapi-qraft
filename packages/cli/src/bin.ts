#!/usr/bin/env node
import type { CliPresenter, RunQraftCliOptions } from '@qraft/plugin';
import type { ParseOptions } from 'commander';
import {
  configureQraftCommand,
  createTerminalPresenter,
  isDebugEnabled,
  runQraftCli,
} from '@qraft/plugin';
import {
  ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
} from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { createRedoclyOption } from '@qraft/plugin/lib/resolveRedoclyPlan';
import c from 'ansi-colors';
import { Command } from 'commander';
import { packageVersion } from './packageVersion.js';

export interface MainCliOptions {
  presenter?: CliPresenter;
  debug?: boolean;
}

export function runCli(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: RunQraftCliOptions
) {
  return runQraftCli(
    (context) => main(processArgv, processArgvParseOptions, context),
    {
      argv: processArgv,
      ...cliOptions,
    }
  );
}

export async function main(
  processArgv: string[],
  processArgvParseOptions?: ParseOptions,
  cliOptions?: MainCliOptions
) {
  const debug = cliOptions?.debug ?? isDebugEnabled(processArgv);
  const presenter = cliOptions?.presenter ?? createTerminalPresenter({ debug });
  const program = new Command();
  configureQraftCommand(program);

  program
    .name('qraft')
    .description(
      'Generate type-safe code from OpenAPI and AsyncAPI specifications'
    )
    // todo::maybe add "<bin> help <command>" handling
    .helpCommand(false)
    .option('--debug', 'Show verbose output and full stack traces for errors')
    .version(packageVersion);

  program
    .command('openapi')
    .description('Generate code from OpenAPI specification')
    .allowUnknownOption()
    .allowExcessArguments()
    .action(async () => {
      const subcommandArgv = extractSubcommandArgv(
        processArgv,
        'openapi',
        processArgvParseOptions
      );
      const { qraftOpenapi } = await import('./commands/openapi.js');
      await qraftOpenapi(subcommandArgv, processArgvParseOptions, {
        presenter,
        debug,
      });
    })
    .helpOption(false); // The command handles the help independently

  program
    .command('asyncapi')
    .description('Generate code from AsyncAPI specification')
    .allowUnknownOption()
    .allowExcessArguments()
    .action(async () => {
      const subcommandArgv = extractSubcommandArgv(
        processArgv,
        'asyncapi',
        processArgvParseOptions
      );
      const { qraftAsyncapi } = await import('./commands/asyncapi.js');
      await qraftAsyncapi(subcommandArgv, processArgvParseOptions, {
        presenter,
        debug,
      });
    })
    .helpOption(false); // The command handles the help independently

  program
    .command('redocly')
    .description('Generate from Redocly config (both OpenAPI and AsyncAPI)')
    .argument(
      '[apis...]',
      'Selective API names from Redocly config to generate'
    )
    .option('--debug', 'Show verbose output and full stack traces for errors')
    .addOption(createRedoclyOption())
    .action(
      async (
        apis: string[],
        options: { redocly: string | boolean; debug?: boolean }
      ) => {
        const effectiveDebug = Boolean(
          debug || options.debug || program.opts().debug
        );
        const redoclyArgv = buildRedoclyArgv(apis, options.redocly);

        const { resolveRedoclyPlan } =
          await import('@qraft/plugin/lib/resolveRedoclyPlan');

        const plan = await resolveRedoclyPlan(
          redoclyArgv,
          { from: 'user' },
          {
            configKeys: [
              OPENAPI_QRAFT_REDOC_CONFIG_KEY,
              ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
            ],
            presenter,
          }
        );

        if (!plan) return;

        const { executeRedoclyPlan } =
          await import('@qraft/plugin/lib/executeRedoclyPlan');

        await executeRedoclyPlan(
          plan,
          {
            [OPENAPI_QRAFT_REDOC_CONFIG_KEY]: async (
              argv,
              parseOptions,
              task
            ) => {
              const { runOpenAPI } = await import('./commands/runOpenAPI.js');
              return runOpenAPI(argv, parseOptions, task);
            },
            [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY]: async (
              argv,
              parseOptions,
              task
            ) => {
              const { runAsyncAPI } = await import('./commands/runAsyncAPI.js');
              return runAsyncAPI(argv, parseOptions, task);
            },
          },
          presenter,
          { debug: effectiveDebug }
        );
      }
    );

  program.addHelpText(
    'after',
    `
${c.bold('Examples:')}
  ${c.dim('# Generate React Query hooks from OpenAPI')}
  $ qraft openapi --plugin tanstack-query-react ./openapi.yaml -o ./src/api

  ${c.dim('# Generate TypeScript types from OpenAPI')}
  $ qraft openapi --plugin openapi-typescript ./openapi.yaml -o ./src/types

  ${c.dim('# Generate TypeScript types from AsyncAPI')}
  $ qraft asyncapi --plugin asyncapi-typescript ./asyncapi.yaml -o ./src/types

  ${c.dim('# Generate from Redocly config (both OpenAPI and AsyncAPI)')}
  $ qraft redocly

  ${c.dim('# Generate specific APIs from Redocly config')}
  $ qraft redocly openapi-main asyncapi-main

  ${c.dim('# Generate from custom Redocly config path')}
  $ qraft redocly --redocly ./custom-redocly.yaml
`
  );

  await program.parseAsync(processArgv, processArgvParseOptions);
}

function buildRedoclyArgv(
  apis: string[],
  redoclyConfig: string | boolean
): string[] {
  const argv: string[] = [...apis];

  if (typeof redoclyConfig === 'string') {
    argv.push('--redocly', redoclyConfig);
  } else if (redoclyConfig) {
    argv.push('--redocly');
  }

  return argv;
}

function extractSubcommandArgv(
  processArgv: string[],
  subcommand: string,
  parseOptions?: ParseOptions
): string[] {
  const prefixLength = getArgvPrefixLength(parseOptions);
  const subcommandIndex = processArgv.indexOf(subcommand, prefixLength);
  if (subcommandIndex === -1) return processArgv;

  if (prefixLength === 0) {
    return processArgv.slice(subcommandIndex + 1);
  }

  return [
    ...processArgv.slice(0, prefixLength),
    ...processArgv.slice(subcommandIndex + 1),
  ];
}

function getArgvPrefixLength(parseOptions?: ParseOptions): number {
  if (parseOptions?.from === 'user') return 0;

  if (parseOptions?.from === 'electron') {
    return (process as NodeJS.Process & { defaultApp?: boolean }).defaultApp
      ? 2
      : 1;
  }

  return 2;
}
