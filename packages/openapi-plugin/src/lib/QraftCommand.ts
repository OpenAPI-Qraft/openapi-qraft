import type { PredefinedParametersGlob } from './predefineSchemaParameters.js';
import { URL } from 'node:url';
import {
  handleSchemaInput,
  normalizeOutputDirPath,
  QraftCliError,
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
import { Option } from 'commander';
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
        'Predefined parameters for services. The specified service parameters will be optional. Example: "/** => header.x-monite-version,query.x-api-key" or "get /** => header.x-monite-entity-id"'
      )
      .option(
        '--operation-name-modifier <patterns...>',
        'Modifies operation names using a pattern (`<operationPattern> => <regex> => <replacement>`). Example: "post /** => [A-Za-z]+Id => createOne"'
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
      return;
    }

    return super.actionCallback(...actionArgs);
  }

  protected override async prepareActionOptions(
    inputs: string[],
    args: Record<string, any>
  ): Promise<OpenAPIQraftCommandActionOptions> {
    const spinner = this.spinner;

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
        throw new QraftCliError(
          [
            'An error occurred while setting up operation predefined parameters:',
            ...predefinedParametersErrors,
          ].join('\n'),
          { code: 'ERR_INVALID_PREDEFINED_PARAMETERS' }
        );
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
        const errorMessages = operationNameModifierErrors.map((error) => {
          if (error.type === 'conflictingOperationNameModifier') {
            return [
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
            ].join('\n');
          }

          return c.yellow.bold(
            `Unused operation name modifier: '${error.modifier.pathGlobs}': '${error.modifier.operationNameModifierRegex}' => '${error.modifier.operationNameModifierReplace}'`
          );
        });

        throw new QraftCliError(errorMessages.join('\n'), {
          code: 'ERR_INVALID_OPERATION_NAME_MODIFIER',
        });
      }

      services = modifiedServicesOperationNames;
    }

    try {
      validateServiceOperationNames(services);
    } catch (error) {
      if (!(error instanceof ServiceOperationNameValidationError)) throw error;

      throw new QraftCliError(error.message, {
        code: 'ERR_INVALID_OPERATION_NAME',
      });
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
    this.spinner.info(`✨ ${c.bold(`OpenAPI Qraft ${packageVersion}`)}`);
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

function handleRedoclySchemaInput(
  redoc: Config,
  inputAPIName: string,
  cwd: URL,
  spinner: Ora
) {
  if (!inputAPIName) {
    throw new QraftCliError(
      'No API specified. Please specify the API to be generated.',
      { code: 'ERR_MISSING_API' }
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
    throw new QraftCliError(
      `API not found in Redocly API (${inputAPIName}) found in the Redocly configuration: ${inputAPIName}. Please specify the correct API.`,
      { code: 'ERR_MISSING_API' }
    );

  return new URL(api['root'], cwd);
}
