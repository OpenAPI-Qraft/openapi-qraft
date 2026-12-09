import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { describe, expect, it } from 'vitest';
import {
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

describe('parseFilterCallbacksOption', () => {
  it('merges consecutive operation pattern and callback tokens from YAML config args', () => {
    let acc: unknown;
    acc = parseFilterCallbacksOption('/files/**', acc);
    acc = parseFilterCallbacksOption('queryOptions,infiniteQueryOptions', acc);
    acc = parseFilterCallbacksOption('post /**:mutationOptions', acc);

    expect(acc).toEqual([
      '/files/**:queryOptions,infiniteQueryOptions',
      'post /**:mutationOptions',
    ]);
  });

  it('does not merge non-path global tokens', () => {
    let acc: unknown;
    acc = parseFilterCallbacksOption('queryOptions', acc);
    acc = parseFilterCallbacksOption('useMutation', acc);

    expect(acc).toEqual(['queryOptions', 'useMutation']);
  });
});

describe('resolveFilteredCallbacks', () => {
  const defaultClientFns: Array<[string, { callbacks: string[] }]> = [
    ['createAPIClient', { callbacks: ['all'] }],
  ];
  const getFilesOp = createMockOperation('get', '/files');
  const postFilesOp = createMockOperation('post', '/files');
  const getUsersOp = createMockOperation('get', '/users');

  it('returns undefined when filterCallbacks is undefined, empty, or "all"', () => {
    expect(
      resolveFilteredCallbacks({
        filterCallbacks: undefined,
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toBeUndefined();

    expect(
      resolveFilteredCallbacks({
        filterCallbacks: 'all',
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toBeUndefined();

    expect(
      resolveFilteredCallbacks({
        filterCallbacks: ['all'],
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toBeUndefined();
  });

  it('returns empty set for "none" when no client explicitly requires callbacks', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'none',
      imperativeQuery: true,
      clientFns: defaultClientFns,
    });

    expect(resolver?.(getFilesOp)).toEqual(new Set());
  });

  it('resolves "used" as union of callbacks across client functions', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      clientFns: [
        ['createQueryClient', { callbacks: ['queryOptions', 'useQuery'] }],
        [
          'createMutationClient',
          { callbacks: ['useMutation', 'queryOptions'] },
        ],
        ['createUtilityClient', { callbacks: ['none'] }],
      ],
    });

    expect(resolver?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'useQuery', 'useMutation'])
    );
  });

  it('returns undefined for "used" when any client uses "all"', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      clientFns: [
        ['createQueryClient', { callbacks: ['queryOptions'] }],
        ['createFullClient', { callbacks: ['all'] }],
      ],
    });

    expect(resolver).toBeUndefined();
  });

  it('returns empty set for "used" when all clients use "none"', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: 'used',
      imperativeQuery: true,
      clientFns: [['createUtilityClient', { callbacks: ['none'] }]],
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
      clientFns: defaultClientFns,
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

  it('supports glob patterns and negations', () => {
    const optionsOnly = resolveFilteredCallbacks({
      filterCallbacks: '*Options',
      imperativeQuery: true,
      clientFns: defaultClientFns,
    });

    expect(optionsOnly?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'infiniteQueryOptions', 'mutationOptions'])
    );

    const withoutUseHooks = resolveFilteredCallbacks({
      filterCallbacks: '!use*',
      imperativeQuery: true,
      clientFns: defaultClientFns,
    });

    expect(withoutUseHooks?.(getFilesOp)?.has('useQuery')).toBe(false);
    expect(withoutUseHooks?.(getFilesOp)?.has('useMutation')).toBe(false);
    expect(withoutUseHooks?.(getFilesOp)?.has('queryOptions')).toBe(true);
    expect(withoutUseHooks?.(getFilesOp)?.has('operationInvokeFn')).toBe(true);

    const allExceptUseQuery = resolveFilteredCallbacks({
      filterCallbacks: ['all', '!useQuery'],
      imperativeQuery: true,
      clientFns: defaultClientFns,
    });

    expect(allExceptUseQuery?.(getFilesOp)?.has('useQuery')).toBe(false);
    expect(allExceptUseQuery?.(getFilesOp)?.has('useMutation')).toBe(true);
    expect(allExceptUseQuery?.(getFilesOp)?.has('queryOptions')).toBe(true);
  });

  it('supports per-operation rules with method and path globs and global fallback', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: [
        'used',
        '/files/**:queryOptions,infiniteQueryOptions',
        'post /files/**:mutationOptions',
      ],
      imperativeQuery: true,
      clientFns: [
        ['createClient', { callbacks: ['useQuery', 'queryOptions'] }],
      ],
      operations: [getFilesOp, postFilesOp, getUsersOp],
    });

    expect(resolver?.(getFilesOp)).toEqual(
      new Set(['queryOptions', 'infiniteQueryOptions'])
    );
    expect(resolver?.(postFilesOp)).toEqual(new Set(['mutationOptions']));
    expect(resolver?.(getUsersOp)).toEqual(
      new Set(['useQuery', 'queryOptions'])
    );
  });

  it('leaves unmatched operations unfiltered ("all") when no global fallback is given', () => {
    const resolver = resolveFilteredCallbacks({
      filterCallbacks: ['/files/**:queryOptions'],
      imperativeQuery: true,
      clientFns: defaultClientFns,
      operations: [getFilesOp, getUsersOp],
    });

    expect(resolver?.(getFilesOp)).toEqual(new Set(['queryOptions']));
    expect(resolver?.(getUsersOp)).toBeUndefined();
  });

  it('throws on invalid combinations, unknown callbacks, and unsupported imperativeQuery callbacks', () => {
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['used', 'queryOptions'],
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toThrow(/ERR_INVALID_FILTER_CALLBACKS|'used' cannot be combined/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['none', 'queryOptions'],
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toThrow(/'none' cannot be combined/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'unknownCallback',
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toThrow(/Unknown callback 'unknownCallback'/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'nonExistent*',
        imperativeQuery: true,
        clientFns: defaultClientFns,
      })
    ).toThrow(/did not match any available callbacks/);

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'query',
        imperativeQuery: false,
        clientFns: defaultClientFns,
      })
    ).toThrow(/requires @tanstack\/react-query >= 5\.108\.1/);
  });

  it('throws when --create-api-client-fn explicitly requests a callback excluded across all operations', () => {
    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: 'queryOptions,infiniteQueryOptions',
        imperativeQuery: true,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useQuery'] }],
        ],
      })
    ).toThrow(
      /Callback 'useQuery' in --create-api-client-fn 'createAPIClient' is excluded by --filter-callbacks/
    );

    expect(() =>
      resolveFilteredCallbacks({
        filterCallbacks: ['/**:!useQuery', '/files/**:queryOptions'],
        imperativeQuery: true,
        clientFns: [
          ['createAPIClient', { callbacks: ['queryOptions', 'useQuery'] }],
        ],
        operations: [getFilesOp],
      })
    ).toThrow(/excluded by --filter-callbacks/);
  });
});
