import type {
  DeepReadonly,
  OperationError,
  OperationInfiniteData,
  PartialParameters,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationInfiniteQueryOptions,
  ServiceOperationQueryKey,
  ServiceOperationQueryOptions,
  ServiceOperationTaggedInfiniteQueryKey,
  ServiceOperationTaggedQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefinedInitialDataInfiniteOptions,
  DefinedInitialDataOptions,
  QueryFunction,
  QueryFunctionContext,
  QueryKey,
  SkipToken,
  UndefinedInitialDataInfiniteOptions,
  UndefinedInitialDataOptions,
  UnusedSkipTokenInfiniteOptions,
  UnusedSkipTokenOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import type {
  ComposedQueryOptions,
  OperationParameters,
  ResolvedQueryKey,
} from '../composeQueryOptions.js';
import type { OperationSchema, RequestFnInfo } from '../requestFn.js';
import {
  skipToken,
  useInfiniteQuery,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  assertExclusiveQueryFnOptions,
  composeQueryOptions,
  resolveQueryFn,
  resolveQueryKey,
} from '../composeQueryOptions.js';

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
      false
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
        body: undefined,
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
      false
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
      true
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
      false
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
      true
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

    const composeConditional = (enabled: boolean, infinite: boolean) =>
      composeQueryOptions(
        { requestFn, baseUrl },
        schema,
        [parameters, { queryFn: enabled ? undefined : skipToken }],
        infinite
      );

    const enabledStandard = composeConditional(true, false);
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

    const disabledStandard = composeConditional(false, false);
    expect(disabledStandard).toEqual({
      queryKey: [{ ...schema, infinite: false }, parameters],
      queryFn: skipToken,
    });

    const enabledInfinite = composeConditional(true, true);
    expect(enabledInfinite.queryKey).toEqual([
      { ...schema, infinite: true },
      parameters,
    ]);
    expect(enabledInfinite.initialPageParam).toEqual({});
    expect(typeof enabledInfinite.queryFn).toBe('function');

    const disabledInfinite = composeConditional(false, true);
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
      true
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
      true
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
      true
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
      true
    );
    expect('initialPageParam' in explicitUndefined).toBe(true);
    expect(explicitUndefined.initialPageParam).toBeUndefined();

    const nonInfiniteWithOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [undefined, { staleTime: 1000 }],
      false
    );
    expect('initialPageParam' in nonInfiniteWithOptions).toBe(false);

    const nonInfiniteWithoutOptions = composeQueryOptions(
      { requestFn, baseUrl },
      schema,
      [],
      false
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
      false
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
      false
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
      false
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
      false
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
        false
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
        false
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
      false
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
      false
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
      false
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
      false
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
      true
    );
    const standardResult = composeQueryOptions(
      undefined,
      schema,
      [validParams],
      false
    );
    const composeWithDynamicInfinite = (infinite: boolean) =>
      composeQueryOptions(undefined, schema, [validParams], infinite);

    expectTypeOf(infiniteResult).toEqualTypeOf<ComposedQueryOptions<true>>();
    expectTypeOf(infiniteResult.queryKey).toEqualTypeOf<
      ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(standardResult).toEqualTypeOf<ComposedQueryOptions<false>>();
    expectTypeOf(standardResult.queryKey).toEqualTypeOf<
      ServiceOperationQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf(composeWithDynamicInfinite).returns.toEqualTypeOf<
      ComposedQueryOptions<boolean>
    >();
    expectTypeOf(
      composeWithDynamicInfinite
    ).returns.toEqualTypeOf<ComposedQueryOptions>();
    expectTypeOf(composeWithDynamicInfinite(false).queryKey).toEqualTypeOf<
      | ServiceOperationQueryKey<OperationSchema, unknown>
      | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    >();
    expectTypeOf<OperationParameters>().toEqualTypeOf<
      NonNullable<RequestFnInfo['parameters']> & {
        readonly body?: RequestFnInfo['body'];
      }
    >();

    const _assertTypeErrors = () => {
      // @ts-expect-error - arbitrary non-OpenAPI parameter keys are rejected
      composeQueryOptions(undefined, schema, [{ key: 'value' }], false);
      // @ts-expect-error - skipToken is not accepted as parameters
      composeQueryOptions(undefined, schema, [skipToken], false);
      // @ts-expect-error - skipToken is not accepted as parameters for infinite queries
      composeQueryOptions(undefined, schema, [skipToken], true);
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
      resolveQueryFn({ requestFn, baseUrl }, { queryFn: customQueryFn })
    ).toBe(customQueryFn);
    expect(resolveQueryFn({ requestFn, baseUrl }, { queryFn: skipToken })).toBe(
      skipToken
    );
    expect(resolveQueryFn(undefined)).toBeUndefined();
  });

  it('binds qraftQueryFn with client defaults when options are omitted', async () => {
    const requestFn = vi.fn(async () => ({
      data: { source: 'default' },
      response: new Response(),
    }));

    const boundFn = resolveQueryFn({ requestFn, baseUrl });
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
      { requestFn: customRequestFn, baseUrl: '' }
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
      resolveQueryFn(qraftOptions, { queryFn: options?.queryFn });

    expectTypeOf(resolveQueryFn(qraftOptions)).toEqualTypeOf<
      QueryFunction<any, any> | undefined
    >();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { requestFn, baseUrl: '' })
    ).toEqualTypeOf<QueryFunction<any, any> | undefined>();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: typedQueryFn })
    ).toEqualTypeOf<QueryFunction<any, any> | undefined>();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: infiniteQueryFn })
    ).toEqualTypeOf<
      typeof infiniteQueryFn | QueryFunction<any, any> | undefined
    >();
    expectTypeOf(
      resolveQueryFn(qraftOptions, { queryFn: skipToken })
    ).toEqualTypeOf<QueryFunction<any, any> | SkipToken | undefined>();
    const conditionalQueryFn = (enabled: boolean) =>
      resolveQueryFn(qraftOptions, {
        queryFn: enabled ? undefined : skipToken,
      });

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

describe('ServiceOperationQueryOptions and ServiceOperationInfiniteQueryOptions skipToken contract', () => {
  it('accepts skipToken only in options.queryFn and rejects it in parameters and suspense hooks', () => {
    type UserSchema = { readonly url: '/users/{id}'; readonly method: 'get' };
    type UserParams = { readonly path: { readonly id: string } };
    type UserData = { readonly id: string; readonly name: string };
    type UserError = { readonly message: string };
    type UserOperationError = OperationError<UserError>;

    type UsersSchema = { readonly url: '/users'; readonly method: 'get' };
    type UsersParams = { readonly query?: { readonly cursor?: string } };
    type UsersPageData = { readonly items: readonly UserData[] };

    type TaggedUserKey = ServiceOperationTaggedQueryKey<
      UserSchema,
      UserParams,
      UserData,
      UserOperationError
    >;
    type TaggedUsersInfiniteKey = ServiceOperationTaggedInfiniteQueryKey<
      UsersSchema,
      UsersParams,
      UsersPageData,
      UserOperationError
    >;

    const _assertTypeContracts = (
      userOp: ServiceOperationQueryOptions<
        UserSchema,
        UserData,
        UserParams,
        UserError
      >,
      usersInfiniteOp: ServiceOperationInfiniteQueryOptions<
        UsersSchema,
        UsersPageData,
        UsersParams,
        UserError
      >,
      userRequiredInfiniteOp: ServiceOperationInfiniteQueryOptions<
        UserSchema,
        UserData,
        UserParams,
        UserError
      >,
      requestFn: (schema: any, info: any) => Promise<any>,
      condition: boolean
    ) => {
      const params: UserParams = { path: { id: '42' } };
      const userData: UserData = { id: '42', name: 'Alice' };
      const infiniteParams: UsersParams = { query: { cursor: 'p1' } };
      const usersPageData: UsersPageData = { items: [userData] };

      // 1. skipToken is rejected in the first (parameters) argument
      // @ts-expect-error - skipToken is not allowed as parameters on queryOptions
      userOp.queryOptions(skipToken);
      // @ts-expect-error - skipToken is not allowed as parameters on queryOptions even with options
      userOp.queryOptions(skipToken, { staleTime: 1000 });
      // @ts-expect-error - skipToken is not allowed as parameters on infiniteQueryOptions
      usersInfiniteOp.infiniteQueryOptions(skipToken, {
        initialPageParam: { query: { cursor: '1' } },
        getNextPageParam: () => undefined,
      });

      // 2. UnusedSkipToken vs DefinedInitialData overloads stay strict and work with useSuspense*
      const unusedSkipOpts = userOp.queryOptions(params);
      expectTypeOf(unusedSkipOpts).toEqualTypeOf<
        UnusedSkipTokenOptions<
          UserData,
          UserOperationError,
          UserData,
          TaggedUserKey
        >
      >();
      expectTypeOf(
        useSuspenseQuery(unusedSkipOpts).data
      ).toEqualTypeOf<UserData>();

      const definedOpts = userOp.queryOptions(params, {
        initialData: userData,
      });
      expectTypeOf(definedOpts).toEqualTypeOf<
        DefinedInitialDataOptions<
          UserData,
          UserOperationError,
          UserData,
          TaggedUserKey
        >
      >();
      expectTypeOf(
        useSuspenseQuery(definedOpts).data
      ).toEqualTypeOf<UserData>();

      // 3. queryOptions with queryFn: skipToken and conditional queryFn select UndefinedInitialDataOptions
      const skippedOpts = userOp.queryOptions(params, { queryFn: skipToken });
      expectTypeOf(skippedOpts).toEqualTypeOf<
        UndefinedInitialDataOptions<
          UserData,
          UserOperationError,
          UserData,
          TaggedUserKey
        >
      >();
      expectTypeOf(useQuery(skippedOpts).data).toEqualTypeOf<
        UserData | undefined
      >();
      // @ts-expect-error - skipToken queryOptions cannot be passed to useSuspenseQuery
      useSuspenseQuery(skippedOpts);

      const conditionalUndefinedOpts = userOp.queryOptions(params, {
        queryFn: condition ? undefined : skipToken,
      });
      expectTypeOf(conditionalUndefinedOpts).toEqualTypeOf<
        UndefinedInitialDataOptions<
          UserData,
          UserOperationError,
          UserData,
          TaggedUserKey
        >
      >();
      expectTypeOf(useQuery(conditionalUndefinedOpts).data).toEqualTypeOf<
        UserData | undefined
      >();
      // @ts-expect-error - conditional skipToken queryOptions cannot be passed to useSuspenseQuery
      useSuspenseQuery(conditionalUndefinedOpts);

      const conditionalCustomOpts = userOp.queryOptions(params, {
        queryFn: condition
          ? async ({ queryKey }) => {
              expectTypeOf(queryKey).toEqualTypeOf<TaggedUserKey>();
              return userData;
            }
          : skipToken,
        select: (data) => data.name,
      });
      expectTypeOf(useQuery(conditionalCustomOpts).data).toEqualTypeOf<
        string | undefined
      >();
      // @ts-expect-error - conditional custom/skipToken queryOptions cannot be passed to useSuspenseQuery
      useSuspenseQuery(conditionalCustomOpts);

      // initialData + queryFn: skipToken falls back to UndefinedInitialDataOptions (not DefinedInitialDataOptions)
      const initialDataWithSkipOpts = userOp.queryOptions(params, {
        initialData: userData,
        queryFn: skipToken,
      });
      expectTypeOf(initialDataWithSkipOpts).toEqualTypeOf<
        UndefinedInitialDataOptions<
          UserData,
          UserOperationError,
          UserData,
          TaggedUserKey
        >
      >();
      // @ts-expect-error - queryFn: skipToken with initialData is rejected by useSuspenseQuery
      useSuspenseQuery(initialDataWithSkipOpts);

      // 4. queryFn and requestFn / baseUrl remain mutually exclusive on queryOptions
      // @ts-expect-error - queryFn: skipToken and requestFn are mutually exclusive
      userOp.queryOptions(params, {
        queryFn: skipToken,
        requestFn,
      });
      // @ts-expect-error - queryFn: skipToken and baseUrl are mutually exclusive
      userOp.queryOptions(params, {
        queryFn: skipToken,
        baseUrl: 'https://api.example.com',
      });
      userOp.queryOptions(params, {
        // @ts-expect-error - conditional skipToken queryFn and requestFn are mutually exclusive
        queryFn: condition ? undefined : skipToken,
        requestFn,
      });
      userOp.queryOptions(params, {
        // @ts-expect-error - conditional skipToken queryFn and baseUrl are mutually exclusive
        queryFn: condition ? undefined : skipToken,
        baseUrl: 'https://api.example.com',
      });

      // 5. infiniteQueryOptions with queryFn: skipToken and conditional queryFn
      const unusedSkipInfiniteOpts = usersInfiniteOp.infiniteQueryOptions(
        infiniteParams,
        {
          getNextPageParam: () => undefined,
        }
      );
      expectTypeOf(unusedSkipInfiniteOpts).toEqualTypeOf<
        UnusedSkipTokenInfiniteOptions<
          UsersPageData,
          UserOperationError,
          OperationInfiniteData<UsersPageData, UsersParams>,
          TaggedUsersInfiniteKey,
          PartialParameters<DeepReadonly<UsersParams>>
        >
      >();
      expectTypeOf(
        useSuspenseInfiniteQuery(unusedSkipInfiniteOpts).data
      ).toEqualTypeOf<OperationInfiniteData<UsersPageData, UsersParams>>();

      const skippedInfiniteOpts = usersInfiniteOp.infiniteQueryOptions(
        infiniteParams,
        {
          queryFn: skipToken,
          getNextPageParam: () => undefined,
        }
      );
      expectTypeOf(skippedInfiniteOpts).toEqualTypeOf<
        UndefinedInitialDataInfiniteOptions<
          UsersPageData,
          UserOperationError,
          OperationInfiniteData<UsersPageData, UsersParams>,
          TaggedUsersInfiniteKey,
          PartialParameters<DeepReadonly<UsersParams>>
        >
      >();
      expectTypeOf(useInfiniteQuery(skippedInfiniteOpts).data).toEqualTypeOf<
        OperationInfiniteData<UsersPageData, UsersParams> | undefined
      >();
      // @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
      useSuspenseInfiniteQuery(skippedInfiniteOpts);

      const conditionalInfiniteUndefinedOpts =
        usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
          queryFn: condition ? undefined : skipToken,
          getNextPageParam: () => undefined,
        });
      expectTypeOf(conditionalInfiniteUndefinedOpts).toEqualTypeOf<
        UndefinedInitialDataInfiniteOptions<
          UsersPageData,
          UserOperationError,
          OperationInfiniteData<UsersPageData, UsersParams>,
          TaggedUsersInfiniteKey,
          PartialParameters<DeepReadonly<UsersParams>>
        >
      >();
      expectTypeOf(
        useInfiniteQuery(conditionalInfiniteUndefinedOpts).data
      ).toEqualTypeOf<
        OperationInfiniteData<UsersPageData, UsersParams> | undefined
      >();
      // @ts-expect-error - conditional skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
      useSuspenseInfiniteQuery(conditionalInfiniteUndefinedOpts);

      const conditionalInfiniteCustomOpts =
        usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
          queryFn: condition
            ? async ({ queryKey, pageParam }) => {
                expectTypeOf(queryKey).toEqualTypeOf<TaggedUsersInfiniteKey>();
                expectTypeOf(pageParam).toEqualTypeOf<
                  PartialParameters<DeepReadonly<UsersParams>>
                >();
                return usersPageData;
              }
            : skipToken,
          getNextPageParam: () => undefined,
          select: (data) => data.pages.length,
        });
      expectTypeOf(
        useInfiniteQuery(conditionalInfiniteCustomOpts).data
      ).toEqualTypeOf<number | undefined>();
      // @ts-expect-error - conditional custom/skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
      useSuspenseInfiniteQuery(conditionalInfiniteCustomOpts);

      const definedInfiniteOpts = usersInfiniteOp.infiniteQueryOptions(
        infiniteParams,
        {
          initialData: { pages: [usersPageData], pageParams: [{}] },
          getNextPageParam: () => undefined,
        }
      );
      expectTypeOf(definedInfiniteOpts).toMatchTypeOf<
        DefinedInitialDataInfiniteOptions<
          UsersPageData,
          UserOperationError,
          OperationInfiniteData<UsersPageData, UsersParams>,
          TaggedUsersInfiniteKey,
          PartialParameters<DeepReadonly<UsersParams>>
        >
      >();

      // initialPageParam remains required when parameters are required, even with queryFn: skipToken
      // @ts-expect-error - initialPageParam is required when parameters are required
      userRequiredInfiniteOp.infiniteQueryOptions(params, {
        queryFn: skipToken,
        getNextPageParam: () => undefined,
      });

      // Mutual exclusivity on infiniteQueryOptions
      // @ts-expect-error - queryFn: skipToken and requestFn are mutually exclusive on infiniteQueryOptions
      usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
        queryFn: skipToken,
        requestFn,
        getNextPageParam: () => undefined,
      });
      // @ts-expect-error - queryFn: skipToken and baseUrl are mutually exclusive on infiniteQueryOptions
      usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
        queryFn: skipToken,
        baseUrl: 'https://api.example.com',
        getNextPageParam: () => undefined,
      });
      usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
        // @ts-expect-error - conditional skipToken queryFn and requestFn are mutually exclusive on infiniteQueryOptions
        queryFn: condition ? undefined : skipToken,
        requestFn,
        getNextPageParam: () => undefined,
      });
      usersInfiniteOp.infiniteQueryOptions(infiniteParams, {
        // @ts-expect-error - conditional skipToken queryFn and baseUrl are mutually exclusive on infiniteQueryOptions
        queryFn: condition ? undefined : skipToken,
        baseUrl: 'https://api.example.com',
        getNextPageParam: () => undefined,
      });
    };

    expect(typeof _assertTypeContracts).toBe('function');
  });
});
