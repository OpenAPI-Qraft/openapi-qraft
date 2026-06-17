import { describe, expect, it } from 'vitest';
import { normalizeEntrypoints } from './entrypoints.js';

describe('normalizeEntrypoints', () => {
  it('normalizes omitted clientFactory services and context modules to the factory module specifier', () => {
    expect(
      normalizeEntrypoints({
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createReactAPIClient',
              moduleSpecifier: '@api/my-api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      })
    ).toEqual([
      {
        kind: 'generatedFactory',
        key: JSON.stringify([
          'generatedFactory',
          'createReactAPIClient',
          '@api/my-api',
          '@api/my-api',
          './services',
          'Service',
          '',
          '@api/my-api',
          '',
          'all',
        ]),
        factory: {
          exportName: 'createReactAPIClient',
          moduleSpecifier: '@api/my-api',
        },
        factoryCallbacks: 'all',
        services: {
          moduleSpecifierBase: '@api/my-api',
          directory: './services',
          fileNamePostfix: 'Service',
          importExtension: '',
        },
        reactContext: {
          exportName: 'APIClientContext',
          moduleSpecifier: '@api/my-api',
          importExtension: '',
        },
      },
    ]);
  });

  it('preserves explicit clientFactory services moduleSpecifierBase', () => {
    const [entrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createReactAPIClient',
            moduleSpecifier: '@api/my-api',
          },
          services: {
            moduleSpecifierBase: '@api/my-public-root',
          },
        },
      ],
    });

    expect(entrypoint).toMatchObject({
      kind: 'generatedFactory',
      key: JSON.stringify([
        'generatedFactory',
        'createReactAPIClient',
        '@api/my-api',
        '@api/my-public-root',
        './services',
        'Service',
        '',
        '',
        '',
        'all',
      ]),
      services: {
        moduleSpecifierBase: '@api/my-public-root',
        directory: './services',
      },
    });
  });

  it('preserves explicit clientFactory services directory', () => {
    const [entrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createReactAPIClient',
            moduleSpecifier: '@api/my-api',
          },
          services: {
            directory: './generated-services',
          },
        },
      ],
    });

    expect(entrypoint).toMatchObject({
      kind: 'generatedFactory',
      key: JSON.stringify([
        'generatedFactory',
        'createReactAPIClient',
        '@api/my-api',
        '@api/my-api',
        './generated-services',
        'Service',
        '',
        '',
        '',
        'all',
      ]),
      services: {
        moduleSpecifierBase: '@api/my-api',
        directory: './generated-services',
      },
    });
  });

  it('normalizes omitted precreatedClient services to the factory module specifier', () => {
    expect(
      normalizeEntrypoints({
        entrypoints: [
          {
            kind: 'precreatedClient',
            client: {
              exportName: 'nodeAPIClient',
              moduleSpecifier: './client',
            },
            factory: {
              exportName: 'createNodeAPIClient',
              moduleSpecifier: '@api/my-api',
            },
            optionsFactory: {
              exportName: 'createNodeAPIClientOptions',
              moduleSpecifier: './client-options',
            },
          },
        ],
      })
    ).toEqual([
      {
        kind: 'precreatedClient',
        key: JSON.stringify([
          'precreatedClient',
          'nodeAPIClient',
          './client',
          'createNodeAPIClient',
          '@api/my-api',
          'createNodeAPIClientOptions',
          './client-options',
          '',
          '@api/my-api',
          './services',
          'Service',
          '',
        ]),
        client: {
          exportName: 'nodeAPIClient',
          moduleSpecifier: './client',
        },
        factory: {
          exportName: 'createNodeAPIClient',
          moduleSpecifier: '@api/my-api',
        },
        optionsFactory: {
          exportName: 'createNodeAPIClientOptions',
          moduleSpecifier: './client-options',
          importExtension: '',
        },
        services: {
          moduleSpecifierBase: '@api/my-api',
          directory: './services',
          fileNamePostfix: 'Service',
          importExtension: '',
        },
      },
    ]);
  });

  it('preserves explicit service, context, and options import layout fields', () => {
    const [generatedFactory, precreatedClient] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createReactAPIClient',
            moduleSpecifier: '@api/my-api',
          },
          services: {
            moduleSpecifierBase: '@api/my-public-root',
            directory: './generated-services',
            fileNamePostfix: '',
            importExtension: '.js',
          },
          reactContext: {
            exportName: 'APIClientContext',
            moduleSpecifier: './api/APIClientContext',
            importExtension: '.js',
          },
        },
        {
          kind: 'precreatedClient',
          client: {
            exportName: 'nodeAPIClient',
            moduleSpecifier: './client',
          },
          factory: {
            exportName: 'createNodeAPIClient',
            moduleSpecifier: '@api/my-api',
          },
          optionsFactory: {
            exportName: 'createNodeAPIClientOptions',
            moduleSpecifier: './client-options',
            importExtension: '.js',
          },
          services: {
            moduleSpecifierBase: '@api/my-public-root',
            directory: './generated-services',
            fileNamePostfix: '',
            importExtension: '.js',
          },
        },
      ],
    });

    expect(generatedFactory).toMatchObject({
      kind: 'generatedFactory',
      key: JSON.stringify([
        'generatedFactory',
        'createReactAPIClient',
        '@api/my-api',
        '@api/my-public-root',
        './generated-services',
        '',
        '.js',
        './api/APIClientContext',
        '.js',
        'all',
      ]),
      services: {
        moduleSpecifierBase: '@api/my-public-root',
        directory: './generated-services',
        fileNamePostfix: '',
        importExtension: '.js',
      },
      reactContext: {
        exportName: 'APIClientContext',
        moduleSpecifier: './api/APIClientContext',
        importExtension: '.js',
      },
    });

    expect(precreatedClient).toMatchObject({
      kind: 'precreatedClient',
      key: JSON.stringify([
        'precreatedClient',
        'nodeAPIClient',
        './client',
        'createNodeAPIClient',
        '@api/my-api',
        'createNodeAPIClientOptions',
        './client-options',
        '.js',
        '@api/my-public-root',
        './generated-services',
        '',
        '.js',
      ]),
      optionsFactory: {
        exportName: 'createNodeAPIClientOptions',
        moduleSpecifier: './client-options',
        importExtension: '.js',
      },
      services: {
        moduleSpecifierBase: '@api/my-public-root',
        directory: './generated-services',
        fileNamePostfix: '',
        importExtension: '.js',
      },
    });
  });

  it('encodes generatedFactory keys without colon ambiguity', () => {
    const [entrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: 'npm:@scope/pkg:client',
          },
          services: {
            moduleSpecifierBase: 'npm:@scope/pkg:services',
            directory: './client/services',
          },
          reactContext: {
            exportName: 'APIClientContext',
            moduleSpecifier: 'npm:@scope/pkg:context',
          },
        },
      ],
    });

    expect(entrypoint.key).toBe(
      JSON.stringify([
        'generatedFactory',
        'createAPIClient',
        'npm:@scope/pkg:client',
        'npm:@scope/pkg:services',
        './client/services',
        'Service',
        '',
        'npm:@scope/pkg:context',
        '',
        'all',
      ])
    );
  });

  it('defaults generated factory callback shape to all', () => {
    const [entrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
        },
      ],
    });

    expect(entrypoint).toMatchObject({
      kind: 'generatedFactory',
      factoryCallbacks: 'all',
    });
  });

  it('preserves explicit generated factory callback shape in the entrypoint key', () => {
    const [allEntrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
            callbacks: 'all',
          },
        },
      ],
    });
    const [partialEntrypoint] = normalizeEntrypoints({
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
            callbacks: 'partial',
          },
        },
      ],
    });

    expect(partialEntrypoint).toMatchObject({
      kind: 'generatedFactory',
      factoryCallbacks: 'partial',
    });
    expect(partialEntrypoint?.factory).toEqual({
      exportName: 'createAPIClient',
      moduleSpecifier: './api',
    });
    expect(partialEntrypoint?.factory).not.toHaveProperty('callbacks');
    expect(partialEntrypoint?.key).not.toBe(allEntrypoint?.key);
  });
});
