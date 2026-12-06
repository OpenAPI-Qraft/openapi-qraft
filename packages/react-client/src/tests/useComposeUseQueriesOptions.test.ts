import type { QueryFunctionContext, QueryKey } from '@tanstack/react-query';
import type { ResolvedQueryKey } from '../lib/composeQueryOptions.js';
import type { OperationSchema } from '../lib/requestFn.js';
import type { UseQueriesItemOptionsInput } from '../lib/useComposeUseQueriesOptions.js';
import { QueryClient, skipToken } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useComposeUseQueriesOptions } from '../lib/useComposeUseQueriesOptions.js';

describe('useComposeUseQueriesOptions', () => {
  const schema = {
    url: '/users/{id}',
    method: 'get',
  } as const satisfies OperationSchema;

  const baseUrl = 'https://api.example.com';

  function createQueryContext(
    queryKey: ResolvedQueryKey<false>,
    meta?: Record<string, unknown>
  ): QueryFunctionContext<ResolvedQueryKey<false>> {
    return {
      queryKey,
      meta,
      signal: new AbortController().signal,
      client: {} as QueryFunctionContext['client'],
    };
  }

  it('composes queryKey and memoized queryFn for parameters, prebuilt queryKey, and undefined parameters', async () => {
    const responseData = { id: '1', name: 'Alice' };
    const requestFn = vi.fn(async () => ({
      data: responseData,
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const prebuiltKey = [
      { ...schema, infinite: false },
      { path: { id: '2' } },
    ] as const satisfies QueryKey;
    const combine = vi.fn((results: unknown[]) => results);

    const initialQueries: UseQueriesItemOptionsInput[] = [
      { parameters: { path: { id: '1' } }, staleTime: 1000 },
      { queryKey: prebuiltKey },
      { parameters: undefined },
    ];

    const { result, rerender } = renderHook(
      ({
        queries,
        optionsExtra,
      }: {
        queries: UseQueriesItemOptionsInput[];
        optionsExtra?: { subscribed?: boolean };
      }) =>
        useComposeUseQueriesOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [{ queries, combine, ...optionsExtra }]
        ),
      {
        initialProps: {
          queries: initialQueries,
          optionsExtra: { subscribed: false },
        },
      }
    );

    const [composedOptions, resolvedQueryClient] = result.current;
    expect(resolvedQueryClient).toBe(queryClient);
    expect(composedOptions.combine).toBe(combine);
    expect(composedOptions.subscribed).toBe(false);
    expect(composedOptions.queries).toHaveLength(3);

    const [firstItem, secondItem, thirdItem] = composedOptions.queries;
    expect(firstItem.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '1' } },
    ]);
    expect(firstItem.staleTime).toBe(1000);
    expect('parameters' in firstItem).toBe(false);
    expect('requestFn' in firstItem).toBe(false);
    expect('baseUrl' in firstItem).toBe(false);

    expect(secondItem.queryKey).toBe(prebuiltKey);
    expect('parameters' in secondItem).toBe(false);

    expect(thirdItem.queryKey).toEqual([{ ...schema, infinite: false }, {}]);
    expect('parameters' in thirdItem).toBe(false);

    // All default items share the same memoized bound queryFn reference
    expect(typeof firstItem.queryFn).toBe('function');
    expect(secondItem.queryFn).toBe(firstItem.queryFn);
    expect(thirdItem.queryFn).toBe(firstItem.queryFn);

    const meta = { traceId: 'req-1' };
    const queryFn = firstItem.queryFn as (
      ctx: QueryFunctionContext<ResolvedQueryKey<false>>
    ) => Promise<unknown>;
    await expect(
      queryFn(createQueryContext(firstItem.queryKey, meta))
    ).resolves.toEqual(responseData);

    expect(requestFn).toHaveBeenCalledTimes(1);
    expect(requestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl,
        parameters: { path: { id: '1' } },
        body: undefined,
        meta,
      })
    );

    // Rerendering with the same queries array reference inside a new options wrapper preserves memoized queries
    rerender({
      queries: initialQueries,
      optionsExtra: { subscribed: true },
    });
    expect(result.current[0].subscribed).toBe(true);
    expect(result.current[0].queries).toBe(composedOptions.queries);

    // Rerendering with a new queries array updates keys while preserving the memoized default queryFn
    rerender({
      queries: [{ parameters: { path: { id: '3' } } }],
      optionsExtra: { subscribed: true },
    });
    expect(result.current[0].queries[0].queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '3' } },
    ]);
    expect(result.current[0].queries[0].queryFn).toBe(firstItem.queryFn);
  });

  it('supports skipToken and custom queryFn per entry and restores memoized default queryFn when toggled', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const customQueryFn = vi.fn(async () => ({ custom: true }));
    const parameters = { path: { id: '10' } };

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useComposeUseQueriesOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [
            {
              queries: [
                {
                  parameters,
                  queryFn: enabled ? undefined : skipToken,
                },
                {
                  parameters: { path: { id: '20' } },
                  queryFn: customQueryFn,
                },
              ],
            },
          ]
        ),
      { initialProps: { enabled: true } }
    );

    const [enabledOptions] = result.current;
    const defaultQueryFn = enabledOptions.queries[0].queryFn;
    expect(typeof defaultQueryFn).toBe('function');
    expect(enabledOptions.queries[0].queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
    expect(enabledOptions.queries[1].queryFn).toBe(customQueryFn);

    rerender({ enabled: false });
    const [skippedOptions] = result.current;
    expect(skippedOptions.queries[0].queryFn).toBe(skipToken);
    expect(skippedOptions.queries[0].queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
    expect(skippedOptions.queries[1].queryFn).toBe(customQueryFn);

    rerender({ enabled: true });
    const [restoredOptions] = result.current;
    expect(restoredOptions.queries[0].queryFn).toBe(defaultQueryFn);
  });

  it('supports per-query requestFn and baseUrl overrides without leaking Qraft fields and handles missing requestFn', async () => {
    const clientRequestFn = vi.fn(async () => ({
      data: { source: 'client' },
      response: new Response(),
    }));
    const customRequestFn = vi.fn(async () => ({
      data: { source: 'custom' },
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const parameters = { path: { id: '42' } };

    const { result } = renderHook(() =>
      useComposeUseQueriesOptions(
        { requestFn: clientRequestFn, baseUrl, queryClient },
        schema,
        [
          {
            queries: [
              {
                parameters,
                requestFn: customRequestFn,
                baseUrl: 'https://custom.example.com',
              },
              {
                parameters,
                baseUrl: '',
              },
              {
                parameters,
                queryFn: skipToken,
                baseUrl: 'https://ignored.example.com',
              },
              {
                parameters,
                requestFn: undefined,
                baseUrl: undefined,
              },
            ],
          },
        ]
      )
    );

    const [composedOptions] = result.current;
    const [
      customRequestItem,
      emptyBaseUrlItem,
      skippedWithBaseUrlItem,
      explicitUndefinedOverridesItem,
    ] = composedOptions.queries;

    for (const item of composedOptions.queries) {
      expect('requestFn' in item).toBe(false);
      expect('baseUrl' in item).toBe(false);
      expect('parameters' in item).toBe(false);
    }

    const customFn = customRequestItem.queryFn as (
      ctx: QueryFunctionContext<ResolvedQueryKey<false>>
    ) => Promise<unknown>;
    await expect(
      customFn(createQueryContext(customRequestItem.queryKey))
    ).resolves.toEqual({ source: 'custom' });
    expect(customRequestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl: 'https://custom.example.com',
        parameters,
      })
    );

    const emptyBaseUrlFn = emptyBaseUrlItem.queryFn as (
      ctx: QueryFunctionContext<ResolvedQueryKey<false>>
    ) => Promise<unknown>;
    await expect(
      emptyBaseUrlFn(createQueryContext(emptyBaseUrlItem.queryKey))
    ).resolves.toEqual({ source: 'client' });
    expect(clientRequestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl: '',
        parameters,
      })
    );

    expect(skippedWithBaseUrlItem.queryFn).toBe(skipToken);
    expect(typeof explicitUndefinedOverridesItem.queryFn).toBe('function');

    // Missing qraftOptions leaves queryFn and queryClient undefined
    const { result: missingQraftResult } = renderHook(() =>
      useComposeUseQueriesOptions(undefined, schema, [
        { queries: [{ parameters }] },
      ])
    );
    expect(missingQraftResult.current[1]).toBeUndefined();
    expect(missingQraftResult.current[0].queries[0].queryFn).toBeUndefined();
    expect(missingQraftResult.current[0].queries[0].queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
  });

  it('throws on mutually exclusive options per query entry while allowing queryKey with undefined parameters', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customQueryFn = vi.fn(async () => ({}));
    const queryClient = new QueryClient();
    const prebuiltKey = [
      { ...schema, infinite: false },
      { path: { id: '5' } },
    ] as const satisfies QueryKey;

    expect(() =>
      renderHook(() =>
        useComposeUseQueriesOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [
            {
              queries: [
                {
                  queryKey: prebuiltKey,
                  parameters: { path: { id: '5' } },
                },
              ],
            },
          ]
        )
      )
    ).toThrow(
      /options\.queryKey and options\.parameters are mutually exclusive/
    );

    const { result: validKeyResult } = renderHook(() =>
      useComposeUseQueriesOptions({ requestFn, baseUrl, queryClient }, schema, [
        {
          queries: [
            {
              queryKey: prebuiltKey,
              parameters: undefined,
            },
          ],
        },
      ])
    );
    expect(validKeyResult.current[0].queries[0].queryKey).toBe(prebuiltKey);
    expect('parameters' in validKeyResult.current[0].queries[0]).toBe(false);

    expect(() =>
      renderHook(() =>
        useComposeUseQueriesOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [
            {
              queries: [
                {
                  parameters: { path: { id: '5' } },
                  queryFn: customQueryFn,
                  requestFn,
                },
              ],
            },
          ]
        )
      )
    ).toThrow(/options\.queryFn and options\.requestFn are mutually exclusive/);

    expect(() =>
      renderHook(() =>
        useComposeUseQueriesOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [
            {
              queries: [
                {
                  parameters: { path: { id: '5' } },
                  queryFn: skipToken,
                  requestFn,
                },
              ],
            },
          ]
        )
      )
    ).toThrow(/options\.queryFn and options\.requestFn are mutually exclusive/);
  });
});
