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
  it('normalizes brand ordering and removes duplicates', () => {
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

    // Edge case: `createAPI` must keep the `Branded` infix so it never shadows `CreateAPI*`.
    expect(
      getBrandedClientOptionsTypeNames('createAPI', [
        'requestFn',
        'baseUrl',
        'queryClient',
      ])
    ).toEqual({
      queryClientOptions: 'CreateAPIBrandedQueryClientOptions',
      basicQueryClientOptions: 'CreateAPIBrandedBasicQueryClientOptions',
      basicClientOptions: 'CreateAPIBrandedBasicClientOptions',
      exportedInterfaceNames: [
        'CreateAPIBrandedQueryClientOptions',
        'CreateAPIBrandedBasicQueryClientOptions',
        'CreateAPIBrandedBasicClientOptions',
      ],
    });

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
    expect(fullOverrideGroupedOutput).toContain(
      'import type { CreateAPIBasicClientOptions, CreateAPIQueryClientOptions } from "../custom/options.ts";'
    );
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
      [executableBody, 'return createPublicClientOptions;'].join('\n')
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
