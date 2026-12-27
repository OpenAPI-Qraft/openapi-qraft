import { describe, expect, it } from 'vitest';
import { parseConfigToArgs } from './parseConfigToArgs.js';

describe('configParser', () => {
  it('should parse simple key-value pairs', () => {
    expect(
      parseConfigToArgs({
        'explicit-import-extensions': '.js',
        'some-numeric-flag': 1,
      })
    ).toEqual([
      '--explicit-import-extensions',
      '.js',
      '--some-numeric-flag',
      '1',
    ]);
  });

  it('should parse simple boolean, null and undefined values', () => {
    expect(
      parseConfigToArgs({
        'some-boolean-flag': true,
        'some-disabled-boolean-flag': false,
        'some-null-boolean-flag': null,
        'some-undefined-boolean-flag': undefined,
      })
    ).toEqual(['--some-boolean-flag', '--some-disabled-boolean-flag=false']);
  });

  it('should parse service-object-exports YAML values', () => {
    expect(
      parseConfigToArgs({
        'service-object-exports': false,
      })
    ).toEqual(['--service-object-exports=false']);

    expect(
      parseConfigToArgs({
        'service-object-exports': true,
      })
    ).toEqual(['--service-object-exports']);

    expect(
      parseConfigToArgs({
        'service-object-exports': 'deprecated',
      })
    ).toEqual(['--service-object-exports', 'deprecated']);
  });

  it('should parse arrays', () => {
    expect(
      parseConfigToArgs({
        'filter-services': [
          '/approval_policies/**',
          '/entities/**',
          '/files/**',
        ],
      })
    ).toEqual([
      '--filter-services',
      '/approval_policies/**',
      '/entities/**',
      '/files/**',
    ]);
  });

  it('should parse operation-predefined-parameters key-value mappings with => separator', () => {
    expect(
      parseConfigToArgs({
        'operation-predefined-parameters': {
          '/approval_policies/{approval_policy_id}/**':
            'header.x-monite-entity-id',
          '/entities/{entity_id}/documents': 'header.x-monite-version',
          '/v1/items:query': 'header.x-entity-id',
          '/files/**': ['header.x-a', 'query.x-b'],
        },
      })
    ).toEqual([
      '--operation-predefined-parameters',
      '/approval_policies/{approval_policy_id}/** => header.x-monite-entity-id',
      '--operation-predefined-parameters',
      '/entities/{entity_id}/documents => header.x-monite-version',
      '--operation-predefined-parameters',
      '/v1/items:query => header.x-entity-id',
      '--operation-predefined-parameters',
      '/files/** => header.x-a,query.x-b',
    ]);
  });

  it('should keep generic non-arrow key-value mappings as separate tokens', () => {
    expect(
      parseConfigToArgs({
        'custom-option': {
          key: 'value',
          listKey: ['a', 'b'],
        },
      })
    ).toEqual([
      '--custom-option',
      'key',
      'value',
      '--custom-option',
      'listKey',
      'a,b',
    ]);
  });

  it('should parse filter-callbacks YAML mappings with => separator including colon paths and mixed arrays', () => {
    expect(
      parseConfigToArgs({
        'filter-callbacks': {
          '/v1/items:query': 'useQuery',
          '/files/**': ['queryOptions', 'infiniteQueryOptions'],
          '/empty/**': [],
        },
      })
    ).toEqual([
      '--filter-callbacks',
      '/v1/items:query => useQuery',
      '--filter-callbacks',
      '/files/** => queryOptions,infiniteQueryOptions',
      '--filter-callbacks',
      '/empty/** => ',
    ]);

    expect(
      parseConfigToArgs({
        'filter-callbacks': [
          'none',
          {
            '/v1/items:query': 'useQuery',
            '/files/**': ['queryOptions', 'infiniteQueryOptions'],
          },
        ],
      })
    ).toEqual([
      '--filter-callbacks',
      'none',
      '--filter-callbacks',
      '/v1/items:query => useQuery',
      '/files/** => queryOptions,infiniteQueryOptions',
    ]);
  });

  it('should parse operation-name-modifier flat, nested, and array YAML mappings with => separator', () => {
    expect(
      parseConfigToArgs({
        'operation-name-modifier': {
          '/v1/items:query': '^get$ => find',
          '/v1/items:archive': '^post$ ==> archiveOne',
          '/v1/items:search': {
            '^get$': 'find',
            '^delete': '',
          },
          '/v1/items:batch': ['^get$ => find', '^post$ => create'],
        },
      })
    ).toEqual([
      '--operation-name-modifier',
      '/v1/items:query => ^get$ => find',
      '--operation-name-modifier',
      '/v1/items:archive => ^post$ ==> archiveOne',
      '--operation-name-modifier',
      '/v1/items:search => ^get$ => find',
      '/v1/items:search => ^delete => ',
      '--operation-name-modifier',
      '/v1/items:batch => ^get$ => find',
      '--operation-name-modifier',
      '/v1/items:batch => ^post$ => create',
    ]);
  });

  it('should parse objects with boolean and string key-value mappings', () => {
    expect(
      parseConfigToArgs({
        plugin: {
          'openapi-typescript': true,
          'tanstack-query-react': true,
          'redocly-react': 'minimal',
          'tanstack-query-react-debug-disabled': null,
          'tanstack-query-react-debug-false': false,
          'tanstack-query-react-debug-none': undefined,
        },
      })
    ).toEqual([
      '--plugin',
      'openapi-typescript',
      '--plugin',
      'tanstack-query-react',
      '--plugin',
      'redocly-react',
      'minimal',
    ]);
  });

  it('should parse a config of mapped array values with nesting', () => {
    const args = parseConfigToArgs({
      array_of_maps: [
        { option_1: 'value_1' },
        { option_2: [{ level_1: 'level_value_1', level_2: 'level_value_2' }] },
      ],
    });

    expect(args).toEqual([
      '--array_of_maps',
      'option_1:value_1',
      '--array_of_maps',
      'option_2:level_1:level_value_1',
      'option_2:level_2:level_value_2',
    ]);
  });

  it('should parse complex nested structures', () => {
    expect(
      parseConfigToArgs({
        'create-api-client-fn': {
          createAPIClient: {
            filename: 'create-api-client',
            services: ['all'],
            callbacks: ['all'],
          },
          createUsersAPIClient: {
            services: ['users', 'profile'],
            callbacks: ['setQueryData', 'getQueryData', 'fetchQuery'],
          },
        },
      })
    ).toEqual([
      '--create-api-client-fn',
      'createAPIClient',
      'filename:create-api-client',
      'services:all',
      'callbacks:all',
      '--create-api-client-fn',
      'createUsersAPIClient',
      'services:users,profile',
      'callbacks:setQueryData,getQueryData,fetchQuery',
    ]);
  });

  it('should parse complex nested mappings', () => {
    expect(
      parseConfigToArgs({
        'override-import-type': {
          services: {
            '@openapi-qraft/tanstack-query-react-types': {
              ResultError: '../ResponseError',
              ResultSuccess: '../ResultSuccess',
            },
            '@openapi-qraft/react': {
              UseQueryOperation: '../UseQueryOperation',
            },
          },
          'create-client': {
            '@openapi-qraft/react': {
              UseQueryOperation: '../UseQueryOperation',
            },
          },
        },
      })
    ).toEqual([
      '--override-import-type',
      'services',
      '@openapi-qraft/tanstack-query-react-types:ResultError:../ResponseError',
      '@openapi-qraft/tanstack-query-react-types:ResultSuccess:../ResultSuccess',
      '@openapi-qraft/react:UseQueryOperation:../UseQueryOperation',
      '--override-import-type',
      'create-client',
      '@openapi-qraft/react:UseQueryOperation:../UseQueryOperation',
    ]);
  });

  it('should parse create-api-client-options-fn boolean, shorthand, list, and nested map forms', () => {
    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': true,
      })
    ).toEqual(['--create-api-client-options-fn']);

    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': false,
      })
    ).toEqual(['--create-api-client-options-fn=false']);

    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': 'createBrandedOptions',
      })
    ).toEqual(['--create-api-client-options-fn', 'createBrandedOptions']);

    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': ['createOptionsA', 'createOptionsB'],
      })
    ).toEqual([
      '--create-api-client-options-fn',
      'createOptionsA',
      'createOptionsB',
    ]);

    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': {
          createBrandedOptions: {
            filename: 'branded-options',
            brand: ['requestFn', 'baseUrl'],
          },
          createSecondOptions: true,
          createDisabledOptions: false,
          createEmptyOptions: {},
          createEmptyBrandOptions: {
            brand: [],
          },
        },
      })
    ).toEqual([
      '--create-api-client-options-fn',
      'createBrandedOptions',
      'filename:branded-options',
      'brand:requestFn,baseUrl',
      '--create-api-client-options-fn',
      'createSecondOptions',
      '--create-api-client-options-fn',
      'createEmptyOptions',
      '--create-api-client-options-fn',
      'createEmptyBrandOptions',
      'brand:',
    ]);
  });

  it('should parse create-api-client-fn with optionsFn', () => {
    expect(
      parseConfigToArgs({
        'create-api-client-fn': {
          createAPIClient: {
            filename: 'create-api-client',
            optionsFn: 'createBrandedOptions',
          },
          createPlainClient: {
            optionsFn: 'none',
          },
        },
      })
    ).toEqual([
      '--create-api-client-fn',
      'createAPIClient',
      'filename:create-api-client',
      'optionsFn:createBrandedOptions',
      '--create-api-client-fn',
      'createPlainClient',
      'optionsFn:none',
    ]);
  });

  it('should filter nullish entries before joining primitive arrays in arrow mapping options', () => {
    expect(
      parseConfigToArgs({
        'filter-callbacks': {
          '/files/**': ['queryOptions', null, 'infiniteQueryOptions'],
          '/empty/**': [null, undefined],
        },
      })
    ).toEqual([
      '--filter-callbacks',
      '/files/** => queryOptions,infiniteQueryOptions',
    ]);
  });

  it('should skip top-level arrays containing only nullish entries while preserving empty arrays', () => {
    expect(
      parseConfigToArgs({
        'filter-services': [null],
      })
    ).toEqual([]);

    expect(
      parseConfigToArgs({
        'filter-services': [null, undefined],
      })
    ).toEqual([]);

    expect(
      parseConfigToArgs({
        'filter-services': ['/entities/**', null, undefined, '/files/**'],
      })
    ).toEqual(['--filter-services', '/entities/**', '/files/**']);

    expect(
      parseConfigToArgs({
        'create-api-client-options-fn': [],
      })
    ).toEqual(['--create-api-client-options-fn']);
  });
});
