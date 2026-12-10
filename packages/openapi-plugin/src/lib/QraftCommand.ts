import type { PredefinedParametersGlob } from './predefineSchemaParameters.js';
import process from 'node:process';
import { URL } from 'node:url';
import {
  handleSchemaInput,
  normalizeOutputDirPath,
  QraftCommandActionOptions,
  QraftCommand as QraftCommandBase,
  QraftCommandOptions,
  splitOptionFlags,
} from '@qraft/plugin';
import {
  getRedocAPIsToQraft,
  OPENAPI_QRAFT_REDOC_CONFIG_KEY,
} from '@qraft/plugin/lib/getRedocAPIsToQraft';
import { loadRedoclyConfig } from '@qraft/plugin/lib/loadRedoclyConfig';
import { createRedoclyOption } from '@qraft/plugin/lib/RedoclyConfigCommand';
import { Config, createConfig, getMergedConfig } from '@redocly/openapi-core';
import c from 'ansi-colors';
import { CommanderError, Option } from 'commander';
import { Ora } from 'ora';
import { packageVersion } from '../packageVersion.js';
import { filterDocumentPaths } from './filterDocumentPaths.js';
import { getServices } from './open-api/getServices.js';
import { OpenAPISchemaType } from './open-api/OpenAPISchemaType.js';
import { OpenAPIService } from './open-api/OpenAPIService.js';
import { readSchema } from './open-api/readSchema.js';
import {
  createPredefinedParametersGlobs,
  parseOperationPredefinedParametersOption,
  predefineSchemaParameters,
} from './predefineSchemaParameters.js';
import {
  parseOperationNameModifier,
  processOperationNameModifierOption,
} from './processOperationNameModifierOption.js';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';
import {
  hasArrowSeparator,
  splitOnArrowSeparator,
} from './splitOperationOptionEntry.js';
import {
  ServiceOperationNameValidationError,
  validateServiceOperationNames,
} from './validateServiceOperationNames.js';

export { splitOptionFlags };

export class QraftCommand extends QraftCommandBase<OpenAPIQraftCommandActionOptions> {
  constructor(name?: string, options?: QraftCommandOptions) {
    super(name, options);

    this.usage('[input] [options]')
      .argument(
        '[input]', // todo::why now required with <input>?
        'Input OpenAPI Document file path, URL (json, yml)',
        null
      )
      .option(
        '--filter-services <glob-patterns...>',
        'Filter services to be generated using glob patterns. Example: "/user/**,/post/**". For more details, see the NPM `micromatch` package documentation.'
      )
      .option(
        '--operation-predefined-parameters <patterns...>',
        'Predefined parameters for services. The specified service parameters will be optional. Example: "/**:header.x-monite-version,query.x-api-key" or "get /**:header.x-monite-entity-id"',
        parseOperationPredefinedParametersArg
      )
      .option(
        '--operation-name-modifier <patterns...>',
        'Modifies operation names using a pattern. Use the `==>` operator to separate the regular expression (left) and the substitution string (right). For example: "post /**:[A-Za-z]+Id ==> createOne"',
        parseOperationNameModifierArg
      )
      .addOption(
        new Option(
          '--postfix-services <string>',
          'Postfix to be added to the generated service name (eg: Service)'
        )
      )
      .option(
        '--service-name-base <endpoint[<index>] | tags>',
        'Use OpenAPI Operation `endpoint[<index>]` path part (e.g.: "/0/1/2") or `tags` as the base name of the service.',
        'endpoint[0]'
      )
      .addOption(createRedoclyOption());
  }

  async actionCallback(...actionArgs: any[]): Promise<void> {
    const args = actionArgs.find(
      (arg) => arg && typeof arg === 'object'
    ) as Record<string, any>;

    if (!args) throw new Error('Arguments object not found');

    if (args.version) {
      console.info(`v${packageVersion}`);
      process.exit(0);
    }

    return super.actionCallback(...actionArgs);
  }

  protected override async prepareActionOptions(
    inputs: string[],
    args: Record<string, any>
  ): Promise<OpenAPIQraftCommandActionOptions> {
    const spinner = QraftCommand.spinner;

    const redoc = args.redocly
      ? getMergedConfig(
          await loadRedoclyConfig(args.redocly, this.cwd),
          inputs[0]
        )
      : await createConfig(
          {
            rules: {
              'operation-operationId-unique': { severity: 'error' },
            },
          },
          { extends: ['minimal'] }
        );

    const input = args.redocly
      ? handleRedoclySchemaInput(redoc, inputs[0], this.cwd, spinner)
      : handleSchemaInput(inputs[0], this.cwd, spinner, 'OpenAPI Document');

    spinner.text = 'Reading OpenAPI Document...';

    let schema = filterDocumentPaths(
      await readSchema(input, redoc),
      splitCommaSeparatedGlobs(args.filterServices)
    );

    let operationPredefinedParameters: PredefinedParametersGlob[] | undefined;

    if (args.operationPredefinedParameters) {
      operationPredefinedParameters = createPredefinedParametersGlobs(
        schema,
        parseOperationPredefinedParametersOption(
          ...args.operationPredefinedParameters
        )
      );

      const predefinedParametersErrors = operationPredefinedParameters.flatMap(
        ({ errors }) => errors
      );

      if (predefinedParametersErrors.length) {
        predefinedParametersErrors.forEach((error) => spinner.warn(error));
        spinner.fail(
          'An error occurred while setting up operation predefined parameters.'
        );
        process.exit(1);
      }

      schema = predefineSchemaParameters(schema, operationPredefinedParameters);
    }

    spinner.text = 'Retrieving OpenAPI Services...';
    let services = getServices(schema as OpenAPISchemaType, {
      postfixServices: args.postfixServices,
      serviceNameBase: args.serviceNameBase,
    });

    if (args.operationNameModifier) {
      const {
        services: modifiedServicesOperationNames,
        errors: operationNameModifierErrors,
      } = processOperationNameModifierOption(
        parseOperationNameModifier(
          ...(Array.isArray(args.operationNameModifier)
            ? args.operationNameModifier
            : [args.operationNameModifier])
        ),
        services
      );

      if (operationNameModifierErrors.length) {
        operationNameModifierErrors.forEach((error) => {
          if (error.type === 'conflictingOperationNameModifier') {
            spinner.fail(
              [
                c.red.bold(
                  `Error occurred during operation name modifier setup: '${error.serviceName}.${error.originalOperationName}' to '${error.replacedOperationName}'`
                ),
                c.yellow(
                  error.modifiers
                    .map(
                      ({
                        pathGlobs,
                        operationNameModifierRegex,
                        operationNameModifierReplace,
                      }) =>
                        `Conflicting operation name modifier: '${pathGlobs}': '${operationNameModifierRegex}' => '${operationNameModifierReplace}'`
                    )
                    .join('\n')
                ),
              ].join('\n')
            );
          } else if (error.type === 'unusedOperationNameModifier') {
            spinner.fail(
              [
                c.yellow.bold(
                  `Unused operation name modifier: '${error.modifier.pathGlobs}': '${error.modifier.operationNameModifierRegex}' => '${error.modifier.operationNameModifierReplace}'`
                ),
              ].join('\n')
            );
          }
        });

        process.exit(1);
      }

      services = modifiedServicesOperationNames;
    }

    try {
      validateServiceOperationNames(services);
    } catch (error) {
      if (!(error instanceof ServiceOperationNameValidationError)) throw error;

      spinner.fail(c.red(error.message));
      process.exit(1);
    }

    const outputDir = normalizeOutputDirPath(args.outputDir);

    return {
      inputs,
      args,
      spinner,
      services,
      schema: schema as OpenAPISchemaType,
      operationPredefinedParameters,
      output: {
        dir: outputDir,
        clean: args.clean,
      },
    };
  }

  protected override logVersion() {
    QraftCommand.spinner.info(
      `✨ ${c.bold(`OpenAPI Qraft ${packageVersion}`)}`
    );
  }
}

export interface OpenAPIQraftCommandActionOptions extends QraftCommandActionOptions {
  services: OpenAPIService[];
  schema: OpenAPISchemaType;
  operationPredefinedParameters?: PredefinedParametersGlob[];
}

export type QraftCommandActionCallback = (
  options: OpenAPIQraftCommandActionOptions,
  resolve: (
    files: import('@qraft/plugin/lib/GeneratorFile').GeneratorFile[]
  ) => void
) => Promise<void>;

function parseOperationPredefinedParametersArg(
  value: string,
  previous: unknown
): string[] {
  if (Array.isArray(previous)) {
    const previousValue = previous.at(-1);

    if (
      typeof previousValue === 'string' &&
      isIncompletePredefinedParametersToken(previousValue) &&
      !value.includes('/') &&
      !hasArrowSeparator(value) &&
      !value.includes(':')
    ) {
      return previous
        .slice(0, -1)
        .concat(`${previousValue.trim()} => ${value.trim()}`);
    }

    return previous.concat(value);
  }

  return [value];
}

function isIncompletePredefinedParametersToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed.includes('/') || hasArrowSeparator(trimmed)) {
    return false;
  }

  const lastColonIndex = trimmed.lastIndexOf(':');
  if (lastColonIndex === -1) {
    return true;
  }

  const suffix = trimmed.slice(lastColonIndex + 1).trim();
  return !/^(?:header|query|cookie)\./.test(suffix);
}

function parseOperationNameModifierArg(
  value: string,
  previous: unknown
): string[] {
  if (Array.isArray(previous)) {
    const previousValue = previous.at(-1);

    if (
      typeof previousValue === 'string' &&
      previousValue.includes('/') &&
      !hasArrowSeparator(previousValue) &&
      !previousValue.includes('==>') &&
      isOperationNameModifierReplacementToken(value)
    ) {
      return previous
        .slice(0, -1)
        .concat(`${previousValue.trim()} => ${value.trim()}`);
    }

    return previous.concat(value);
  }

  return [value];
}

function isOperationNameModifierReplacementToken(value: string): boolean {
  const arrowParts = splitOnArrowSeparator(value);
  if (arrowParts) {
    return !hasArrowSeparator(arrowParts[1]) && !arrowParts[1].includes('==>');
  }

  return value.includes('==>') && !value.includes('/');
}

function handleRedoclySchemaInput(
  redoc: Config,
  inputAPIName: string,
  cwd: URL,
  spinner: Ora
) {
  if (!inputAPIName) {
    throw new CommanderError(
      1,
      'ERR_MISSING_API',
      'No API specified. Please specify the API to be generated.'
    );
  }

  const api = getRedocAPIsToQraft(
    redoc,
    cwd,
    spinner,
    OPENAPI_QRAFT_REDOC_CONFIG_KEY,
    inputAPIName
  )[inputAPIName];

  if (!api)
    throw new CommanderError(
      1,
      'ERR_MISSING_API',
      `API not found in Redocly API (${inputAPIName}) found in the Redocly configuration: ${inputAPIName}. Please specify the correct API.`
    );

  return new URL(api['root'], cwd);
}
