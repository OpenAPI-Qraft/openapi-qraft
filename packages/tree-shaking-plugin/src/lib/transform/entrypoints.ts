import type {
  ClientEntrypoint,
  FactoryCallbacksShape,
  OptionsFactoryTarget,
  QraftClientFactoryEntrypointConfig,
  QraftPrecreatedClientEntrypointConfig,
  QraftTreeShakeOptions,
  ReactContextTarget,
  ServicesTarget,
} from './types.js';

export const CONVENTIONAL_GENERATED_SERVICES_DIR = './services';
export const CONVENTIONAL_GENERATED_SERVICE_FILE_POSTFIX = 'Service';
export const DEFAULT_IMPORT_EXTENSION = '';
const DEFAULT_FACTORY_CALLBACKS: FactoryCallbacksShape = 'all';

export function normalizeEntrypoints(
  options: Pick<QraftTreeShakeOptions, 'entrypoints'>
): ClientEntrypoint[] {
  return (options.entrypoints ?? []).map((entrypoint) => {
    if (entrypoint.kind === 'clientFactory') {
      return normalizeClientFactoryEntrypoint(entrypoint);
    }

    return normalizePrecreatedEntrypoint(entrypoint);
  });
}

function normalizeClientFactoryEntrypoint(
  config: QraftClientFactoryEntrypointConfig
): ClientEntrypoint {
  const services = normalizeServices(
    config.factory.moduleSpecifier,
    config.services
  );
  const reactContext = normalizeReactContext(
    config.factory.moduleSpecifier,
    config.reactContext
  );
  const factoryCallbacks =
    config.factory.callbacks ?? DEFAULT_FACTORY_CALLBACKS;

  return {
    kind: 'generatedFactory',
    key: composeGeneratedFactoryEntrypointKey(
      config.factory.exportName,
      config.factory.moduleSpecifier,
      services.moduleSpecifierBase,
      services.directory,
      services.fileNamePostfix,
      services.importExtension,
      reactContext?.moduleSpecifier ?? '',
      reactContext?.importExtension ?? DEFAULT_IMPORT_EXTENSION,
      factoryCallbacks
    ),
    factory: {
      exportName: config.factory.exportName,
      moduleSpecifier: config.factory.moduleSpecifier,
    },
    services,
    reactContext,
    factoryCallbacks,
  };
}

function normalizePrecreatedEntrypoint(
  config: QraftPrecreatedClientEntrypointConfig
): ClientEntrypoint {
  const services = normalizeServices(
    config.factory.moduleSpecifier,
    config.services
  );
  const optionsFactory = normalizeOptionsFactory(config.optionsFactory);

  return {
    kind: 'precreatedClient',
    key: composeEntrypointKey([
      'precreatedClient',
      config.client.exportName,
      config.client.moduleSpecifier,
      config.factory.exportName,
      config.factory.moduleSpecifier,
      config.optionsFactory.exportName,
      config.optionsFactory.moduleSpecifier,
      optionsFactory.importExtension,
      services.moduleSpecifierBase,
      services.directory,
      services.fileNamePostfix,
      services.importExtension,
    ]),
    client: config.client,
    factory: config.factory,
    optionsFactory,
    services,
  };
}

function composeGeneratedFactoryEntrypointKey(
  exportName: string,
  moduleSpecifier: string,
  servicesModuleSpecifierBase: string,
  servicesDirectory: string,
  servicesFileNamePostfix: string,
  servicesImportExtension: string,
  contextModuleSpecifier: string,
  contextImportExtension: string,
  factoryCallbacks: FactoryCallbacksShape
) {
  return composeEntrypointKey([
    'generatedFactory',
    exportName,
    moduleSpecifier,
    servicesModuleSpecifierBase,
    servicesDirectory,
    servicesFileNamePostfix,
    servicesImportExtension,
    contextModuleSpecifier,
    contextImportExtension,
    factoryCallbacks,
  ]);
}

function normalizeServices(
  factoryModuleSpecifier: string,
  services: ServicesTarget | undefined
) {
  return {
    moduleSpecifierBase:
      services?.moduleSpecifierBase ?? factoryModuleSpecifier,
    directory: services?.directory ?? CONVENTIONAL_GENERATED_SERVICES_DIR,
    fileNamePostfix:
      services?.fileNamePostfix ?? CONVENTIONAL_GENERATED_SERVICE_FILE_POSTFIX,
    importExtension: services?.importExtension ?? DEFAULT_IMPORT_EXTENSION,
  };
}

function normalizeReactContext(
  factoryModuleSpecifier: string,
  reactContext: ReactContextTarget | undefined
) {
  return reactContext
    ? {
        exportName: reactContext.exportName,
        moduleSpecifier: reactContext.moduleSpecifier ?? factoryModuleSpecifier,
        importExtension:
          reactContext.importExtension ?? DEFAULT_IMPORT_EXTENSION,
      }
    : null;
}

function normalizeOptionsFactory(optionsFactory: OptionsFactoryTarget) {
  return {
    exportName: optionsFactory.exportName,
    moduleSpecifier: optionsFactory.moduleSpecifier,
    importExtension: optionsFactory.importExtension ?? DEFAULT_IMPORT_EXTENSION,
  };
}

function composeEntrypointKey(parts: string[]) {
  return JSON.stringify(parts);
}
