import type { BrandableOptionProperty } from '../lib/createApiClientOptionsFn.js';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import {
  getBrandedClientOptionsImportPath,
  getBrandedClientOptionsTypeNames,
  getBrandedOptionSymbolName,
  getCreateAPIClientOptionsFactory,
} from './getCreateAPIClientOptionsFactory.js';

describe('getCreateAPIClientOptionsFactory', () => {
  it('generates branded interfaces, private unique symbols, and overloads for all 3 brand properties', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl', 'queryClient'],
      })
    );

    expect(output).toMatchSnapshot();
    expect(output).not.toMatch(/interface\s+\w+Brand\b/);
    expect(output).not.toMatch(/export\s+declare\s+const/);
  });

  it('omits BasicQueryClientOptions when queryClient is not branded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createPublicClientOptions',
        brand: ['requestFn', 'baseUrl'],
      })
    );

    expect(output).toMatchSnapshot();
    expect(output).not.toContain('CreateAPIBasicQueryClientOptions');
    expect(output).not.toContain('BrandedBasicQueryClientOptions');
    expect(output).not.toContain('QueryClientBrand');
  });

  it('omits BasicClientOptions when only queryClient is branded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createQueryOnlyOptions',
        brand: ['queryClient'],
      })
    );

    expect(output).toMatchSnapshot();
    expect(output).not.toContain('CreateAPIBasicClientOptions');
    expect(output).not.toContain('BrandedBasicClientOptions');
    expect(output).not.toContain('RequestFnBrand');
    expect(output).not.toContain('BaseUrlBrand');
  });

  it('handles single requestFn brand while keeping baseUrl and queryClient unbranded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createRequestFnBrandedOptions',
        brand: ['requestFn'],
      })
    );

    expect(output).toMatchSnapshot();
    expect(output).not.toContain('BaseUrlBrand');
    expect(output).not.toContain('QueryClientBrand');
  });

  it('handles single baseUrl brand while keeping requestFn and queryClient unbranded', () => {
    const output = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createBaseUrlBrandedOptions',
        brand: ['baseUrl'],
      })
    );

    expect(output).toMatchSnapshot();
    expect(output).not.toContain('RequestFnBrand');
    expect(output).not.toContain('QueryClientBrand');
  });

  it('generates all 3 variants for mixed subsets including queryClient and normalizes brand ordering/duplicates', () => {
    const requestFnAndQueryClient = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createMixedAOptions',
        brand: ['requestFn', 'queryClient'],
      })
    );
    expect(requestFnAndQueryClient).toMatchSnapshot();
    expect(requestFnAndQueryClient).not.toContain('BaseUrlBrand');

    const baseUrlAndQueryClient = astToString(
      getCreateAPIClientOptionsFactory({
        functionName: 'createMixedBOptions',
        brand: ['baseUrl', 'queryClient'],
      })
    );
    expect(baseUrlAndQueryClient).toMatchSnapshot();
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

  it('uses distinct prefixes and Branded infix so custom function names never shadow Qraft types', () => {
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

    expect(publicOutput).toContain(
      'declare const createPublicClientOptionsRequestFnBrand: unique symbol;'
    );
    expect(adminOutput).toContain(
      'declare const createAdminClientOptionsRequestFnBrand: unique symbol;'
    );
    expect(apiEdgeOutput).toMatchSnapshot();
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
    expect(partialOverrideOutput).toMatchSnapshot();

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
    expect(fullOverrideGroupedOutput).toMatchSnapshot();
    expect(fullOverrideGroupedOutput).not.toContain('"@openapi-qraft/react"');
    expect(fullOverrideGroupedOutput).not.toContain('unused.ts');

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

    expect(transpiled.outputText.trim()).toMatchSnapshot();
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
