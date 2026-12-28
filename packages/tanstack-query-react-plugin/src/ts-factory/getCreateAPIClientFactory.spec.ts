import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import {
  getAllAvailableCallbackNames,
  getOperationCallbackNames,
} from './getCallbackNames.js';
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
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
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
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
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
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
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

  it('emits named callback imports and const allCallbacks without query/infiniteQuery when callbacks:all and availableCallbacks omits imperative callbacks', () => {
    const expectedCallbacks = getOperationCallbackNames({
      imperativeQuery: false,
    });
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: expectedCallbacks,
      })
    );

    expect(expectedCallbacks).toHaveLength(42);
    expect(expectedCallbacks).not.toContain('query');
    expect(expectedCallbacks).not.toContain('infiniteQuery');
    expect(code).not.toContain('import * as allCallbacks');
    expect(code).not.toContain('import type * as allCallbacks');
    expect(code).toContain(
      `import { ${expectedCallbacks.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(code).toContain(
      [
        'const allCallbacks = {',
        ...expectedCallbacks.map((name, index) =>
          index < expectedCallbacks.length - 1 ? `    ${name},` : `    ${name}`
        ),
        '} as const;',
      ].join('\n')
    );
    expect(code).toContain('type AllCallbacks = typeof allCallbacks;');
  });

  it('emits named callback imports and const allCallbacks including query/infiniteQuery when callbacks:all and availableCallbacks includes all callbacks', () => {
    const expectedCallbacks = getOperationCallbackNames({
      imperativeQuery: true,
    });
    const codeWithExplicit = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: expectedCallbacks,
      })
    );

    expect(expectedCallbacks).toHaveLength(44);
    expect(expectedCallbacks).toContain('query');
    expect(expectedCallbacks).toContain('infiniteQuery');
    expect(codeWithExplicit).not.toContain('import * as allCallbacks');
    expect(codeWithExplicit).toContain(
      `import { ${expectedCallbacks.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(codeWithExplicit).toContain('const allCallbacks = {');
    expect(codeWithExplicit).toContain('    query,');
    expect(codeWithExplicit).toContain('    infiniteQuery,');
    expect(codeWithExplicit).toContain(
      'type AllCallbacks = typeof allCallbacks;'
    );
  });

  it('emits explicit import type and AllCallbacks object type without duplicate identifiers for subset callbacks and callbacks:none', () => {
    const callbacksWithoutImperative = getOperationCallbackNames({
      imperativeQuery: false,
    });
    const subset = ['useQuery', 'useMutation'];
    const remaining = callbacksWithoutImperative.filter(
      (name) => !subset.includes(name)
    );

    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: subset,
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: callbacksWithoutImperative,
      })
    );

    expect(subsetCode).not.toContain('import type * as allCallbacks');
    expect(subsetCode).toContain(
      `import type { ${remaining.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(subsetCode).toContain(
      'import { useQuery, useMutation } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(subsetCode).toContain('type AllCallbacks = {');
    expect(subsetCode).toContain('    useQuery: typeof useQuery;');
    expect(subsetCode).toContain('    useMutation: typeof useMutation;');
    expect(subsetCode).not.toContain('    query: typeof query;');
    expect(subsetCode).not.toContain(
      '    infiniteQuery: typeof infiniteQuery;'
    );

    const noneCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: callbacksWithoutImperative,
      })
    );

    expect(noneCode).not.toContain('import type * as allCallbacks');
    expect(noneCode).toContain(
      `import type { ${callbacksWithoutImperative.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(noneCode).toContain('type AllCallbacks = {');
    expect(noneCode).not.toContain('    query: typeof query;');
    expect(noneCode).not.toContain('    infiniteQuery: typeof infiniteQuery;');
  });

  it('emits Record<never, never> without callback imports when callbacks:none and availableCallbacks is empty', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: [],
      })
    );

    expect(code).not.toContain('@openapi-qraft/react/callbacks/index');
    expect(code).toContain('type AllCallbacks = Record<never, never>;');
  });

  it('emits explicit readonly callback type literals when isolatedDeclarations is true', () => {
    const subset = ['useQuery', 'useMutation'];
    const available = ['operationInvokeFn', 'useMutation', 'useQuery'];

    const allCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: available,
        isolatedDeclarations: true,
      })
    );

    expect(allCode).not.toContain('type AllCallbacks = typeof allCallbacks;');
    expect(allCode).toContain(
      [
        'type AllCallbacks = {',
        '    readonly operationInvokeFn: typeof operationInvokeFn;',
        '    readonly useMutation: typeof useMutation;',
        '    readonly useQuery: typeof useQuery;',
        '};',
      ].join('\n')
    );

    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: subset,
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: available,
        isolatedDeclarations: true,
      })
    );

    expect(subsetCode).not.toContain(
      'type DefaultCallbacks = typeof defaultCallbacks;'
    );
    expect(subsetCode).toContain(
      [
        'type DefaultCallbacks = {',
        '    readonly useQuery: typeof useQuery;',
        '    readonly useMutation: typeof useMutation;',
        '};',
      ].join('\n')
    );
    expect(subsetCode).toContain(
      [
        'type AllCallbacks = {',
        '    readonly operationInvokeFn: typeof operationInvokeFn;',
        '    readonly useMutation: typeof useMutation;',
        '    readonly useQuery: typeof useQuery;',
        '};',
      ].join('\n')
    );

    const noneCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: [],
        isolatedDeclarations: true,
      })
    );

    expect(noneCode).toContain('type DefaultCallbacks = {};');
    expect(noneCode).toContain('type AllCallbacks = Record<never, never>;');
  });

  it('deduplicates and canonically orders required defaultClientCallbacks missing from availableCallbacks', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['useMutation', 'useMutation', 'queryOptions'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['operationInvokeFn', 'useQuery'],
      })
    );

    expect(code).toContain(
      'import type { operationInvokeFn, useQuery } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(code).toContain(
      'import { useMutation, queryOptions } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(code).toContain(
      [
        'type AllCallbacks = {',
        '    operationInvokeFn: typeof operationInvokeFn;',
        '    queryOptions: typeof queryOptions;',
        '    useMutation: typeof useMutation;',
        '    useQuery: typeof useQuery;',
        '};',
      ].join('\n')
    );
  });

  it('emits const defaultCallbacks and const allCallbacks after all import declarations', () => {
    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['useQuery'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['useQuery', 'useMutation'],
      })
    );

    const lastSubsetImportIndex = subsetCode.lastIndexOf('\nimport ');
    const defaultCallbacksIndex = subsetCode.indexOf(
      'const defaultCallbacks = {'
    );
    expect(lastSubsetImportIndex).toBeGreaterThan(-1);
    expect(defaultCallbacksIndex).toBeGreaterThan(lastSubsetImportIndex);
    expect(subsetCode.indexOf('import { services }')).toBeLessThan(
      defaultCallbacksIndex
    );

    const allCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['useQuery', 'useMutation'],
      })
    );

    const lastAllImportIndex = allCode.lastIndexOf('\nimport ');
    const allCallbacksIndex = allCode.indexOf('const allCallbacks = {');
    expect(lastAllImportIndex).toBeGreaterThan(-1);
    expect(allCallbacksIndex).toBeGreaterThan(lastAllImportIndex);
    expect(allCode.indexOf('import { services }')).toBeLessThan(
      allCallbacksIndex
    );
  });
});
