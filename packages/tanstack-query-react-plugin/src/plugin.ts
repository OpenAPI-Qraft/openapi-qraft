import type { CreateAPIClientFnArg } from './lib/createApiClientOptionsFn.js';
import type { OverrideImportType } from './ts-factory/OverrideImportType.js';
import { fileURLToPath } from 'node:url';
import {
  createPredefinedParametersGlobs,
  parseOperationPredefinedParametersOption,
} from '@openapi-qraft/plugin/lib/predefineSchemaParameters';
import { QraftCommand } from '@openapi-qraft/plugin/lib/QraftCommand';
import { QraftCommandPlugin } from '@openapi-qraft/plugin/lib/QraftCommandPlugin';
import { QraftCliError } from '@qraft/plugin';
import { InvalidArgumentError, Option } from 'commander';
import { generateCode } from './generateCode.js';
import { applyRootSecurityToServices } from './lib/applyRootSecurityToServices.js';
import {
  assertSingleColonSubOption,
  BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
  isValidJsIdentifier,
  normalizeAndValidateClientOptions,
  parseCreateApiClientOptionsFn,
  validateFilenameValues,
  validateOptionsFnSubOptionValues,
} from './lib/createApiClientOptionsFn.js';
import {
  parseFilterCallbacksOption,
  resolveFilteredCallbacks,
} from './lib/filterCallbacks.js';
import { parseOptionSubValues } from './lib/parseOptionSubValues.js';
import {
  formatResolvedTanStackQueryVersion,
  MIN_IMPERATIVE_QUERY_TANSTACK_VERSION,
  resolveTanStackQueryCapabilities,
  resolveTanStackQueryVersion,
} from './lib/resolveTanStackQueryVersion.js';
import { getOperationCallbackNames } from './ts-factory/getCallbackNames.js';

export const plugin: QraftCommandPlugin = {
  setupCommand(command: QraftCommand) {
    command
      .description(
        'Generate a TanStack Query React client from OpenAPI Document'
      )
      .requiredOption(
        '--openapi-types-import-path <path>',
        'Path to schema types file (.d.ts), e.g.: "../schema.d.ts"'
      )
      .addOption(
        new Option(
          '--explicit-import-extensions [extension]',
          'All import statements will contain an explicit file extension. Ideal for projects using ECMAScript modules.'
        )
          .preset('.js')
          .choices(['.js', '.ts'])
      )
      .option(
        '--export-openapi-types [bool]',
        "Add an export statement of the generated OpenAPI document types from the `./index.ts' file. Useful for sharing types within your project. Default: true when --plugin openapi-typescript is used.",
        parseBooleanOption
      )
      .option(
        '--queryable-write-operations [bool]',
        'Enable generation of query hooks (useQuery, useSuspenseQuery, etc.) for writable HTTP methods like POST, PUT, PATCH. By default, only mutation hooks are generated for writable operations.',
        parseBooleanOption
      )
      .option(
        '--root-security',
        'Use root-level OpenAPI security as the default for operations without their own security. Operation-level security overrides it according to OpenAPI semantics.'
      )
      .addOption(
        (() => {
          const option = new Option(
            '--create-api-client-fn <functionName> [options...]',
            'Configure API client creation function. Allows specifying the function name, included services, callbacks, context, and optionsFn. Can be specified multiple times to generate several different API client functions from a single OpenAPI document.'
          )
            .argParser(parseCreateApiClientFn)
            .default(createApiClientFnDefault);

          option.defaultValueDescription = 'null';

          return option;
        })()
      )
      .addOption(
        new Option(
          '--create-api-client-options-fn [functionName] [options...]',
          'Configure branded API client options creation function. Allows specifying the function name, output filename (filename:<name>), and branded properties (brand:<all | requestFn,baseUrl,queryClient>). Can be specified multiple times.'
        )
          .argParser(parseCreateApiClientOptionsFn)
          .preset(BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET)
      )
      .addOption(
        new Option(
          '--override-import-type <pathname overrides...>',
          'Override import paths for specific types in generated files. This allows using custom type implementations instead of the default ones. Expected format: filepath originalModule:importTypeName:customImportPath'
        ).argParser(parseOverrideImportType)
      )
      .addOption(
        new Option(
          '--operation-parameters-type-wrapper <parameters wrappers...>',
          'Configure ParametersWrapper types for specific operation patterns. Expected format: pattern type:TypeName import:ImportPath. Can be specified multiple times for different patterns.'
        ).argParser(parseOperationParametersType)
      )
      .option(
        '--tanstack-query-version <version>',
        'Target @tanstack/react-query version (e.g., "5.80.0", "5.108.1"). Auto-detected from installed dependencies or package.json if omitted.'
      )
      .option(
        '--tanstack-query-deprecations [bool]',
        'Emit @deprecated JSDoc tags for methods deprecated in the target @tanstack/react-query version. Defaults to true when deprecations apply to the target version, false otherwise.',
        parseBooleanOption
      )
      .addOption(
        new Option(
          '--service-object-exports [mode]',
          'Control deprecated aggregating service exports (`export const <name>Service` and `export type Services`). Use `deprecated` (default) to emit with @deprecated JSDoc, `true` to emit without @deprecated warnings, or `false` (recommended) to omit them.'
        )
          .choices(['deprecated', 'true', 'false'])
          .preset('true')
          .default('deprecated')
      )
      .addOption(
        new Option(
          '--filter-callbacks <patterns...>',
          'Filter callback types generated in service interfaces. Accepts "all" (default), "none", "used" (union of callbacks from --create-api-client-fn), callback names/glob patterns (e.g. "queryOptions,infiniteQueryOptions" or "*,!use*"), or per-operation rules (e.g. "/files/** => queryOptions" or "post /** => mutationOptions").'
        )
          .argParser(parseFilterCallbacksOption)
          .default('all')
      )
      .action(
        'tanstack-query-react',
        async ({
          reporter,
          output,
          args,
          services,
          schema,
          operationPredefinedParameters,
        }) => {
          const resolvedTanStackQueryVersion = resolveTanStackQueryVersion({
            explicitVersion: args.tanstackQueryVersion,
            outputDir: fileURLToPath(output.dir),
            cwd: process.cwd(),
          });
          const capabilities = resolveTanStackQueryCapabilities(
            resolvedTanStackQueryVersion.version
          );

          reporter.info(
            formatResolvedTanStackQueryVersion(resolvedTanStackQueryVersion)
          );

          if (
            args.tanstackQueryDeprecations === true &&
            capabilities.deprecatedMethods.size === 0
          ) {
            throw new QraftCliError(
              `--tanstack-query-deprecations cannot be enabled for @tanstack/react-query ${resolvedTanStackQueryVersion.raw ?? '< 5.108.1'} because there are no deprecated methods for this version.`,
              { code: 'ERR_UNSUPPORTED_TANSTACK_QUERY_DEPRECATIONS' }
            );
          }

          const emitDeprecations =
            args.tanstackQueryDeprecations ??
            capabilities.deprecatedMethods.size > 0;

          const {
            createApiClientFn: normalizedCreateApiClientFn,
            createApiClientOptionsFn: normalizedCreateApiClientOptionsFn,
          } = normalizeAndValidateClientOptions({
            createApiClientFn: args.createApiClientFn,
            createApiClientOptionsFn: args.createApiClientOptionsFn,
            hasOperationPredefinedParameters: Boolean(
              operationPredefinedParameters ||
              args.operationPredefinedParameters
            ),
            additionalGeneratedFiles:
              typeof args.openapiTypesFileName === 'string' &&
              args.openapiTypesFileName.length > 0
                ? [
                    {
                      filename: stripTypeScriptExtension(
                        args.openapiTypesFileName
                      ),
                      source: `--openapi-types-file-name '${args.openapiTypesFileName}'`,
                    },
                  ]
                : [],
          });

          const supportedCallbacks = new Set([
            'all',
            'none',
            ...getOperationCallbackNames({
              imperativeQuery: capabilities.imperativeQuery,
            }),
          ]);

          for (const [
            functionName,
            clientOptions,
          ] of normalizedCreateApiClientFn) {
            const unsupportedCallback = clientOptions.callbacks.find(
              (callbackName) => !supportedCallbacks.has(callbackName)
            );

            if (unsupportedCallback) {
              throw new QraftCliError(
                `Callback '${unsupportedCallback}' in --create-api-client-fn '${functionName}' requires @tanstack/react-query >= ${MIN_IMPERATIVE_QUERY_TANSTACK_VERSION} (target resolved as ${resolvedTanStackQueryVersion.raw ?? `< ${MIN_IMPERATIVE_QUERY_TANSTACK_VERSION}`}).`,
                { code: 'ERR_UNSUPPORTED_CALLBACK' }
              );
            }
          }

          const resolvedServices = args.rootSecurity
            ? applyRootSecurityToServices({ services, schema })
            : services;

          const {
            resolveIncludedCallbacks,
            warnings: filterCallbacksWarnings,
          } = resolveFilteredCallbacks({
            filterCallbacks: args.filterCallbacks,
            imperativeQuery: capabilities.imperativeQuery,
            queryableWriteOperations: Boolean(args.queryableWriteOperations),
            clientFns: normalizedCreateApiClientFn,
            operations: resolvedServices.flatMap(
              (service) => service.operations
            ),
          });
          for (const warning of filterCallbacksWarnings) {
            reporter.warn(warning);
          }

          let resolvedPredefinedParameters = operationPredefinedParameters;
          if (
            !resolvedPredefinedParameters &&
            args.operationPredefinedParameters
          ) {
            const { items, warnings } =
              parseOperationPredefinedParametersOption(
                args.operationPredefinedParameters
              );
            for (const warning of warnings) {
              reporter.warn(warning);
            }
            resolvedPredefinedParameters = createPredefinedParametersGlobs(
              schema,
              items
            );
          }

          return await generateCode({
            reporter,
            services: resolvedServices,
            serviceOptions: {
              openapiTypesImportPath: args.openapiTypesImportPath,
              queryableWriteOperations: args.queryableWriteOperations,
              imperativeQuery: capabilities.imperativeQuery,
              deprecatedMethods: emitDeprecations
                ? capabilities.deprecatedMethods
                : new Set(),
              operationParametersTypeWrapper: Array.isArray(
                args.operationParametersTypeWrapper
              )
                ? args.operationParametersTypeWrapper[0]
                : undefined,
              exportServiceObject: args.serviceObjectExports,
              resolveIncludedCallbacks,
            },
            overrideImportType: Array.isArray(args.overrideImportType)
              ? args.overrideImportType[0]
              : undefined,
            output: {
              ...output,
              fileHeader: args.fileHeader,
              explicitImportExtensions: args.explicitImportExtensions,
              servicesDirName: 'services',
              exportSchemaTypes: args.exportOpenapiTypes,
              operationPredefinedParameters: resolvedPredefinedParameters,
              createApiClientFn: normalizedCreateApiClientFn,
              createApiClientOptionsFn: normalizedCreateApiClientOptionsFn,
            },
          });
        }
      );
  },
};

function stripTypeScriptExtension(filename: string): string {
  return filename.replace(/(?:\.d)?\.ts$/i, '');
}

function parseBooleanOption(arg: string): boolean {
  const normalized = arg.toLowerCase();

  if (normalized === 'true') {
    return true;
  }

  if (normalized === 'false') {
    return false;
  }

  throw new InvalidArgumentError(
    `Expected "true" or "false", received "${arg}".`
  );
}

function parseCreateApiClientFn(
  value: string,
  previous: unknown
): CreateAPIClientFnArg[] {
  if (
    Array.isArray(previous) &&
    JSON.stringify(previous) === JSON.stringify(createApiClientFnDefault)
  ) {
    previous = [];
  }

  if (!value.includes(':') && !isValidJsIdentifier(value)) {
    throw new InvalidArgumentError(
      `Invalid function name '${value}' for --create-api-client-fn. Function name must be a valid JavaScript identifier.`
    );
  }

  assertSingleColonSubOption(value, '--create-api-client-fn');

  const nextValue = parseOptionSubValues(
    value,
    Array.isArray(previous) ? (previous as CreateAPIClientFnArg[]) : undefined
  );

  const lastOptionConfig = nextValue.at(-1)?.[1];

  if (!lastOptionConfig)
    throw new InvalidArgumentError(`Invalid sub-option value: ${value}`);

  if (
    'callbacks' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.callbacks)
  ) {
    const availableCallbackNames = [
      'all',
      'none',
      ...getOperationCallbackNames(),
    ];
    const unknownCallback = lastOptionConfig.callbacks.find(
      (callbackName) => !availableCallbackNames.includes(callbackName)
    );

    if (unknownCallback) {
      throw new InvalidArgumentError(
        `Unknown callback '${unknownCallback}'\n` +
          `Available callbacks: ${availableCallbackNames.join(', ')}`
      );
    }
  }

  if (
    'services' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.services)
  ) {
    if (lastOptionConfig.services.length > 1)
      throw new InvalidArgumentError(`Multiple services are not supported`);

    const availableServiceOptions = ['all', 'none'];
    const unknownServiceOption = lastOptionConfig.services.find(
      (serviceOption) => !availableServiceOptions.includes(serviceOption)
    );

    if (unknownServiceOption) {
      throw new InvalidArgumentError(
        `Unknown service option '${unknownServiceOption}'\n` +
          `Available service options: ${availableServiceOptions.join(', ')}`
      );
    }
  }

  if (
    'filename' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.filename)
  ) {
    validateFilenameValues(lastOptionConfig.filename, '--create-api-client-fn');
  }

  if (
    'context' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.context)
  ) {
    if (lastOptionConfig.context.length === 0) {
      throw new InvalidArgumentError(
        `Provide a non-empty context name for the --create-api-client-fn option`
      );
    }

    if (lastOptionConfig.context.length > 1) {
      throw new InvalidArgumentError(
        `Provide only one context name for the --create-api-client-fn option`
      );
    }

    const contextName = lastOptionConfig.context[0];
    if (!isValidJsIdentifier(contextName)) {
      throw new InvalidArgumentError(
        `Invalid context name '${contextName}'. Context name must be a valid JavaScript identifier.`
      );
    }
  }

  if (
    'optionsFn' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.optionsFn)
  ) {
    validateOptionsFnSubOptionValues(
      lastOptionConfig.optionsFn,
      nextValue.at(-1)?.[0]
    );
  }

  return nextValue;
}

type ParsedOverrideImportTypeOption = [
  overrides: OverrideImportType,
  filepath?: string,
];

function parseOverrideImportType(
  value: string,
  previousValue: unknown
): ParsedOverrideImportTypeOption {
  const previous = (
    Array.isArray(previousValue) ? previousValue : [{}]
  ) as ParsedOverrideImportTypeOption;

  if (!value.includes(':')) {
    previous.push(value);

    return previous;
  }

  const importOverrides = value.split(':');

  if (importOverrides.length === 3) {
    const originalModule = importOverrides[0];
    const typeName = importOverrides[1];
    const overrideModule = importOverrides[2];

    if (!originalModule || !typeName || !overrideModule) {
      throw new InvalidArgumentError(
        `Invalid import type override: ${value}. Expected format: originalModule:importTypeName:customImportPath`
      );
    }

    const filePath = previous[previous.length - 1];

    if (!filePath || typeof filePath !== 'string') {
      throw new InvalidArgumentError(
        `Invalid import type override: ${value}. Expected format: filepath originalModule:importTypeName:customImportPath`
      );
    }

    const [overrides] = previous;
    overrides[filePath] = overrides[filePath] ?? {};
    overrides[filePath][originalModule] =
      overrides[filePath][originalModule] ?? {};
    overrides[filePath][originalModule][typeName] = overrideModule;

    return previous;
  } else {
    throw new InvalidArgumentError(
      `Invalid import type override: ${value}. Expected format: filepath namespace:importTypeName:importPath`
    );
  }
}

type ParsedOperationParametersTypeOption = [
  result: Record<string, { type: string; import: string }>,
  currentPattern?: string,
];

function parseOperationParametersType(
  value: string,
  previousValue: unknown
): ParsedOperationParametersTypeOption {
  const previous = (
    Array.isArray(previousValue) ? previousValue : [{}, undefined]
  ) as ParsedOperationParametersTypeOption;

  const [result, currentPattern] = previous;

  // If value doesn't contain ':', it's a pattern (first argument for a new entry)
  if (!value.includes(':')) {
    // Initialize a new entry with empty type and import
    if (!result[value]) {
      result[value] = { type: '', import: '' };
    }
    // Set this as the current pattern
    return [result, value];
  }

  // If we don't have a current pattern, we can't process type/import
  if (!currentPattern) {
    throw new InvalidArgumentError(
      `Invalid operation-parameters-type-wrapper value: ${value}. Expected pattern first, then type:TypeName and import:ImportPath`
    );
  }

  // Parse type:TypeName or import:ImportPath
  if (value.startsWith('type:')) {
    const typeName = value.slice(5);
    if (!typeName) {
      throw new InvalidArgumentError(
        `Invalid operation-parameters-type-wrapper value: ${value}. Type name cannot be empty`
      );
    }
    result[currentPattern].type = typeName;
  } else if (value.startsWith('import:')) {
    const importPath = value.slice(7);
    if (!importPath) {
      throw new InvalidArgumentError(
        `Invalid operation-parameters-type-wrapper value: ${value}. Import path cannot be empty`
      );
    }
    result[currentPattern].import = importPath;
  } else {
    throw new InvalidArgumentError(
      `Invalid operation-parameters-type-wrapper value: ${value}. Expected format: type:TypeName or import:ImportPath`
    );
  }

  // If both type and import are set, clear current pattern
  if (result[currentPattern].type && result[currentPattern].import) {
    return [result, undefined];
  }

  return [result, currentPattern];
}

const createApiClientFnDefault = [
  [
    'createAPIClient',
    {
      services: ['all'],
      callbacks: ['all'],
      filename: ['create-api-client'],
    },
  ],
] as const;
