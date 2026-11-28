import type { BrandableOptionProperty } from '../lib/createApiClientOptionsFn.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import {
  getBrandedClientOptionsImportPath,
  getBrandedClientOptionsTypeNames,
  getBrandedOptionSymbolName,
  getCreateAPIClientOptionsFactory,
} from './getCreateAPIClientOptionsFactory.js';

const pluginPackageRoot = path.resolve(
  fileURLToPath(new URL('../..', import.meta.url))
);

const compilerOptions: ts.CompilerOptions = {
  strict: true,
  declaration: true,
  emitDeclarationOnly: true,
  skipLibCheck: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  baseUrl: pluginPackageRoot,
  paths: {
    '@openapi-qraft/react': ['../react-client/src/index.ts'],
  },
};

const sourceFileCache = new Map<string, ts.SourceFile>();

describe('getCreateAPIClientOptionsFactory', () => {
  it('generates branded interfaces, private unique symbols, and overloads for all 3 brand properties', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );

    expect(output).toBe(
      [
        'import type { CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";',
        'declare const createPublicClientOptionsRequestFnBrand: unique symbol;',
        'declare const createPublicClientOptionsBaseUrlBrand: unique symbol;',
        'declare const createPublicClientOptionsQueryClientBrand: unique symbol;',
        'export interface CreatePublicClientOptionsBrandedQueryClientOptions extends CreateAPIQueryClientOptions {',
        '    readonly requestFn: CreateAPIQueryClientOptions["requestFn"] & {',
        '        readonly [createPublicClientOptionsRequestFnBrand]: true;',
        '    };',
        '    readonly baseUrl: CreateAPIQueryClientOptions["baseUrl"] & {',
        '        readonly [createPublicClientOptionsBaseUrlBrand]: true;',
        '    };',
        '    readonly queryClient: CreateAPIQueryClientOptions["queryClient"] & {',
        '        readonly [createPublicClientOptionsQueryClientBrand]: true;',
        '    };',
        '}',
        'export interface CreatePublicClientOptionsBrandedBasicQueryClientOptions extends CreateAPIBasicQueryClientOptions {',
        '    readonly queryClient: CreateAPIBasicQueryClientOptions["queryClient"] & {',
        '        readonly [createPublicClientOptionsQueryClientBrand]: true;',
        '    };',
        '}',
        'export interface CreatePublicClientOptionsBrandedBasicClientOptions extends CreateAPIBasicClientOptions {',
        '    readonly requestFn: CreateAPIBasicClientOptions["requestFn"] & {',
        '        readonly [createPublicClientOptionsRequestFnBrand]: true;',
        '    };',
        '    readonly baseUrl: CreateAPIBasicClientOptions["baseUrl"] & {',
        '        readonly [createPublicClientOptionsBaseUrlBrand]: true;',
        '    };',
        '}',
        'export function createPublicClientOptions(options: CreateAPIQueryClientOptions): CreatePublicClientOptionsBrandedQueryClientOptions;',
        'export function createPublicClientOptions(options: CreateAPIBasicQueryClientOptions): CreatePublicClientOptionsBrandedBasicQueryClientOptions;',
        'export function createPublicClientOptions(options: CreateAPIBasicClientOptions): CreatePublicClientOptionsBrandedBasicClientOptions;',
        'export function createPublicClientOptions(options: CreateAPIQueryClientOptions | CreateAPIBasicQueryClientOptions | CreateAPIBasicClientOptions): CreatePublicClientOptionsBrandedQueryClientOptions | CreatePublicClientOptionsBrandedBasicQueryClientOptions | CreatePublicClientOptionsBrandedBasicClientOptions {',
        '    return options as CreatePublicClientOptionsBrandedQueryClientOptions | CreatePublicClientOptionsBrandedBasicQueryClientOptions | CreatePublicClientOptionsBrandedBasicClientOptions;',
        '}',
        '',
      ].join('\n')
    );

    expect(output).not.toMatch(/interface\s+\w+Brand\b/);
    expect(output).not.toMatch(/export\s+declare\s+const/);

    expectVirtualProjectDiagnostics({
      'create-public-client-options.ts': output,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIBasicClientOptions,
          type CreateAPIBasicQueryClientOptions,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createPublicClientOptions,
          type CreatePublicClientOptionsBrandedBasicClientOptions,
          type CreatePublicClientOptionsBrandedBasicQueryClientOptions,
          type CreatePublicClientOptionsBrandedQueryClientOptions,
        } from './create-public-client-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const full = createPublicClientOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
          queryClient,
        });
        const basic = createPublicClientOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
        });
        const basicQuery = createPublicClientOptions({
          queryClient,
        });

        // Branded objects remain assignable to standard Qraft option interfaces.
        const unbrandedFull: CreateAPIQueryClientOptions = full;
        const unbrandedBasic: CreateAPIBasicClientOptions = basic;
        const unbrandedBasicQuery: CreateAPIBasicQueryClientOptions = basicQuery;

        // Combining all branded parts satisfies the full branded type.
        const mergedBranded: CreatePublicClientOptionsBrandedQueryClientOptions = {
          ...basic,
          ...basicQuery,
        };

        const unbrandedFullInput: CreateAPIQueryClientOptions = {
          requestFn,
          baseUrl: 'https://api.example.com',
          queryClient,
        };
        const unbrandedBasicInput: CreateAPIBasicClientOptions = {
          requestFn,
          baseUrl: 'https://api.example.com',
        };
        const unbrandedBasicQueryInput: CreateAPIBasicQueryClientOptions = {
          queryClient,
        };

        // @ts-expect-error unbranded full options are rejected
        const badFull: CreatePublicClientOptionsBrandedQueryClientOptions = unbrandedFullInput;
        // @ts-expect-error unbranded basic options are rejected
        const badBasic: CreatePublicClientOptionsBrandedBasicClientOptions = unbrandedBasicInput;
        // @ts-expect-error unbranded basic query options are rejected
        const badBasicQuery: CreatePublicClientOptionsBrandedBasicQueryClientOptions = unbrandedBasicQueryInput;
        // @ts-expect-error spreading unbranded queryClient breaks full branded options
        const badSpread: CreatePublicClientOptionsBrandedQueryClientOptions = { ...basic, queryClient };

        // @ts-expect-error partial { requestFn } is rejected
        createPublicClientOptions({ requestFn });
        // @ts-expect-error partial { baseUrl } is rejected
        createPublicClientOptions({ baseUrl: 'https://api.example.com' });
        // @ts-expect-error partial { requestFn, queryClient } is rejected
        createPublicClientOptions({ requestFn, queryClient });
        // @ts-expect-error partial { baseUrl, queryClient } is rejected
        createPublicClientOptions({ baseUrl: 'https://api.example.com', queryClient });
        // @ts-expect-error empty object is rejected
        createPublicClientOptions({});

        // @ts-expect-error branded requestFn property is readonly
        full.requestFn = full.requestFn;
        // @ts-expect-error branded baseUrl property is readonly
        full.baseUrl = full.baseUrl;
        // @ts-expect-error branded queryClient property is readonly
        full.queryClient = full.queryClient;

        void [unbrandedFull, unbrandedBasic, unbrandedBasicQuery, mergedBranded, badFull, badBasic, badBasicQuery, badSpread];
      `,
    });
  });

  it('omits BasicQueryClientOptions when queryClient is not branded and allows unbranded queryClient spreads', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl'],
      })
    );

    expect(output).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(output).not.toContain('CreateAPIBasicQueryClientOptions');
    expect(output).not.toContain('BrandedBasicQueryClientOptions');
    expect(output).not.toContain('QueryClientBrand');
    expect(output).toContain(
      'declare const createPublicClientOptionsRequestFnBrand: unique symbol;'
    );
    expect(output).toContain(
      'declare const createPublicClientOptionsBaseUrlBrand: unique symbol;'
    );
    expect(output).toContain(
      'export interface CreatePublicClientOptionsBrandedQueryClientOptions extends CreateAPIQueryClientOptions'
    );
    expect(output).toContain(
      'export interface CreatePublicClientOptionsBrandedBasicClientOptions extends CreateAPIBasicClientOptions'
    );
    expect(output).toContain(
      'export function createPublicClientOptions(options: CreateAPIQueryClientOptions): CreatePublicClientOptionsBrandedQueryClientOptions;'
    );
    expect(output).toContain(
      'export function createPublicClientOptions(options: CreateAPIBasicClientOptions): CreatePublicClientOptionsBrandedBasicClientOptions;'
    );

    expectVirtualProjectDiagnostics({
      'create-public-client-options.ts': output,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createPublicClientOptions,
          type CreatePublicClientOptionsBrandedQueryClientOptions,
        } from './create-public-client-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const basic = createPublicClientOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
        });

        // Unbranded queryClient works when spreading basic branded options.
        const withUnbrandedQueryClient: CreatePublicClientOptionsBrandedQueryClientOptions = {
          ...basic,
          queryClient,
        };

        // @ts-expect-error { queryClient } alone is not valid when queryClient is not branded
        createPublicClientOptions({ queryClient });

        // @ts-expect-error replacing requestFn with unbranded requestFn fails branding
        const badRequestFn: CreatePublicClientOptionsBrandedQueryClientOptions = { ...basic, queryClient, requestFn };

        // @ts-expect-error replacing baseUrl with unbranded string fails branding
        const badBaseUrl: CreatePublicClientOptionsBrandedQueryClientOptions = { ...basic, queryClient, baseUrl: 'https://override.example.com' };

        void [withUnbrandedQueryClient, badRequestFn, badBaseUrl];
      `,
    });
  });

  it('omits BasicClientOptions when only queryClient is branded and allows unbranded requestFn/baseUrl spreads', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createQueryOnlyOptions',
        brand: ['queryClient'],
      })
    );

    expect(output).toContain(
      'import type { CreateAPIBasicQueryClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(output).not.toContain('CreateAPIBasicClientOptions');
    expect(output).not.toContain('BrandedBasicClientOptions');
    expect(output).not.toContain('RequestFnBrand');
    expect(output).not.toContain('BaseUrlBrand');
    expect(output).toContain(
      'declare const createQueryOnlyOptionsQueryClientBrand: unique symbol;'
    );
    expect(output).toContain(
      'export interface CreateQueryOnlyOptionsBrandedQueryClientOptions extends CreateAPIQueryClientOptions'
    );
    expect(output).toContain(
      'export interface CreateQueryOnlyOptionsBrandedBasicQueryClientOptions extends CreateAPIBasicQueryClientOptions'
    );

    expectVirtualProjectDiagnostics({
      'create-query-only-options.ts': output,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createQueryOnlyOptions,
          type CreateQueryOnlyOptionsBrandedQueryClientOptions,
        } from './create-query-only-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const basicQuery = createQueryOnlyOptions({ queryClient });

        // Unbranded requestFn and baseUrl work when spreading branded queryClient options.
        const combined: CreateQueryOnlyOptionsBrandedQueryClientOptions = {
          requestFn,
          baseUrl: 'https://api.example.com',
          ...basicQuery,
        };

        // @ts-expect-error { requestFn, baseUrl } is rejected when only queryClient is branded
        createQueryOnlyOptions({ requestFn, baseUrl: 'https://api.example.com' });

        // @ts-expect-error unbranded queryClient is rejected
        const badCombined: CreateQueryOnlyOptionsBrandedQueryClientOptions = { ...combined, queryClient };

        void [combined, badCombined];
      `,
    });
  });

  it('handles single requestFn brand while keeping baseUrl and queryClient unbranded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createRequestFnBrandedOptions',
        brand: ['requestFn'],
      })
    );

    expect(output).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(output).not.toContain('CreateAPIBasicQueryClientOptions');
    expect(output).not.toContain('BrandedBasicQueryClientOptions');
    expect(output).toContain(
      'declare const createRequestFnBrandedOptionsRequestFnBrand: unique symbol;'
    );
    expect(output).not.toContain('BaseUrlBrand');
    expect(output).not.toContain('QueryClientBrand');

    expectVirtualProjectDiagnostics({
      'create-request-fn-branded-options.ts': output,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createRequestFnBrandedOptions,
          type CreateRequestFnBrandedOptionsBrandedBasicClientOptions,
          type CreateRequestFnBrandedOptionsBrandedQueryClientOptions,
        } from './create-request-fn-branded-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const basic = createRequestFnBrandedOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
        });

        const withOtherBaseUrl: CreateRequestFnBrandedOptionsBrandedBasicClientOptions = {
          ...basic,
          baseUrl: 'https://other.example.com',
        };
        const withQueryClient: CreateRequestFnBrandedOptionsBrandedQueryClientOptions = {
          ...basic,
          baseUrl: 'https://other.example.com',
          queryClient,
        };

        // @ts-expect-error { queryClient } alone is rejected when queryClient is unbranded
        createRequestFnBrandedOptions({ queryClient });

        // @ts-expect-error replacing requestFn with unbranded requestFn fails
        const badRequestFn: CreateRequestFnBrandedOptionsBrandedQueryClientOptions = { ...withQueryClient, requestFn };

        void [withOtherBaseUrl, withQueryClient, badRequestFn];
      `,
    });
  });

  it('handles single baseUrl brand while keeping requestFn and queryClient unbranded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createBaseUrlBrandedOptions',
        brand: ['baseUrl'],
      })
    );

    expect(output).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(output).not.toContain('CreateAPIBasicQueryClientOptions');
    expect(output).not.toContain('BrandedBasicQueryClientOptions');
    expect(output).toContain(
      'declare const createBaseUrlBrandedOptionsBaseUrlBrand: unique symbol;'
    );
    expect(output).not.toContain('RequestFnBrand');
    expect(output).not.toContain('QueryClientBrand');

    expectVirtualProjectDiagnostics({
      'create-base-url-branded-options.ts': output,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createBaseUrlBrandedOptions,
          type CreateBaseUrlBrandedOptionsBrandedBasicClientOptions,
          type CreateBaseUrlBrandedOptionsBrandedQueryClientOptions,
        } from './create-base-url-branded-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const basic = createBaseUrlBrandedOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
        });

        const withUnbrandedRequestFn: CreateBaseUrlBrandedOptionsBrandedBasicClientOptions = {
          ...basic,
          requestFn,
        };
        const withQueryClient: CreateBaseUrlBrandedOptionsBrandedQueryClientOptions = {
          ...basic,
          requestFn,
          queryClient,
        };

        // @ts-expect-error { queryClient } alone is rejected when queryClient is unbranded
        createBaseUrlBrandedOptions({ queryClient });

        // @ts-expect-error replacing baseUrl with unbranded string fails
        const badBaseUrl: CreateBaseUrlBrandedOptionsBrandedQueryClientOptions = { ...withQueryClient, baseUrl: 'https://unbranded.example.com' };

        void [withUnbrandedRequestFn, withQueryClient, badBaseUrl];
      `,
    });
  });

  it('generates all 3 variants for mixed subsets including queryClient and normalizes brand ordering/duplicates', () => {
    const requestFnAndQueryClient = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createMixedAOptions',
        brand: ['requestFn', 'queryClient'],
      })
    );
    expect(requestFnAndQueryClient).toContain(
      'CreateMixedAOptionsBrandedQueryClientOptions'
    );
    expect(requestFnAndQueryClient).toContain(
      'CreateMixedAOptionsBrandedBasicQueryClientOptions'
    );
    expect(requestFnAndQueryClient).toContain(
      'CreateMixedAOptionsBrandedBasicClientOptions'
    );
    expect(requestFnAndQueryClient).not.toContain('BaseUrlBrand');

    const baseUrlAndQueryClient = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createMixedBOptions',
        brand: ['baseUrl', 'queryClient'],
      })
    );
    expect(baseUrlAndQueryClient).toContain(
      'CreateMixedBOptionsBrandedQueryClientOptions'
    );
    expect(baseUrlAndQueryClient).toContain(
      'CreateMixedBOptionsBrandedBasicQueryClientOptions'
    );
    expect(baseUrlAndQueryClient).toContain(
      'CreateMixedBOptionsBrandedBasicClientOptions'
    );
    expect(baseUrlAndQueryClient).not.toContain('RequestFnBrand');

    const canonical = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createCanonicalOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );
    const unorderedWithDuplicates = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createCanonicalOptions',
        brand: ['queryClient', 'baseUrl', 'requestFn', 'baseUrl'],
      })
    );
    expect(unorderedWithDuplicates).toBe(canonical);
  });

  it('isolates multiple branded option helpers with custom functionName prefixes and never shadows Qraft types', () => {
    const publicOutput = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );
    const adminOutput = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createAdminClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );
    // Edge case: `createAPI` could collide with `CreateAPI*` if `Branded` infix were absent.
    const apiEdgeOutput = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createAPI',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );

    expect(apiEdgeOutput).toContain(
      'export interface CreateAPIBrandedQueryClientOptions extends CreateAPIQueryClientOptions'
    );
    expect(apiEdgeOutput).toContain(
      'export interface CreateAPIBrandedBasicQueryClientOptions extends CreateAPIBasicQueryClientOptions'
    );
    expect(apiEdgeOutput).toContain(
      'export interface CreateAPIBrandedBasicClientOptions extends CreateAPIBasicClientOptions'
    );

    expectVirtualProjectDiagnostics({
      'create-public-client-options.ts': publicOutput,
      'create-admin-client-options.ts': adminOutput,
      'create-api-options.ts': apiEdgeOutput,
      'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createPublicClientOptions,
          type CreatePublicClientOptionsBrandedQueryClientOptions,
        } from './create-public-client-options.js';
        import {
          createAdminClientOptions,
          type CreateAdminClientOptionsBrandedQueryClientOptions,
        } from './create-admin-client-options.js';
        import {
          createAPI,
          type CreateAPIBrandedQueryClientOptions,
        } from './create-api-options.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const publicOpts = createPublicClientOptions({
          requestFn,
          baseUrl: 'https://public.example.com',
          queryClient,
        });
        const adminOpts = createAdminClientOptions({
          requestFn,
          baseUrl: 'https://admin.example.com',
          queryClient,
        });
        const apiOpts: CreateAPIBrandedQueryClientOptions = createAPI({
          requestFn,
          baseUrl: 'https://api.example.com',
          queryClient,
        });

        // @ts-expect-error public branded options are incompatible with admin branded options
        const wrongAdmin: CreateAdminClientOptionsBrandedQueryClientOptions = publicOpts;

        // @ts-expect-error admin branded options are incompatible with public branded options
        const wrongPublic: CreatePublicClientOptionsBrandedQueryClientOptions = adminOpts;

        void [apiOpts, wrongAdmin, wrongPublic];
      `,
    });
  });

  it('exports deterministic naming and import-path helpers', () => {
    expect(
      getBrandedOptionSymbolName('createPublicClientOptions', 'requestFn')
    ).toBe('createPublicClientOptionsRequestFnBrand');
    expect(
      getBrandedOptionSymbolName('createPublicClientOptions', 'baseUrl')
    ).toBe('createPublicClientOptionsBaseUrlBrand');
    expect(
      getBrandedOptionSymbolName('createPublicClientOptions', 'queryClient')
    ).toBe('createPublicClientOptionsQueryClientBrand');

    expect(
      getBrandedClientOptionsTypeNames('createPublicClientOptions', [
        'requestFn',
        'baseUrl',
        'queryClient',
      ])
    ).toEqual({
      queryClientOptions: 'CreatePublicClientOptionsBrandedQueryClientOptions',
      basicQueryClientOptions:
        'CreatePublicClientOptionsBrandedBasicQueryClientOptions',
      basicClientOptions: 'CreatePublicClientOptionsBrandedBasicClientOptions',
      exportedInterfaceNames: [
        'CreatePublicClientOptionsBrandedQueryClientOptions',
        'CreatePublicClientOptionsBrandedBasicQueryClientOptions',
        'CreatePublicClientOptionsBrandedBasicClientOptions',
      ],
    });

    expect(
      getBrandedClientOptionsTypeNames('createPublicClientOptions', [
        'requestFn',
        'baseUrl',
      ])
    ).toEqual({
      queryClientOptions: 'CreatePublicClientOptionsBrandedQueryClientOptions',
      basicQueryClientOptions: undefined,
      basicClientOptions: 'CreatePublicClientOptionsBrandedBasicClientOptions',
      exportedInterfaceNames: [
        'CreatePublicClientOptionsBrandedQueryClientOptions',
        'CreatePublicClientOptionsBrandedBasicClientOptions',
      ],
    });

    expect(
      getBrandedClientOptionsTypeNames('createQueryOnlyOptions', [
        'queryClient',
      ])
    ).toEqual({
      queryClientOptions: 'CreateQueryOnlyOptionsBrandedQueryClientOptions',
      basicQueryClientOptions:
        'CreateQueryOnlyOptionsBrandedBasicQueryClientOptions',
      basicClientOptions: undefined,
      exportedInterfaceNames: [
        'CreateQueryOnlyOptionsBrandedQueryClientOptions',
        'CreateQueryOnlyOptionsBrandedBasicQueryClientOptions',
      ],
    });

    expect(
      getBrandedClientOptionsTypeNames('_internalOptions', ['baseUrl'])
    ).toEqual({
      queryClientOptions: '_internalOptionsBrandedQueryClientOptions',
      basicQueryClientOptions: undefined,
      basicClientOptions: '_internalOptionsBrandedBasicClientOptions',
      exportedInterfaceNames: [
        '_internalOptionsBrandedQueryClientOptions',
        '_internalOptionsBrandedBasicClientOptions',
      ],
    });

    expect(
      getBrandedClientOptionsImportPath('create-public-client-options', '.js')
    ).toBe('./create-public-client-options.js');
    expect(
      getBrandedClientOptionsImportPath('create-public-client-options', '.ts')
    ).toBe('./create-public-client-options.ts');
    expect(
      getBrandedClientOptionsImportPath(
        'create-public-client-options',
        undefined
      )
    ).toBe('./create-public-client-options');
  });

  it('respects overrideImportType and explicitImportExtensions', () => {
    const partialOverrideOutput = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
        explicitImportExtensions: '.js',
        importTypeOverrides: {
          '@openapi-qraft/react': {
            CreateAPIQueryClientOptions:
              '../type-overrides/create-query-client-options.js',
          },
        },
      })
    );

    expect(partialOverrideOutput).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(partialOverrideOutput).toContain(
      'import type { CreateAPIQueryClientOptions } from "../type-overrides/create-query-client-options.js";'
    );

    const fullOverrideGroupedOutput = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl'],
        explicitImportExtensions: '.ts',
        importTypeOverrides: {
          '@openapi-qraft/react': {
            CreateAPIBasicClientOptions: '../custom/options.ts',
            CreateAPIQueryClientOptions: '../custom/options.ts',
            // Should be ignored since CreateAPIBasicQueryClientOptions is not used when queryClient is unbranded.
            CreateAPIBasicQueryClientOptions: '../custom/unused.ts',
          },
        },
      })
    );

    expect(fullOverrideGroupedOutput).not.toContain('"@openapi-qraft/react"');
    expect(fullOverrideGroupedOutput).not.toContain('unused.ts');
    expect(fullOverrideGroupedOutput).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIQueryClientOptions } from "../custom/options.ts";'
    );

    // Ensure explicitImportExtensions does not alter package or custom override import paths.
    const withoutExtension = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
        explicitImportExtensions: undefined,
        importTypeOverrides: {
          '@openapi-qraft/react': {
            CreateAPIQueryClientOptions:
              '../type-overrides/create-query-client-options.js',
          },
        },
      })
    );
    expect(withoutExtension).toBe(partialOverrideOutput);

    expectVirtualProjectDiagnostics({
      'type-overrides/custom-options.ts': `
        import type { CreateAPIQueryClientOptions as BaseQueryClientOptions } from '@openapi-qraft/react';

        export interface CreateAPIQueryClientOptions extends BaseQueryClientOptions {
          customTenantId: string;
        }
      `,
      'generated/create-public-client-options.ts': astToString(
        getCreateAPIClientOptionsFactory({
          functionName: 'createPublicClientOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
          importTypeOverrides: {
            '@openapi-qraft/react': {
              CreateAPIQueryClientOptions:
                '../type-overrides/custom-options.js',
            },
          },
        })
      ),
      'generated/consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions as BaseQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createPublicClientOptions,
          type CreatePublicClientOptionsBrandedQueryClientOptions,
        } from './create-public-client-options.js';

        declare const queryClient: BaseQueryClientOptions['queryClient'];

        const opts: CreatePublicClientOptionsBrandedQueryClientOptions =
          createPublicClientOptions({
            requestFn,
            baseUrl: 'https://api.example.com',
            queryClient,
            customTenantId: 'tenant-123',
          });

        const tenant: string = opts.customTenantId;
        void tenant;
      `,
    });
  });

  it('emits a zero-overhead identity function at runtime', () => {
    const generatedTs = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );

    const transpiled = ts.transpileModule(generatedTs, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });

    expect(transpiled.outputText.trim()).toBe(
      [
        'export function createPublicClientOptions(options) {',
        '    return options;',
        '}',
      ].join('\n')
    );
    expect(transpiled.outputText).not.toContain('Symbol');

    const executableBody = transpiled.outputText.replace(
      'export function createPublicClientOptions',
      'function createPublicClientOptions'
    );
    const createPublicClientOptions = new Function(
      `${executableBody}\nreturn createPublicClientOptions;`
    )() as <T>(options: T) => T;

    const input = {
      requestFn: async () => ({}),
      baseUrl: 'https://api.example.com',
      queryClient: {},
    };
    expect(createPublicClientOptions(input)).toBe(input);
  });

  it('validates functionName and brand arguments', () => {
    expect(() =>
      getCreateAPIClientOptionsFactory({
        functionName: 'createEmptyOptions',
        brand: [],
      })
    ).toThrow(/At least one brand property/);

    expect(() =>
      getCreateAPIClientOptionsFactory({
        functionName: 'createInvalidBrandOptions',
        brand: ['unknownProp' as unknown as BrandableOptionProperty],
      })
    ).toThrow(/Invalid brand property 'unknownProp'/);

    expect(() =>
      getCreateAPIClientOptionsFactory({
        functionName: '',
        brand: ['requestFn'],
      })
    ).toThrow(/functionName must be a non-empty string/);

    expect(() => getBrandedClientOptionsTypeNames('', ['requestFn'])).toThrow(
      /functionName must be a non-empty string/
    );
  });
});

function expectVirtualProjectDiagnostics(
  virtualFiles: Record<string, string>
): void {
  const files = new Map<string, string>();
  for (const [relativePath, content] of Object.entries(virtualFiles)) {
    files.set(path.resolve(pluginPackageRoot, relativePath), content);
  }

  const virtualDirectories = new Set<string>();
  for (const fileName of files.keys()) {
    let dir = path.dirname(fileName);
    while (!virtualDirectories.has(dir)) {
      virtualDirectories.add(dir);
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  const host = ts.createCompilerHost(compilerOptions);
  const { fileExists, readFile, getSourceFile, directoryExists } = host;

  host.directoryExists = (dirName) =>
    virtualDirectories.has(path.resolve(dirName)) ||
    (directoryExists ? directoryExists(dirName) : false);
  host.fileExists = (fileName) =>
    files.has(path.resolve(fileName)) || fileExists(fileName);
  host.readFile = (fileName) =>
    files.get(path.resolve(fileName)) ?? readFile(fileName);
  host.writeFile = () => {};
  host.getSourceFile = (
    fileName,
    languageVersion,
    onError,
    shouldCreateNewSourceFile
  ) => {
    const resolvedFileName = path.resolve(fileName);
    const content = files.get(resolvedFileName);

    if (content !== undefined) {
      return ts.createSourceFile(
        resolvedFileName,
        content,
        languageVersion,
        true
      );
    }

    const cached = sourceFileCache.get(resolvedFileName);
    if (cached && !shouldCreateNewSourceFile) return cached;

    const sourceFile = getSourceFile(
      fileName,
      languageVersion,
      onError,
      shouldCreateNewSourceFile
    );
    if (sourceFile) sourceFileCache.set(resolvedFileName, sourceFile);
    return sourceFile;
  };

  const program = ts.createProgram([...files.keys()], compilerOptions, host);
  const preEmitDiagnostics = ts.getPreEmitDiagnostics(program);
  const emitResult = program.emit();

  const diagnostics = [...preEmitDiagnostics, ...emitResult.diagnostics].map(
    (diagnostic) => {
      const fileLabel = diagnostic.file
        ? `${path.relative(pluginPackageRoot, diagnostic.file.fileName)}:`
        : '';
      return `${fileLabel}TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`;
    }
  );

  expect(diagnostics).toEqual([]);
}
