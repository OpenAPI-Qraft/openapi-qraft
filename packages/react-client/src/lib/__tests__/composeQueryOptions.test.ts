import type {
  OperationSchema,
  RequestFnInfo,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  QueryFunction,
  QueryFunctionContext,
  QueryKey,
  SkipToken,
  UseQueryOptions,
} from '@tanstack/react-query';
import type { ComposedQueryOptions } from '../composeQueryOptions.js';
import type { QueryMode } from '../qraftQueryFn.js';
import type {
  OperationParameters,
  ResolvedQueryKey,
} from '../resolveQueryOptions.js';
import { skipToken } from '@tanstack/react-query';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { composeQueryOptions } from '../composeQueryOptions.js';
import { infiniteQueryMode } from '../qraftInfiniteQueryFn.js';
import { qraftQueryFn, standardQueryMode } from '../qraftQueryFn.js';
import {
  assertExclusiveQueryFnOptions,
  resolveQueryFn,
  resolveQueryKey,
} from '../resolveQueryOptions.js';

describe('composeQueryOptions', () => {
  const schema = {
    url: '/users/{id}',
    method: 'get',
    security: ['bearerAuth'],
  } as const satisfies OperationSchema;

  const baseUrl = 'https://api.example.com';

  function createQueryContext(
    queryKey: unknown,
    overrides?: {
      meta?: Record<string, unknown>;
      pageParam?: unknown;
      signalGetter?: () => AbortSignal;
    }
  ): QueryFunctionContext<any> {
    const controller = new AbortController();
    const context = {
      queryKey,
      meta: overrides?.meta,
      pageParam: overrides?.pageParam,
      client: {} as QueryFunctionContext['client'],
    };

    return Object.defineProperty(context, 'signal', {
      enumerable: true,
      get: overrides?.signalGetter ?? (() => controller.signal),
    }) as QueryFunctionContext<any>;
  }

  it('composes queryKey and queryFn for non-infinite queries and preserves TanStack options', async () => {
    const responseData = { id: '42', name: 'Alice' };
    const requestFn = vi.fn(async () => ({
      data: responseData,
      response: new Response(),
    }));
    const parameters = { path: { id: '42' }, query: { expand: true } };
    const select = (data: unknown) => data;

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [parameters, { staleTime: 5000, select }],
      standardQueryMode
    );

    expect(result.queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
    expect(result.staleTime).toBe(5000);
    expect(result.select).toBe(select);
    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(typeof result.queryFn).toBe('function');

    const meta = { traceId: 'abc' };
    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    const data = await queryFn(createQueryContext(result.queryKey, { meta }));

    expect(data).toEqual(responseData);
    expect(requestFn).toHaveBeenCalledTimes(1);
    expect(requestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl,
        parameters,
        meta,
      })
    );
  });

  it('defaults parameters to empty object when omitted', () => {
    const requestFn = vi.fn(async () => ({
      data: [],
      response: new Response(),
    }));

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [],
      standardQueryMode
    );

    expect(result.queryKey).toEqual([{ ...schema, infinite: false }, {}]);
    expect(typeof result.queryFn).toBe('function');
  });

  it('composes infinite query options and merges pageParam into request parameters and body', async () => {
    const postSchema = {
      url: '/users/search',
      method: 'post',
    } as const satisfies OperationSchema;
    const requestFn = vi.fn(async () => ({
      data: { items: [] },
      response: new Response(),
    }));
    const parameters = {
      query: { limit: 10 },
      body: { filter: 'active' },
    };

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      postSchema,
      [parameters, { initialPageParam: { query: { cursor: 'p1' } } }],
      infiniteQueryMode
    );

    expect(result.queryKey).toEqual([
      { ...postSchema, infinite: true },
      parameters,
    ]);
    expect(result.initialPageParam).toEqual({ query: { cursor: 'p1' } });
    expect(typeof result.queryFn).toBe('function');

    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await queryFn(
      createQueryContext(result.queryKey, {
        pageParam: {
          query: { cursor: 'p2' },
          body: { offset: 20 },
        },
      })
    );

    expect(requestFn).toHaveBeenCalledWith(
      { ...postSchema, infinite: true },
      expect.objectContaining({
        baseUrl,
        parameters: {
          query: { limit: 10, cursor: 'p2' },
        },
        body: { filter: 'active', offset: 20 },
      })
    );
  });

  it('handles skipToken in options.queryFn for standard queries without leaking requestFn or baseUrl', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const parameters = { path: { id: '42' } };

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [
        parameters,
        {
          staleTime: 1000,
          queryFn: skipToken,
          baseUrl: 'https://override.example.com',
        },
      ],
      standardQueryMode
    );

    expect(result).toEqual({
      staleTime: 1000,
      queryKey: [{ ...schema, infinite: false }, parameters],
      queryFn: skipToken,
    });
    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(requestFn).not.toHaveBeenCalled();
  });

  it('handles skipToken in options.queryFn for infinite queries', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const parameters = { query: { cursor: 'p1' } };

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [parameters, { queryFn: skipToken, initialPageParam: undefined }],
      infiniteQueryMode
    );

    expect(result).toEqual({
      initialPageParam: undefined,
      queryKey: [{ ...schema, infinite: true }, parameters],
      queryFn: skipToken,
    });
    expect('initialPageParam' in result).toBe(true);
    expect(requestFn).not.toHaveBeenCalled();
  });

  it('handles conditional options.queryFn (undefined vs skipToken) for standard and infinite queries', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));
    const parameters = { path: { id: '42' } };

    const composeConditional = (enabled: boolean, mode: QueryMode) =>
      composeQueryOptions(
        { requestFn, baseUrl },
        schema,
        [parameters, { queryFn: enabled ? undefined : skipToken }],
        mode
      );

    const enabledStandard = composeConditional(true, standardQueryMode);
    expect(enabledStandard.queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
    expect(typeof enabledStandard.queryFn).toBe('function');
    const standardQueryFn = enabledStandard.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await expect(
      standardQueryFn(createQueryContext(enabledStandard.queryKey))
    ).resolves.toEqual({ ok: true });
    expect(requestFn).toHaveBeenCalledTimes(1);

    const disabledStandard = composeConditional(false, standardQueryMode);
    expect(disabledStandard).toEqual({
      queryKey: [{ ...schema, infinite: false }, parameters],
      queryFn: skipToken,
    });

    const enabledInfinite = composeConditional(true, infiniteQueryMode);
    expect(enabledInfinite.queryKey).toEqual([
      { ...schema, infinite: true },
      parameters,
    ]);
    expect(enabledInfinite.initialPageParam).toEqual({});
    expect(typeof enabledInfinite.queryFn).toBe('function');

    const disabledInfinite = composeConditional(false, infiniteQueryMode);
    expect(disabledInfinite).toEqual({
      initialPageParam: {},
      queryKey: [{ ...schema, infinite: true }, parameters],
      queryFn: skipToken,
    });
  });

  it('defaults initialPageParam to empty object in infinite mode only when key is omitted', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const getNextPageParam = () => undefined;

    const omittedWithOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [undefined, { getNextPageParam }],
      infiniteQueryMode
    );
    expect(omittedWithOptions).toEqual({
      initialPageParam: {},
      getNextPageParam,
      queryKey: [{ ...schema, infinite: true }, {}],
      queryFn: expect.any(Function),
    });

    const omittedWithoutOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [],
      infiniteQueryMode
    );
    expect(omittedWithoutOptions).toEqual({
      initialPageParam: {},
      queryKey: [{ ...schema, infinite: true }, {}],
      queryFn: expect.any(Function),
    });
    expect(omittedWithOptions.initialPageParam).not.toBe(
      omittedWithoutOptions.initialPageParam
    );

    const omittedWithSkipToken = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [undefined, { queryFn: skipToken, getNextPageParam }],
      infiniteQueryMode
    );
    expect(omittedWithSkipToken).toEqual({
      initialPageParam: {},
      getNextPageParam,
      queryKey: [{ ...schema, infinite: true }, {}],
      queryFn: skipToken,
    });

    const explicitUndefined = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [undefined, { initialPageParam: undefined, getNextPageParam }],
      infiniteQueryMode
    );
    expect('initialPageParam' in explicitUndefined).toBe(true);
    expect(explicitUndefined.initialPageParam).toBeUndefined();

    const nonInfiniteWithOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [undefined, { staleTime: 1000 }],
      standardQueryMode
    );
    expect('initialPageParam' in nonInfiniteWithOptions).toBe(false);

    const nonInfiniteWithoutOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [],
      standardQueryMode
    );
    expect('initialPageParam' in nonInfiniteWithoutOptions).toBe(false);
  });

  it('preserves an existing queryKey array passed as first argument', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));
    const existingQueryKey = [
      { ...schema, infinite: false },
      { path: { id: '99' } },
    ];

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [existingQueryKey],
      standardQueryMode
    );

    expect(result.queryKey).toBe(existingQueryKey);

    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await expect(queryFn(createQueryContext(result.queryKey))).resolves.toEqual(
      { ok: true }
    );
    expect(requestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl,
        parameters: { path: { id: '99' } },
      })
    );
  });

  it('overrides requestFn and baseUrl from options without leaking them into returned object', async () => {
    const clientRequestFn = vi.fn(async () => ({
      data: { source: 'client' },
      response: new Response(),
    }));
    const customRequestFn = vi.fn(async () => ({
      data: { source: 'custom' },
      response: new Response(),
    }));
    const customBaseUrl = 'https://override.example.com';

    const result = composeQueryOptions(
      { requestFn: clientRequestFn, baseUrl },
      schema,
      [
        { path: { id: '1' } },
        {
          requestFn: customRequestFn,
          baseUrl: customBaseUrl,
          retry: false,
        },
      ],
      standardQueryMode
    );

    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(result.retry).toBe(false);

    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await expect(queryFn(createQueryContext(result.queryKey))).resolves.toEqual(
      { source: 'custom' }
    );

    expect(clientRequestFn).not.toHaveBeenCalled();
    expect(customRequestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl: customBaseUrl,
        parameters: { path: { id: '1' } },
      })
    );
  });

  it('overrides only baseUrl (including empty string) while reusing qraftOptions.requestFn', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }, { baseUrl: '' }],
      standardQueryMode
    );

    expect('baseUrl' in result).toBe(false);

    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await queryFn(createQueryContext(result.queryKey));

    expect(requestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl: '',
      })
    );
  });

  it('uses custom options.queryFn instead of qraftOptions.requestFn', async () => {
    const requestFn = vi.fn(async () => ({
      data: { source: 'requestFn' },
      response: new Response(),
    }));
    const customQueryFn = vi.fn(async () => ({ source: 'queryFn' }));

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }, { queryFn: customQueryFn }],
      standardQueryMode
    );

    expect(result.queryFn).toBe(customQueryFn);
    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(requestFn).not.toHaveBeenCalled();
  });

  it('throws when both options.queryFn and options.requestFn are provided', () => {
    const customQueryFn = vi.fn(async () => ({}));
    const customRequestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));

    expect(() =>
      composeQueryOptions(
        { requestFn: customRequestFn, baseUrl },
        schema,
        [
          { path: { id: '1' } },
          { queryFn: customQueryFn, requestFn: customRequestFn },
        ],
        standardQueryMode
      )
    ).toThrow(/options\.queryFn and options\.requestFn are mutually exclusive/);

    expect(() =>
      composeQueryOptions(
        { requestFn: customRequestFn, baseUrl },
        schema,
        [
          { path: { id: '1' } },
          { queryFn: skipToken, requestFn: customRequestFn },
        ],
        standardQueryMode
      )
    ).toThrow(/options\.queryFn and options\.requestFn are mutually exclusive/);
  });

  it('rejects when requestFn resolves with error response or rejects', async () => {
    const apiError = { message: 'Not Found' };
    const errorResponseRequestFn = vi.fn(async () => ({
      error: apiError,
      response: new Response(null, { status: 404 }),
    }));

    const opts1 = composeQueryOptions(
      { requestFn: errorResponseRequestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }],
      standardQueryMode
    );
    const queryFn1 = opts1.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await expect(queryFn1(createQueryContext(opts1.queryKey))).rejects.toEqual(
      apiError
    );

    const networkError = new Error('Network failure');
    const rejectingRequestFn = vi.fn(async () => {
      throw networkError;
    });

    const opts2 = composeQueryOptions(
      { requestFn: rejectingRequestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }],
      standardQueryMode
    );
    const queryFn2 = opts2.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await expect(queryFn2(createQueryContext(opts2.queryKey))).rejects.toBe(
      networkError
    );
  });

  it('exposes AbortSignal lazily on requestInfo without reading context.signal eagerly', async () => {
    const controller = new AbortController();
    const signalGetter = vi.fn(() => controller.signal);
    let capturedRequestInfo: RequestFnInfo | undefined;

    const requestFn = vi.fn(async (_schema, requestInfo: RequestFnInfo) => {
      capturedRequestInfo = requestInfo;
      return { data: {}, response: new Response() };
    });

    const result = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }],
      standardQueryMode
    );

    const queryFn = result.queryFn as (
      ctx: QueryFunctionContext<any>
    ) => Promise<unknown>;
    await queryFn(createQueryContext(result.queryKey, { signalGetter }));

    expect(signalGetter).not.toHaveBeenCalled();
    expect(capturedRequestInfo?.signal).toBe(controller.signal);
    expect(signalGetter).toHaveBeenCalledTimes(1);
  });

  it('sets queryFn to undefined when neither queryFn nor requestFn is available', () => {
    const result = composeQueryOptions(
      undefined,
      schema,
      [{ path: { id: '1' } }],
      standardQueryMode
    );

    expect(result.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '1' } },
    ]);
    expect(result.queryFn).toBeUndefined();
  });

  it('narrows returned queryKey based on the infinite flag and constrains OperationParameters', () => {
    const validParams: OperationParameters = {
      path: { id: '1' },
      query: { expand: true },
      header: { 'x-request-id': 'abc' },
      body: { filter: 'active' },
    };

    const infiniteResult = composeQueryOptions(
      undefined,
      schema,
      [validParams],
      infiniteQueryMode
    );
    const standardResult = composeQueryOptions(
      undefined,
      schema,
      [validParams],
      standardQueryMode
    );
    const composeWithDynamicMode = (mode: QueryMode) =>
      composeQueryOptions(undefined, schema, [validParams], mode);

    expectTypeOf(infiniteResult).toEqualTypeOf<ComposedQueryOptions<true>>();
    expectTypeOf(infiniteResult.queryKey).toEqualTypeOf<
      ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(standardResult).toEqualTypeOf<ComposedQueryOptions<false>>();
    expectTypeOf(standardResult.queryKey).toEqualTypeOf<
      ServiceOperationQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(composeWithDynamicMode).returns.toEqualTypeOf<
      ComposedQueryOptions<boolean>
    >();
    expectTypeOf(
      composeWithDynamicMode
    ).returns.toEqualTypeOf<ComposedQueryOptions>();
    expectTypeOf(
      composeWithDynamicMode(standardQueryMode).queryKey
    ).toEqualTypeOf<
      | ServiceOperationQueryKey<OperationSchema, unknown>
      | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf<OperationParameters>().toEqualTypeOf<
      NonNullable<RequestFnInfo['parameters']> & {
        readonly body?: RequestFnInfo['body'];
      }
    >();

    const _assertTypeErrors = () => {
      composeQueryOptions(
        undefined,
        schema,
        // @ts-expect-error - arbitrary non-OpenAPI parameter keys are rejected
        [{ key: 'value' }],
        standardQueryMode
      );
      // @ts-expect-error - skipToken is not accepted as parameters
      composeQueryOptions(undefined, schema, [skipToken], standardQueryMode);
      // @ts-expect-error - skipToken is not accepted as parameters for infinite queries
      composeQueryOptions(undefined, schema, [skipToken], infiniteQueryMode);
    };
    void _assertTypeErrors;

    expect(infiniteResult.queryKey).toEqual([
      { ...schema, infinite: true },
      validParams,
    ]);
    expect(standardResult.queryKey).toEqual([
      { ...schema, infinite: false },
      validParams,
    ]);
  });
});

describe('resolveQueryKey', () => {
  const schema = {
    url: '/users/{id}',
    method: 'get',
  } as const satisfies OperationSchema;

  it('composes base query keys for standard and infinite queries', () => {
    expect(resolveQueryKey(schema, { path: { id: '1' } }, false)).toEqual([
      { ...schema, infinite: false },
      { path: { id: '1' } },
    ]);
    expect(resolveQueryKey(schema, { path: { id: '1' } }, true)).toEqual([
      { ...schema, infinite: true },
      { path: { id: '1' } },
    ]);
    expect(resolveQueryKey(schema, undefined, false)).toEqual([
      { ...schema, infinite: false },
      {},
    ]);
  });

  it('preserves a prebuilt queryKey array by reference', () => {
    const existingKey = [
      { ...schema, infinite: false },
      { path: { id: '42' } },
    ] as const;

    expect(resolveQueryKey(schema, existingKey, false)).toBe(existingKey);
  });

  it('narrows returned queryKey type for true, false, and boolean infinite flags', () => {
    const infiniteKey = resolveQueryKey(schema, { path: { id: '1' } }, true);
    const standardKey = resolveQueryKey(schema, { path: { id: '1' } }, false);
    const resolveWithDynamicInfinite = (infinite: boolean) =>
      resolveQueryKey(schema, { path: { id: '1' } }, infinite);

    expectTypeOf(infiniteKey).toEqualTypeOf<ResolvedQueryKey<true>>();
    expectTypeOf(infiniteKey).toEqualTypeOf<
      ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(standardKey).toEqualTypeOf<ResolvedQueryKey<false>>();
    expectTypeOf(standardKey).toEqualTypeOf<
      ServiceOperationQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(
      resolveWithDynamicInfinite
    ).returns.toEqualTypeOf<ResolvedQueryKey>();
    expectTypeOf(resolveWithDynamicInfinite).returns.toEqualTypeOf<
      | ServiceOperationQueryKey<OperationSchema, unknown>
      | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();

    const _assertTypeErrors = () => {
      // @ts-expect-error - skipToken is not accepted by resolveQueryKey
      resolveQueryKey(schema, skipToken, false);
      // @ts-expect-error - skipToken is not accepted by resolveQueryKey for infinite queries
      resolveQueryKey(schema, skipToken, true);
    };
    void _assertTypeErrors;
  });
});

describe('assertExclusiveQueryFnOptions', () => {
  const baseUrl = 'https://api.example.com';

  it('allows valid option combinations without throwing', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customQueryFn = vi.fn(async () => ({}));

    expect(() => assertExclusiveQueryFnOptions()).not.toThrow();
    expect(() => assertExclusiveQueryFnOptions(undefined)).not.toThrow();
    expect(() => assertExclusiveQueryFnOptions({})).not.toThrow();
    expect(() =>
      assertExclusiveQueryFnOptions({ queryFn: customQueryFn })
    ).not.toThrow();
    expect(() =>
      assertExclusiveQueryFnOptions({ queryFn: skipToken })
    ).not.toThrow();
    expect(() => assertExclusiveQueryFnOptions({ requestFn })).not.toThrow();
    expect(() =>
      assertExclusiveQueryFnOptions({ requestFn, baseUrl })
    ).not.toThrow();
    expect(() => assertExclusiveQueryFnOptions({ baseUrl })).not.toThrow();
  });

  it('throws when options.queryFn and options.requestFn are both provided', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customQueryFn = vi.fn(async () => ({}));

    expect(() =>
      assertExclusiveQueryFnOptions({ queryFn: customQueryFn, requestFn })
    ).toThrow(
      'assertExclusiveQueryFnOptions: options.queryFn and options.requestFn are mutually exclusive'
    );

    expect(() =>
      assertExclusiveQueryFnOptions({ queryFn: skipToken, requestFn })
    ).toThrow(
      'assertExclusiveQueryFnOptions: options.queryFn and options.requestFn are mutually exclusive'
    );
  });
});

describe('resolveQueryFn', () => {
  const baseUrl = 'https://api.example.com';

  it('returns custom queryFn or skipToken from options, or undefined when no requestFn exists', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customQueryFn = vi.fn(async () => ({}));

    expect(
      resolveQueryFn(
        { requestFn, baseUrl },
        { queryFn: customQueryFn },
        qraftQueryFn
      )
    ).toBe(customQueryFn);
    expect(
      resolveQueryFn(
        { requestFn, baseUrl },
        { queryFn: skipToken },
        qraftQueryFn
      )
    ).toBe(skipToken);
    expect(resolveQueryFn(undefined, undefined, qraftQueryFn)).toBeUndefined();
  });

  it('binds qraftQueryFn with client defaults when options are omitted', async () => {
    const requestFn = vi.fn(async () => ({
      data: { source: 'default' },
      response: new Response(),
    }));

    const boundFn = resolveQueryFn(
      { requestFn, baseUrl },
      undefined,
      qraftQueryFn
    );
    expect(typeof boundFn).toBe('function');

    const queryKey = [
      { url: '/users/{id}', method: 'get', infinite: false },
      { path: { id: '1' } },
    ];
    const controller = new AbortController();
    const data = await boundFn?.({
      queryKey,
      signal: controller.signal,
      meta: undefined,
      client: {} as QueryFunctionContext['client'],
    });

    expect(data).toEqual({ source: 'default' });
    expect(requestFn).toHaveBeenCalledWith(
      queryKey[0],
      expect.objectContaining({
        baseUrl,
        parameters: { path: { id: '1' } },
      })
    );
  });

  it('binds qraftQueryFn with overridden requestFn and baseUrl including empty string', async () => {
    const defaultRequestFn = vi.fn(async () => ({
      data: { source: 'default' },
      response: new Response(),
    }));
    const customRequestFn = vi.fn(async () => ({
      data: { source: 'custom' },
      response: new Response(),
    }));

    const boundFn = resolveQueryFn(
      { requestFn: defaultRequestFn, baseUrl },
      { requestFn: customRequestFn, baseUrl: '' },
      qraftQueryFn
    );
    expect(typeof boundFn).toBe('function');

    const queryKey = [
      { url: '/users/{id}', method: 'get', infinite: false },
      { path: { id: '1' } },
    ];
    const controller = new AbortController();
    const data = await boundFn?.({
      queryKey,
      signal: controller.signal,
      meta: undefined,
      client: {} as QueryFunctionContext['client'],
    });

    expect(data).toEqual({ source: 'custom' });
    expect(defaultRequestFn).not.toHaveBeenCalled();
    expect(customRequestFn).toHaveBeenCalledWith(
      queryKey[0],
      expect.objectContaining({
        baseUrl: '',
        parameters: { path: { id: '1' } },
      })
    );
  });

  it('omits SkipToken from return type unless options.queryFn can include SkipToken', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const qraftOptions = { requestFn, baseUrl };
    const typedQueryFn: QueryFunction<any, any> = async () => ({});
    const infiniteQueryFn = async (
      _context: QueryFunctionContext<QueryKey, { cursor: string }>
    ) => ({});
    const resolveFromUseQueryOptions = (options?: UseQueryOptions) =>
      resolveQueryFn(qraftOptions, { queryFn: options?.queryFn }, qraftQueryFn);

    expectTypeOf(
      resolveQueryFn(qraftOptions, undefined, qraftQueryFn)
    ).toEqualTypeOf<QueryFunction<any, any> | undefined>();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { requestFn, baseUrl: '' }, qraftQueryFn)
    ).toEqualTypeOf<QueryFunction<any, any> | undefined>();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: typedQueryFn }, qraftQueryFn)
    ).toEqualTypeOf<QueryFunction<any, any> | undefined>();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: infiniteQueryFn }, qraftQueryFn)
    ).toEqualTypeOf<
      typeof infiniteQueryFn | QueryFunction<any, any> | undefined
    >();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: skipToken }, qraftQueryFn)
    ).toEqualTypeOf<QueryFunction<any, any> | SkipToken | undefined>();
    const conditionalQueryFn = (enabled: boolean) =>
      resolveQueryFn(
        qraftOptions,
        {
          queryFn: enabled ? undefined : skipToken,
        },
        qraftQueryFn
      );

    expect(typeof conditionalQueryFn(true)).toBe('function');
    expect(conditionalQueryFn(false)).toBe(skipToken);
    expectTypeOf(conditionalQueryFn).returns.toEqualTypeOf<
      QueryFunction<any, any> | SkipToken | undefined
    >();
    expectTypeOf(resolveFromUseQueryOptions).returns.toEqualTypeOf<
      UseQueryOptions['queryFn'] | QueryFunction<any, any> | undefined
    >();
  });
});
