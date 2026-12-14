import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import { getAllAvailableCallbackNames } from './getCallbackNames.js';
import { getCreateAPIClientFactory } from './getCreateAPIClientFactory.js';

describe('getCreateAPIClientFactory', () => {
  it('exposes queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, and mutationFilter in available callback names regardless of imperativeQuery', () => {
    const newCallbacks = [
      'infiniteQueryFilter',
      'infiniteQueryOptions',
      'mutationFilter',
      'mutationOptions',
      'queryFilter',
      'queryOptions',
    ];

    expect(getAllAvailableCallbackNames({ imperativeQuery: true })).toEqual(
      expect.arrayContaining(newCallbacks)
    );
    expect(getAllAvailableCallbackNames({ imperativeQuery: false })).toEqual(
      expect.arrayContaining(newCallbacks)
    );
  });

  it('imports and wires selected options and filter callbacks into defaultCallbacks', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: [
          'queryOptions',
          'infiniteQueryOptions',
          'mutationOptions',
          'queryFilter',
          'infiniteQueryFilter',
          'mutationFilter',
        ],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
      })
    );

    expect(code).toContain(
      'import { queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(code).toContain(
      [
        'const defaultCallbacks = {',
        '    queryOptions,',
        '    infiniteQueryOptions,',
        '    mutationOptions,',
        '    queryFilter,',
        '    infiniteQueryFilter,',
        '    mutationFilter',
        '} as const;',
      ].join('\n')
    );
    expect(code).not.toContain('@tanstack/query-core');
  });

  it('supports subsets such as callbacks:queryOptions,mutationOptions,queryFilter', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: undefined,
        defaultClientCallbacks: [
          'queryOptions',
          'mutationOptions',
          'queryFilter',
        ],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
      })
    );

    expect(code).toContain(
      'import { queryOptions, mutationOptions, queryFilter } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(code).toContain(
      [
        'const defaultCallbacks = {',
        '    queryOptions,',
        '    mutationOptions,',
        '    queryFilter',
        '} as const;',
      ].join('\n')
    );
  });

  it('tightens non-branded basic overloads with mutually exclusive never properties', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: undefined,
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        optionsFn: undefined,
      })
    );

    expect(code).toContain(
      [
        'export function createAPIClient(options: CreateAPIBasicQueryClientOptions & {',
        '    requestFn?: never;',
        '    baseUrl?: never;',
        '}): APIBasicQueryClientServices<Services, AllCallbacks>;',
      ].join('\n')
    );
    expect(code).toContain(
      [
        'export function createAPIClient(options: CreateAPIBasicClientOptions & {',
        '    queryClient?: never;',
        '}): APIBasicClientServices<Services, AllCallbacks>;',
      ].join('\n')
    );
  });
});
