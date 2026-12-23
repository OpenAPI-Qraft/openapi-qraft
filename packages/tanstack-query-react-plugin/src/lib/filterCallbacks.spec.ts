import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { parseConfigToArgs } from '@qraft/plugin/lib/parseConfigToArgs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectGeneratedCallbackNames,
  parseFilterCallbacksOption,
  resolveFilteredCallbacks,
} from './filterCallbacks.js';

const createMockOperation = (
  method: ServiceOperation['method'],
  path: string
): ServiceOperation =>
  ({
    method,
    path,
    name: `${method}_${path}`,
  }) as ServiceOperation;

function parseArgsList(tokens: string[]): string[] {
  let acc: unknown;
  for (const token of tokens) {
    acc = parseFilterCallbacksOption(token, acc);
  }
  return Array.isArray(acc) ? (acc as string[]) : [];
}

describe('parseFilterCallbacksOption', () => {
  it('resets the default string and accumulates subsequent entries verbatim', () => {
    const first = parseFilterCallbacksOption('queryOptions', 'all');
    expect(first).toEqual(['queryOptions']);

    const second = parseFilterCallbacksOption('/files/** => useQuery', first);
    expect(second).toEqual(['queryOptions', '/files/** => useQuery']);
  });

  it('preserves colon-containing operation paths emitted by parseConfigToArgs from YAML mappings', () => {
    const yamlArgs = parseConfigToArgs({
      'filter-callbacks': {
        '/users/{id}:archive': ['queryOptions', 'infiniteQueryOptions'],
        'post /users/{id}:cancel': 'mutationOptions',
        '/v1/items:query': 'useQuery',
        '/v1/items:all': 'none',
        '/v1/items:none': 'queryOptions',
        '/v1/items:used': 'mutationOptions',
        '/files/**': [],
      },
    }).filter((arg) => arg !== '--filter-callbacks');

    expect(parseArgsList(yamlArgs)).toEqual([
      '/users/{id}:archive => queryOptions,infiniteQueryOptions',
      'post /users/{id}:cancel => mutationOptions',
      '/v1/items:query => useQuery',
      '/v1/items:all => none',
      '/v1/items:none => queryOptions',
      '/v1/items:used => mutationOptions',
      '/files/** => ',
    ]);

    const mixedYamlArgs = parseConfigToArgs({
      'filter-callbacks': [
        'none',
        {
          '/v1/items:query': 'useQuery',
          '/files/**': ['queryOptions', 'infiniteQueryOptions'],
        },
      ],
    }).filter((arg) => arg !== '--filter-callbacks');

    expect(parseArgsList(mixedYamlArgs)).toEqual([
      'none',
      '/v1/items:query => useQuery',
      '/files/** => queryOptions,infiniteQueryOptions',
    ]);
  });

  it('does not implicitly merge separate CLI tokens', () => {
    expect(parseArgsList(['/files/**', 'queryOptions'])).toEqual([
      '/files/**',
      'queryOptions',
    ]);

    expect(parseArgsList(['/files/** => queryOptions', 'useMutation'])).toEqual(
      ['/files/** => queryOptions', 'useMutation']
    );

    expect(
      parseArgsList(['/files/**:queryOptions', 'useMutation', 'used'])
    ).toEqual(['/files/**:queryOptions', 'useMutation', 'used']);
  });
});

describe('resolveFilteredCallbacks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const defaultClientFns: Array<[string, { callbacks: string[] }]> = [
    ['createAPIClient', { callbacks: ['all'] }],
  ];
  const getFilesOp = createMockOperation('get', '/files');
  const postFilesOp = createMockOperation('post', '/files');
  const getUsersOp = createMockOperation('get', '/users');
  const postArchiveUserOp = createMockOperation('post', '/users/{id}:archive');
  const getInternalOp = createMockOperation('get', '/internal/health');

  it('returns undefined when filterCallbacks is undefined, empty array, or "all"', () => {
    expect(
      resolveFilteredCallbacks({
        filterCallbacks: undefined,
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toBeUndefined();

    expect(
      resolveFilteredCallbacks({
        filterCallbacks: [],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toBeUndefined();

    expect(
      resolveFilteredCallbacks({
        filterCallbacks: 'all',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toBeUndefined();

    expect(
      resolveFilteredCallbacks({
        filterCallbacks: ['all'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toBeUndefined();
  });

  it('returns empty set for "none" when no client explicitly requires callbacks', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'none',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(resolver?.(getFilesOp)).toEqual(new Set());
  });

  it('resolves "used" as union of callbacks across client functions including operationInvokeFn', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [
        ['createQueryClient', { callbacks: ['queryOptions', 'useQuery'] }],
        [
          'createMutationClient',
          { callbacks: ['useMutation', 'queryOptions', 'operationInvokeFn'] },
        ],
        ['createUtilityClient', { callbacks: ['none'] }],
      ],
      operations: [],
    });

    expect(resolver?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'useQuery', 'useMutation', 'operationInvokeFn'])
    );
  });

  it('returns undefined for "used" when any client uses "all"', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [
        ['createQueryClient', { callbacks: ['queryOptions'] }],
        ['createFullClient', { callbacks: ['all'] }],
      ],
      operations: [],
    });

    expect(resolver).toBeUndefined();
  });

  it('returns empty set for "used" when all clients use "none"', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [['createUtilityClient', { callbacks: ['none'] }]],
      operations: [],
    });

    expect(resolver?.(getFilesOp)).toEqual(new Set());
  });

  it('supports explicit comma-separated and variadic callback names including operationInvokeFn', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: [
        'queryOptions,infiniteQueryOptions',
        'mutationOptions',
        'operationInvokeFn',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(resolver?.(getFilesOp)).toEqual(
      new Set([
        'queryOptions',
        'infiniteQueryOptions',
        'mutationOptions',
        'operationInvokeFn',
      ])
    );
  });

  it('supports glob patterns, brace expansions, and negations', () => {
    const extglobOnly = resolveFilteredCallbacks({
      filterCallbacks: '@(queryOptions|mutationOptions)',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(extglobOnly?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'mutationOptions'])
    );
    const optionsOnly = resolveFilteredCallbacks({
      filterCallbacks: '*Options',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(optionsOnly?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'infiniteQueryOptions', 'mutationOptions'])
    );

    const braceExpanded = resolveFilteredCallbacks({
      filterCallbacks: 'use{Query,Mutation}',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(braceExpanded?.(getFilesOp)).toEqual(
      new Set(['useQuery', 'useMutation'])
    );

    const nestedBraceExpanded = resolveFilteredCallbacks({
      filterCallbacks: 'use{Suspense{Query,InfiniteQuery},Mutation}',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(nestedBraceExpanded?.(getFilesOp)).toEqual(
      new Set(['useSuspenseQuery', 'useSuspenseInfiniteQuery', 'useMutation'])
    );

    const withoutUseHooks = resolveFilteredCallbacks({
      filterCallbacks: '!use*',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(withoutUseHooks?.(getFilesOp)?.has('useQuery')).toBe(false);
    expect(withoutUseHooks?.(getFilesOp)?.has('useMutation')).toBe(false);
    expect(withoutUseHooks?.(getFilesOp)?.has('queryOptions')).toBe(true);
    expect(withoutUseHooks?.(getFilesOp)?.has('operationInvokeFn')).toBe(true);

    const starMinusUseAndInvoke = resolveFilteredCallbacks({
      filterCallbacks: '*,!use*,!operationInvokeFn',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(starMinusUseAndInvoke?.(getFilesOp)?.has('useQuery')).toBe(false);
    expect(starMinusUseAndInvoke?.(getFilesOp)?.has('operationInvokeFn')).toBe(
      false
    );
    expect(starMinusUseAndInvoke?.(getFilesOp)?.has('queryOptions')).toBe(true);

    const allExceptUseQuery = resolveFilteredCallbacks({
      filterCallbacks: ['all', '!useQuery'],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(allExceptUseQuery?.(getFilesOp)?.has('useQuery')).toBe(false);
    expect(allExceptUseQuery?.(getFilesOp)?.has('useMutation')).toBe(true);
    expect(allExceptUseQuery?.(getFilesOp)?.has('queryOptions')).toBe(true);
  });

  it('handles imperativeQuery=false for explicit, glob, and negated patterns', () => {
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'query',
        imperativeQuery: false,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toThrow(/requires @tanstack\/react-query >= 5\.108\.1/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: '{query,infiniteQuery}',
        imperativeQuery: false,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [],
      })
    ).toThrow(/only matches callbacks requiring @tanstack\/react-query/);

    const negatedImperative = resolveFilteredCallbacks({
      filterCallbacks: ['!query', '!infinite*Query'],
      imperativeQuery: false,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [],
    });

    expect(negatedImperative?.(getFilesOp)?.has('query')).toBe(false);
    expect(negatedImperative?.(getFilesOp)?.has('infiniteQuery')).toBe(false);
    expect(negatedImperative?.(getFilesOp)?.has('useQuery')).toBe(true);
  });

  it('supports per-operation rules with method/path globs, colon paths, negations, braces, last-match-wins, and global fallbacks', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: [
        'used',
        '/files/** => queryOptions,infiniteQueryOptions',
        'post /files/** => mutationOptions',
        '/users/{id}:archive => mutationOptions',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [
        ['createClient', { callbacks: ['useQuery', 'queryOptions'] }],
      ],
      operations: [
        getFilesOp,
        postFilesOp,
        getUsersOp,
        postArchiveUserOp,
        getInternalOp,
      ],
    });
    expect(warnSpy).not.toHaveBeenCalled();

    expect(resolver?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'infiniteQueryOptions'])
    );
    expect(resolver?.(postFilesOp)).toEqual(new Set(['mutationOptions']));
    expect(resolver?.(getUsersOp)).toEqual(
      new Set(['useQuery', 'queryOptions'])
    );
    expect(resolver?.(postArchiveUserOp)).toEqual(new Set(['mutationOptions']));

    const lastMatchWins = resolveFilteredCallbacks({
      filterCallbacks: [
        'none',
        '/{files,users}/**:queryOptions',
        'post /files/**:all',
        '!/internal/**:none',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, postFilesOp, getUsersOp, getInternalOp],
    });

    expect(lastMatchWins?.(getFilesOp)).toEqual(new Set());
    expect(lastMatchWins?.(postFilesOp)).toEqual(new Set());
    expect(lastMatchWins?.(getInternalOp)).toEqual(new Set());

    const negatedPathAndAll = resolveFilteredCallbacks({
      filterCallbacks: [
        'none',
        '/{files,users}/**:queryOptions',
        'post /files/**:all',
        'get !/users/**,!/internal/**:queryOptions,useQuery',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, postFilesOp, getUsersOp, getInternalOp],
    });

    expect(negatedPathAndAll?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'useQuery'])
    );
    expect(negatedPathAndAll?.(postFilesOp)).toBeUndefined();
    expect(negatedPathAndAll?.(getUsersOp)).toEqual(new Set(['queryOptions']));
    expect(negatedPathAndAll?.(getInternalOp)).toEqual(new Set());

    const methodNegatedAndNestedBrace = resolveFilteredCallbacks({
      filterCallbacks: [
        'none',
        '/{files,{users,internal}}/** => queryOptions',
        'post !/internal/** => mutationOptions',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, postFilesOp, getUsersOp, getInternalOp],
    });

    expect(methodNegatedAndNestedBrace?.(getFilesOp)).toEqual(
      new Set(['queryOptions'])
    );
    expect(methodNegatedAndNestedBrace?.(getUsersOp)).toEqual(
      new Set(['queryOptions'])
    );
    expect(methodNegatedAndNestedBrace?.(getInternalOp)).toEqual(
      new Set(['queryOptions'])
    );
    expect(methodNegatedAndNestedBrace?.(postFilesOp)).toEqual(
      new Set(['mutationOptions'])
    );
  });

  it('supports => syntax with colon paths without warnings, legacy single-colon without warnings, and legacy multi-colon with => suggestion warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const getItemsQueryOp = createMockOperation('get', '/v1/items:query');
    const postItemsQueryOp = createMockOperation('post', '/v1/items:query');

    const arrowResolver = resolveFilteredCallbacks({
      filterCallbacks: [
        '/v1/items:query => useQuery',
        'post /v1/items:query => mutationOptions',
        '/users/{id}:archive => queryOptions',
        '/files/**:queryOptions',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [
        getItemsQueryOp,
        postItemsQueryOp,
        postArchiveUserOp,
        getFilesOp,
      ],
    });

    expect(arrowResolver?.(getItemsQueryOp)).toEqual(new Set(['useQuery']));
    expect(arrowResolver?.(postItemsQueryOp)).toEqual(
      new Set(['mutationOptions'])
    );
    expect(arrowResolver?.(postArchiveUserOp)).toEqual(
      new Set(['queryOptions'])
    );
    expect(arrowResolver?.(getFilesOp)).toEqual(new Set(['queryOptions']));
    expect(warnSpy).not.toHaveBeenCalled();

    const legacyMultiColonResolver = resolveFilteredCallbacks({
      filterCallbacks: [
        '/v1/items:query:useQuery',
        '/users/{id}:archive:mutationOptions',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getItemsQueryOp, postArchiveUserOp],
    });

    expect(legacyMultiColonResolver?.(getItemsQueryOp)).toEqual(
      new Set(['useQuery'])
    );
    expect(legacyMultiColonResolver?.(postArchiveUserOp)).toEqual(
      new Set(['mutationOptions'])
    );
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain('--filter-callbacks');
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
      '/v1/items:query => useQuery'
    );
    expect(String(warnSpy.mock.calls[1]?.[0])).toContain(
      '/users/{id}:archive => mutationOptions'
    );
  });

  it('leaves unmatched operations unfiltered ("all") when no global fallback is given', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: ['/files/**:queryOptions'],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, getUsersOp],
    });

    expect(resolver?.(getFilesOp)).toEqual(new Set(['queryOptions']));
    expect(resolver?.(getUsersOp)).toBeUndefined();
  });

  it('throws on invalid combinations, empty/malformed inputs, unknown callbacks, and invalid negations', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const expectErrorCode = (fn: () => unknown, expectedCode: string) => {
      try {
        fn();
        expect.unreachable(`Expected error with code ${expectedCode}`);
      } catch (error) {
        expect(error).toMatchObject({ code: expectedCode });
      }
    };

    const invalidInputs: Array<string | string[]> = [
      '',
      '   ',
      [''],
      ',,,',
      ['queryOptions', ''],
      '/files/**:',
      '/files/**:,,,',
      '/files/** => ',
      '/files/** =>',
      ' => queryOptions',
      ' => ',
      'foo => queryOptions',
      '/files/** => queryOptions => extra',
      ':queryOptions',
      'foo:queryOptions',
      '/files/**',
      'invalid /files/**:queryOptions',
      'get/files/**:queryOptions',
      'post!/internal/** => queryOptions',
      '!!/internal/** => queryOptions',
      'get, /files/**:queryOptions',
      '/files/**,users:queryOptions',
      '!',
      '!!useQuery',
      '!all',
      '!none',
      '!used',
      ['used', 'queryOptions'],
      ['none', 'queryOptions'],
    ];

    for (const filterCallbacks of invalidInputs) {
      expectErrorCode(
        () =>
          resolveFilteredCallbacks({
            filterCallbacks,
            imperativeQuery: true,
            queryableWriteOperations: false,
            clientFns: defaultClientFns,
            operations: [],
          }),
        'ERR_INVALID_FILTER_CALLBACKS'
      );
    }

    for (const unknownPattern of [
      'unknownCallback',
      '!unknownCallback',
      'nonExistent*',
      '!nonExistent*',
      '*,!nonExistent*',
    ]) {
      expectErrorCode(
        () =>
          resolveFilteredCallbacks({
            filterCallbacks: unknownPattern,
            imperativeQuery: true,
            queryableWriteOperations: false,
            clientFns: defaultClientFns,
            operations: [],
          }),
        'ERR_UNKNOWN_CALLBACK'
      );
    }

    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('validates client callback conflicts accurately across global, per-operation, operationInvokeFn, queryableWriteOperations, and empty operations', () => {
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'queryOptions,infiniteQueryOptions',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useQuery'] }],
        ],
        operations: [],
      })
    ).toThrow(
      /Callback 'useQuery' in --create-api-client-fn 'createAPIClient' is excluded by --filter-callbacks/
    );

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'none',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['none', 'useQuery'] }]],
        operations: [],
      })
    ).toThrow(/Callback 'useQuery'/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'queryOptions',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['operationInvokeFn'] }]],
        operations: [],
      })
    ).toThrow(/Callback 'operationInvokeFn'/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['/**:!useQuery', '/files/**:queryOptions'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useQuery'] }],
        ],
        operations: [getFilesOp],
      })
    ).toThrow(/excluded by --filter-callbacks/);

    // Query callback only allowed on a POST operation when queryableWriteOperations is false -> conflict
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: [
          'get /**:queryOptions',
          'post /**:useQuery,useMutation',
        ],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['useQuery'] }]],
        operations: [getFilesOp, postFilesOp],
      })
    ).toThrow(/Callback 'useQuery'/);

    // Same rules succeed when queryableWriteOperations is true
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: [
          'get /**:queryOptions',
          'post /**:useQuery,useMutation',
        ],
        imperativeQuery: true,
        queryableWriteOperations: true,
        clientFns: [['createAPIClient', { callbacks: ['useQuery'] }]],
        operations: [getFilesOp, postFilesOp],
      })
    ).not.toThrow();

    // Empty operations still detect impossible per-operation configurations
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['none', '/files/**:queryOptions'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['useQuery'] }]],
        operations: [],
      })
    ).toThrow(/Callback 'useQuery'/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['/files/**:queryOptions'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['useQuery'] }]],
        operations: [],
      })
    ).not.toThrow();

    // Read-only operation set with mutation callback in clientFns: allowed with unfiltered fallback, rejected with 'none' fallback
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['get /**:queryOptions'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useMutation'] }],
        ],
        operations: [getFilesOp],
      })
    ).not.toThrow();

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['none', 'get /**:queryOptions'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useMutation'] }],
        ],
        operations: [getFilesOp],
      })
    ).toThrow(/Callback 'useMutation'/);
  });

  it('collects only callbacks emitted across generated operations', () => {
    const perOperationResolver = resolveFilteredCallbacks({
      filterCallbacks: [
        'none',
        'get /files/** => queryOptions',
        'post /files/** => mutationOptions',
      ],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, postFilesOp, getUsersOp],
    });

    expect(
      collectGeneratedCallbackNames({
        operations: [getFilesOp, postFilesOp, getUsersOp],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: perOperationResolver,
      })
    ).toEqual(['mutationOptions', 'queryOptions']);

    // Read-only operations omit mutation callbacks even without --filter-callbacks
    const readOnlyCallbacks = collectGeneratedCallbackNames({
      operations: [getFilesOp],
      imperativeQuery: false,
      queryableWriteOperations: false,
      resolveIncludedCallbacks: undefined,
    });
    expect(readOnlyCallbacks).toContain('operationInvokeFn');
    expect(readOnlyCallbacks).toContain('queryOptions');
    expect(readOnlyCallbacks).not.toContain('useMutation');
    expect(readOnlyCallbacks).not.toContain('mutationOptions');
    expect(readOnlyCallbacks).not.toContain('query');

    // --filter-callbacks none collects empty array
    const noneResolver = resolveFilteredCallbacks({
      filterCallbacks: ['none'],
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: defaultClientFns,
      operations: [getFilesOp, postFilesOp],
    });
    expect(
      collectGeneratedCallbackNames({
        operations: [getFilesOp, postFilesOp],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: noneResolver,
      })
    ).toEqual([]);

    // queryableWriteOperations includes query callbacks on write-only operations
    const queryableWriteCallbacks = collectGeneratedCallbackNames({
      operations: [postFilesOp],
      imperativeQuery: true,
      queryableWriteOperations: true,
      resolveIncludedCallbacks: undefined,
    });
    expect(queryableWriteCallbacks).toContain('queryOptions');
    expect(queryableWriteCallbacks).toContain('mutationOptions');

    // Empty operation lists emit no callbacks regardless of filter resolver
    expect(
      collectGeneratedCallbackNames({
        operations: [],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: undefined,
      })
    ).toEqual([]);
    expect(
      collectGeneratedCallbackNames({
        operations: [],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: noneResolver,
      })
    ).toEqual([]);
  });
});
