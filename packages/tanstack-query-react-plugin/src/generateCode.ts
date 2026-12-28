import type { PluginReporter } from '@qraft/plugin';
import type { CreateAPIClientOptionsFnEntry } from './lib/createApiClientOptionsFn.js';
import type { BrandedClientOptionsReference } from './ts-factory/getCreateAPIClientOptionsFactory.js';
import type { OverrideImportType } from './ts-factory/OverrideImportType.js';
import { URL } from 'node:url';
import { OpenAPIService } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { PredefinedParametersGlob } from '@openapi-qraft/plugin/lib/predefineSchemaParameters';
import { isExpectedCliError, QraftCliError } from '@qraft/plugin';
import { formatFileHeader } from '@qraft/plugin/lib/formatFileHeader';
import { GeneratorFile } from '@qraft/plugin/lib/GeneratorFile';
import { OutputOptions as OutputOptionsBase } from '@qraft/plugin/lib/OutputOptions';
import { PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME } from './lib/createApiClientOptionsFn.js';
import { collectGeneratedCallbackNames } from './lib/operationCallbacks.js';
import { astSectionsToString, astToString } from './ts-factory/astToString.js';
import { getContextFactory } from './ts-factory/getContextFactory.js';
import { getCreateAPIClientFactory } from './ts-factory/getCreateAPIClientFactory.js';
import { getCreateAPIClientOptionsFactory } from './ts-factory/getCreateAPIClientOptionsFactory.js';
import { getCreatePredefinedParametersRequestFnFactory } from './ts-factory/getCreatePredefinedParametersRequestFnFactory.js';
import {
  CreateAPIClientFnOptions,
  getIndexFactory,
} from './ts-factory/getIndexFactory.js';
import {
  getServiceFactory,
  ServiceFactoryOptions,
} from './ts-factory/getServiceFactory.js';
import { getServiceIndexFactory } from './ts-factory/getServiceIndexFactory.js';

interface OutputOptions extends OutputOptionsBase {
  fileHeader: string | undefined;
  servicesDirName: string;
  explicitImportExtensions: '.js' | '.ts' | undefined;
  exportSchemaTypes: boolean | undefined;
  operationPredefinedParameters: Array<PredefinedParametersGlob> | undefined;
  createApiClientFn: Array<
    [functionName: string, value: CreateAPIClientFnOptions]
  >;
  createApiClientOptionsFn?: CreateAPIClientOptionsFnEntry[];
}

export const generateCode = async ({
  reporter,
  services,
  serviceOptions,
  output,
  overrideImportType,
}: {
  reporter: PluginReporter;
  services: OpenAPIService[];
  serviceOptions: ServiceFactoryOptions;
  output: OutputOptions;
  overrideImportType: OverrideImportType | undefined;
}) => {
  const optionsFnLookup = createOptionsFnLookup(
    output.createApiClientOptionsFn
  );

  return [
    ...(await generateServices(
      reporter,
      services,
      serviceOptions,
      output,
      overrideImportType
    )),
    ...(await generateServiceIndex(reporter, services, serviceOptions, output)),
    ...(await generateCreateAPIClientOptions(
      reporter,
      output,
      overrideImportType
    )),
    ...(await generateContext(
      reporter,
      output,
      optionsFnLookup,
      serviceOptions.isolatedDeclarations
    )),
    ...(await generateOperationClient(
      reporter,
      services,
      serviceOptions,
      output,
      overrideImportType,
      optionsFnLookup
    )),
    ...(output.operationPredefinedParameters
      ? await generateCreatePredefinedParametersRequestFn(
          reporter,
          serviceOptions,
          output,
          overrideImportType
        )
      : []),
    ...(await generateIndex(reporter, serviceOptions, output)),
  ];
};

const composeServicesDirPath = (
  output: Pick<OutputOptions, 'servicesDirName' | 'dir'>
) => {
  return new URL(`${output.servicesDirName}/`, output.dir);
};

const generateServices = async (
  reporter: PluginReporter,
  services: OpenAPIService[],
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  const servicesDir = composeServicesDirPath(output);

  reporter.step('Generating services...');

  const serviceFiles: GeneratorFile[] = [
    {
      directory: servicesDir,
      clean: output.clean,
    },
  ];

  for (const service of services) {
    const { operations, name, typeName, variableName, fileBaseName } = service;

    reporter.step(`Generating ${name} service...`);

    try {
      const code = astSectionsToString(
        getServiceFactory(
          {
            name,
            typeName,
            variableName,
          },
          operations,
          serviceImports,
          overrideImportType?.[output.servicesDirName]
        )
      );

      serviceFiles.push({
        file: new URL(`${fileBaseName}.ts`, servicesDir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    } catch (error) {
      if (isExpectedCliError(error)) throw error;
      throw new Error(`Error occurred during "${name}" service generation`, {
        cause: error,
      });
    }
  }

  return serviceFiles;
};

const generateServiceIndex = async (
  reporter: PluginReporter,
  services: OpenAPIService[],
  serviceOptions: ServiceFactoryOptions,
  output: OutputOptions
) => {
  reporter.step('Generating services index...');

  const serviceIndexFiles: GeneratorFile[] = [
    {
      directory: composeServicesDirPath(output),
      clean: output.clean,
    },
  ];

  try {
    const code = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: output.explicitImportExtensions,
        serviceOptions,
        exportServiceObject: serviceOptions.exportServiceObject,
        isolatedDeclarations: serviceOptions.isolatedDeclarations,
      })
    );

    serviceIndexFiles.push({
      file: new URL('index.ts', composeServicesDirPath(output)),
      code: formatFileHeader(output.fileHeader) + code,
    });
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error('Error occurred during services index generation', {
      cause: error,
    });
  }

  return serviceIndexFiles;
};

const createOptionsFnLookup = (
  entries: CreateAPIClientOptionsFnEntry[] | undefined
): Map<string, BrandedClientOptionsReference> => {
  const lookup = new Map<string, BrandedClientOptionsReference>();

  for (const [functionName, options] of entries ?? []) {
    lookup.set(functionName, {
      functionName,
      filename: options.filename,
      brand: options.brand,
    });
  }

  return lookup;
};

const resolveOptionsFnReference = (
  clientFunctionName: string,
  optionsFnName: string | undefined,
  lookup: ReadonlyMap<string, BrandedClientOptionsReference>
): BrandedClientOptionsReference | undefined => {
  if (optionsFnName === undefined) {
    return undefined;
  }

  const optionsFn = lookup.get(optionsFnName);
  if (!optionsFn) {
    throw new QraftCliError(
      `Unknown optionsFn '${optionsFnName}' referenced by client '${clientFunctionName}' (check --create-api-client-fn / --create-api-client-options-fn).`,
      { code: 'ERR_UNKNOWN_OPTIONS_FN' }
    );
  }

  return optionsFn;
};

const generateCreateAPIClientOptions = async (
  reporter: PluginReporter,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  const optionsFiles: GeneratorFile[] = [];
  const optionsFnEntries = output.createApiClientOptionsFn ?? [];

  if (optionsFnEntries.length === 0) {
    return optionsFiles;
  }

  reporter.step('Generating API client options...');

  try {
    for (const [functionName, options] of optionsFnEntries) {
      const code = astToString(
        getCreateAPIClientOptionsFactory({
          functionName,
          brand: options.brand,
          explicitImportExtensions: output.explicitImportExtensions,
          importTypeOverrides: overrideImportType?.[options.filename],
        })
      );

      optionsFiles.push({
        file: new URL(`${options.filename}.ts`, output.dir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    }
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error('Error occurred during API client options generation', {
      cause: error,
    });
  }

  return optionsFiles;
};

const generateOperationClient = async (
  reporter: PluginReporter,
  services: OpenAPIService[],
  serviceOptions: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined,
  optionsFnLookup: ReadonlyMap<string, BrandedClientOptionsReference>
) => {
  reporter.step('Generating operation client...');

  const operationClientFiles: GeneratorFile[] = [];
  const availableCallbacks = collectGeneratedCallbackNames({
    operations: services.flatMap((service) => service.operations),
    imperativeQuery: Boolean(serviceOptions.imperativeQuery),
    queryableWriteOperations: Boolean(serviceOptions.queryableWriteOperations),
    resolveIncludedCallbacks: serviceOptions.resolveIncludedCallbacks,
  });

  const resolvedClients = output.createApiClientFn.map(
    ([functionName, value]) => ({
      functionName,
      value,
      optionsFn: resolveOptionsFnReference(
        functionName,
        value.optionsFn,
        optionsFnLookup
      ),
    })
  );

  try {
    for (const { functionName, value, optionsFn } of resolvedClients) {
      const fileName = value.filename?.[0] ?? functionName;
      const contextName = value.context?.[0];

      const code = astToString(
        getCreateAPIClientFactory({
          defaultClientCallbacks: value.callbacks,
          defaultClientServices: value.services,
          createAPIClientFnName: functionName,
          servicesDirName: output.servicesDirName,
          explicitImportExtensions: output.explicitImportExtensions,
          createAPIClientFnImportTypeOverrides: overrideImportType?.[fileName],
          contextName,
          optionsFn,
          availableCallbacks,
          isolatedDeclarations: serviceOptions.isolatedDeclarations,
        })
      );

      operationClientFiles.push({
        file: new URL(`${fileName}.ts`, output.dir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    }
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error('Error occurred during operation client generation', {
      cause: error,
    });
  }

  return operationClientFiles;
};

const generateContext = async (
  reporter: PluginReporter,
  output: OutputOptions,
  optionsFnLookup: ReadonlyMap<string, BrandedClientOptionsReference>,
  isolatedDeclarations: boolean | undefined
) => {
  const contextFiles: GeneratorFile[] = [];
  const contextOptionsByName = new Map<
    string,
    BrandedClientOptionsReference | undefined
  >();

  for (const [functionName, value] of output.createApiClientFn) {
    const contextName = value.context?.[0];
    if (!contextName) {
      continue;
    }

    const resolvedOptionsFn = resolveOptionsFnReference(
      functionName,
      value.optionsFn,
      optionsFnLookup
    );

    if (!contextOptionsByName.has(contextName)) {
      contextOptionsByName.set(contextName, resolvedOptionsFn);
      continue;
    }

    const existingOptionsFn = contextOptionsByName.get(contextName);
    if (existingOptionsFn?.functionName !== resolvedOptionsFn?.functionName) {
      throw new QraftCliError(
        `Context '${contextName}' is shared by multiple clients with different optionsFn settings ('${existingOptionsFn?.functionName ?? 'none'}' vs '${resolvedOptionsFn?.functionName ?? 'none'}') (check --create-api-client-fn).`,
        { code: 'ERR_CONFLICTING_CONTEXT_OPTIONS_FN' }
      );
    }
  }

  if (contextOptionsByName.size === 0) {
    return contextFiles;
  }

  reporter.step('Generating context...');

  try {
    for (const [contextName, optionsFn] of contextOptionsByName) {
      const code = astToString(
        getContextFactory({
          contextName,
          explicitImportExtensions: output.explicitImportExtensions,
          optionsFn,
          isolatedDeclarations,
        })
      );

      contextFiles.push({
        file: new URL(`${contextName}.ts`, output.dir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    }
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error('Error occurred during context generation', {
      cause: error,
    });
  }

  return contextFiles;
};

const generateCreatePredefinedParametersRequestFn = async (
  reporter: PluginReporter,
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  reporter.step('Generating "createPredefinedParametersRequestFn"...');

  const clientFiles: GeneratorFile[] = [];

  try {
    const filename = PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME;

    const code = astToString(
      getCreatePredefinedParametersRequestFnFactory({
        servicesDirName: output.servicesDirName,
        operationPredefinedParameters: output.operationPredefinedParameters,
        openapiTypesImportPath: serviceImports.openapiTypesImportPath,
        importTypeOverrides: overrideImportType?.[filename],
      })
    );

    clientFiles.push({
      file: new URL(`${filename}.ts`, output.dir),
      code: formatFileHeader(output.fileHeader) + code,
    });
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error(
      'Error occurred during "createPredefinedParametersRequestFn" generation',
      { cause: error }
    );
  }

  return clientFiles;
};

const generateIndex = async (
  reporter: PluginReporter,
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions
) => {
  reporter.step('Generating index...');

  const indexFiles: GeneratorFile[] = [];

  try {
    const code = astToString(
      getIndexFactory({
        ...output,
        openapiTypesImportPath: output.exportSchemaTypes
          ? serviceImports.openapiTypesImportPath
          : undefined,
        exportServiceObject: serviceImports.exportServiceObject,
      })
    );

    indexFiles.push({
      file: new URL('index.ts', output.dir),
      code: formatFileHeader(output.fileHeader) + code,
    });
  } catch (error) {
    if (isExpectedCliError(error)) throw error;
    throw new Error('Error occurred during index generation', {
      cause: error,
    });
  }

  return indexFiles;
};
