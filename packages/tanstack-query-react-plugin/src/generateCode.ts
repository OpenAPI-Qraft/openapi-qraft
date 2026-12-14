import type { CreateAPIClientOptionsFnEntry } from './lib/createApiClientOptionsFn.js';
import type { BrandedClientOptionsReference } from './ts-factory/getCreateAPIClientOptionsFactory.js';
import type { OverrideImportType } from './ts-factory/OverrideImportType.js';
import { URL } from 'node:url';
import { OpenAPIService } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { PredefinedParametersGlob } from '@openapi-qraft/plugin/lib/predefineSchemaParameters';
import { formatFileHeader } from '@qraft/plugin/lib/formatFileHeader';
import { GeneratorFile } from '@qraft/plugin/lib/GeneratorFile';
import { OutputOptions as OutputOptionsBase } from '@qraft/plugin/lib/OutputOptions';
import c from 'ansi-colors';
import { Ora } from 'ora';
import { collectGeneratedCallbackNames } from './lib/filterCallbacks.js';
import { astToString } from './ts-factory/astToString.js';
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
  spinner,
  services,
  serviceOptions,
  output,
  overrideImportType,
}: {
  spinner: Ora;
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
      spinner,
      services,
      serviceOptions,
      output,
      overrideImportType
    )),
    ...(await generateServiceIndex(spinner, services, serviceOptions, output)),
    ...(await generateCreateAPIClientOptions(
      spinner,
      output,
      overrideImportType
    )),
    ...(await generateContext(spinner, output, optionsFnLookup)),
    ...(await generateOperationClient(
      spinner,
      services,
      serviceOptions,
      output,
      overrideImportType,
      optionsFnLookup
    )),
    ...(output.operationPredefinedParameters
      ? await generateCreatePredefinedParametersRequestFn(
          spinner,
          serviceOptions,
          output,
          overrideImportType
        )
      : []),
    ...(await generateIndex(spinner, serviceOptions, output)),
  ];
};

const composeServicesDirPath = (
  output: Pick<OutputOptions, 'servicesDirName' | 'dir'>
) => {
  return new URL(`${output.servicesDirName}/`, output.dir);
};

const generateServices = async (
  spinner: Ora,
  services: OpenAPIService[],
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  const servicesDir = composeServicesDirPath(output);

  spinner.start('Generating services');

  const serviceFiles: GeneratorFile[] = [
    {
      directory: servicesDir,
      clean: output.clean,
    },
  ];

  for (const service of services) {
    const { operations, name, typeName, variableName, fileBaseName } = service;

    spinner.text = `Generating ${c.magenta(name)} service`;

    try {
      const code = astToString(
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
      spinner.fail(
        c.redBright(
          `Error occurred during ${c.magenta(name)} service generation`
        )
      );

      throw error;
    }
  }

  spinner.succeed(c.green('Services has been generated'));

  return serviceFiles;
};

const generateServiceIndex = async (
  spinner: Ora,
  services: OpenAPIService[],
  serviceOptions: ServiceFactoryOptions,
  output: OutputOptions
) => {
  spinner.start('Generating services index');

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
      })
    );

    serviceIndexFiles.push({
      file: new URL('index.ts', composeServicesDirPath(output)),
      code: formatFileHeader(output.fileHeader) + code,
    });
  } catch (error) {
    spinner.fail(
      c.redBright('Error occurred during services index generation')
    );

    throw error;
  }

  spinner.succeed(c.green('Services index has been generated'));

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
    throw new Error(
      `Unknown optionsFn '${optionsFnName}' referenced by client '${clientFunctionName}'.`
    );
  }

  return optionsFn;
};

const generateCreateAPIClientOptions = async (
  spinner: Ora,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  const optionsFiles: GeneratorFile[] = [];
  const optionsFnEntries = output.createApiClientOptionsFn ?? [];

  if (optionsFnEntries.length === 0) {
    return optionsFiles;
  }

  spinner.start('Generating API client options');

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
    spinner.fail(
      c.redBright('Error occurred during API client options generation')
    );

    throw error;
  }

  spinner.succeed(c.green('API client options has been generated'));

  return optionsFiles;
};

const generateOperationClient = async (
  spinner: Ora,
  services: OpenAPIService[],
  serviceOptions: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined,
  optionsFnLookup: ReadonlyMap<string, BrandedClientOptionsReference>
) => {
  spinner.start('Generating operation client');

  const operationClientFiles: GeneratorFile[] = [];
  const imperativeQuery = Boolean(serviceOptions.imperativeQuery);
  const availableCallbacks = collectGeneratedCallbackNames({
    operations: services.flatMap((service) => service.operations),
    imperativeQuery,
    queryableWriteOperations: Boolean(serviceOptions.queryableWriteOperations),
    resolveIncludedCallbacks: serviceOptions.resolveIncludedCallbacks,
  });

  try {
    output.createApiClientFn.map(([functionName, value]) => {
      const fileName = value.filename?.[0] ?? functionName;
      const contextName = value.context?.[0];
      const optionsFn = resolveOptionsFnReference(
        functionName,
        value.optionsFn,
        optionsFnLookup
      );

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
          imperativeQuery,
          availableCallbacks,
        })
      );

      operationClientFiles.push({
        file: new URL(`${fileName}.ts`, output.dir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    });
  } catch (error) {
    spinner.fail(
      c.redBright('Error occurred during operation client generation')
    );

    throw error;
  }

  spinner.succeed(c.green('Operation client has been generated'));

  return operationClientFiles;
};

const generateContext = async (
  spinner: Ora,
  output: OutputOptions,
  optionsFnLookup: ReadonlyMap<string, BrandedClientOptionsReference>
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
      throw new Error(
        `Context '${contextName}' is shared by multiple clients with different optionsFn settings ('${existingOptionsFn?.functionName ?? 'none'}' vs '${resolvedOptionsFn?.functionName ?? 'none'}').`
      );
    }
  }

  if (contextOptionsByName.size === 0) {
    return contextFiles;
  }

  spinner.start('Generating context');

  try {
    for (const [contextName, optionsFn] of contextOptionsByName) {
      const code = astToString(
        getContextFactory({
          contextName,
          explicitImportExtensions: output.explicitImportExtensions,
          optionsFn,
        })
      );

      contextFiles.push({
        file: new URL(`${contextName}.ts`, output.dir),
        code: formatFileHeader(output.fileHeader) + code,
      });
    }
  } catch (error) {
    spinner.fail(c.redBright('Error occurred during context generation'));

    throw error;
  }

  spinner.succeed(c.green('Context has been generated'));

  return contextFiles;
};

const generateCreatePredefinedParametersRequestFn = async (
  spinner: Ora,
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions,
  overrideImportType: OverrideImportType | undefined
) => {
  spinner.start('Generating "createPredefinedParametersRequestFn"');

  const clientFiles: GeneratorFile[] = [];

  try {
    const filename = 'create-predefined-parameters-request-fn';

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
    spinner.fail(
      c.redBright(
        'Error occurred during "createPredefinedParametersRequestFn" generation'
      )
    );

    throw error;
  }

  spinner.succeed(
    c.green('"createPredefinedParametersRequestFn" has been generated')
  );

  return clientFiles;
};

const generateIndex = async (
  spinner: Ora,
  serviceImports: ServiceFactoryOptions,
  output: OutputOptions
) => {
  spinner.start('Generating index');

  const indexFiles: GeneratorFile[] = [];

  try {
    const code = astToString(
      getIndexFactory({
        ...output,
        openapiTypesImportPath: output.exportSchemaTypes
          ? serviceImports.openapiTypesImportPath
          : undefined,
      })
    );

    indexFiles.push({
      file: new URL('index.ts', output.dir),
      code: formatFileHeader(output.fileHeader) + code,
    });
  } catch (error) {
    spinner.fail(c.redBright('Error occurred during index generation'));

    throw error;
  }

  spinner.succeed(c.green('Index has been generated'));

  return indexFiles;
};
