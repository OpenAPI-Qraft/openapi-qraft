import type { MutationFunctionContext } from '@tanstack/react-query';
import type { ResolvedMutationKey } from '../composeMutationOptions.js';
import type { OperationSchema } from '../requestFn.js';
import { describe, expect, it, vi } from 'vitest';
import {
  composeMutationOptions,
  resolveMutationFn,
  resolveMutationKey,
} from '../composeMutationOptions.js';

describe('composeMutationOptions', () => {
  const schema = {
    url: '/users/{id}',
    method: 'post',
    security: ['bearerAuth'],
  } as const satisfies OperationSchema;

  const baseUrl = 'https://api.example.com';

  function createMutationContext(
    meta?: Record<string, unknown>
  ): MutationFunctionContext {
    return {
      client: {} as MutationFunctionContext['client'],
      meta,
    };
  }

  it('composes default mutationKey and mutationFn without predefined parameters', async () => {
    const responseData = { id: '1', updated: true };
    const requestFn = vi.fn(async () => ({
      data: responseData,
      response: new Response(),
    }));
    const onSuccess = vi.fn();

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, [
      undefined,
      { retry: 2, onSuccess },
    ]);

    expect(result.mutationKey).toEqual([
      { url: schema.url, method: schema.method },
      {},
    ]);
    expect(result.retry).toBe(2);
    expect(result.onSuccess).toBe(onSuccess);
    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(typeof result.mutationFn).toBe('function');

    const mutationFn = result.mutationFn as (
      variables: unknown,
      context?: MutationFunctionContext
    ) => Promise<unknown>;
    const meta = { source: 'test' };
    const data = await mutationFn(
      { path: { id: '1' }, query: { force: true }, body: { name: 'Bob' } },
      createMutationContext(meta)
    );

    expect(data).toEqual(responseData);
    expect(requestFn).toHaveBeenCalledWith(schema, {
      parameters: { path: { id: '1' }, query: { force: true } },
      baseUrl,
      body: { name: 'Bob' },
      meta,
    });
  });

  it('handles undefined mutation variables when parameters are not predefined', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, []);
    const mutationFn = result.mutationFn as (
      variables: unknown,
      context?: MutationFunctionContext
    ) => Promise<unknown>;

    await expect(mutationFn(undefined)).resolves.toEqual({ ok: true });
    expect(requestFn).toHaveBeenCalledWith(schema, {
      parameters: undefined,
      baseUrl,
      body: undefined,
      meta: undefined,
    });
  });

  it('composes mutationKey and mutationFn with predefined parameters and sends variables as body', async () => {
    const requestFn = vi.fn(async () => ({
      data: { saved: true },
      response: new Response(),
    }));
    const parameters = { path: { id: '42' } };

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, [
      parameters,
    ]);

    expect(result.mutationKey).toEqual([
      { url: schema.url, method: schema.method },
      parameters,
    ]);

    const mutationFn = result.mutationFn as (
      variables: unknown,
      context?: MutationFunctionContext
    ) => Promise<unknown>;
    const meta = { traceId: 'm-1' };
    const body = { name: 'Alice' };
    const data = await mutationFn(body, createMutationContext(meta));

    expect(data).toEqual({ saved: true });
    expect(requestFn).toHaveBeenCalledWith(schema, {
      parameters,
      baseUrl,
      body,
      meta,
    });
  });

  it('uses custom options.mutationKey when parameters are omitted', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customMutationKey = [
      { url: schema.url, method: schema.method },
      { path: { id: '7' } },
    ] as const;

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, [
      undefined,
      { mutationKey: customMutationKey as never },
    ]);

    expect(result.mutationKey).toBe(customMutationKey);
  });

  it('throws when both parameters and options.mutationKey are provided', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));

    expect(() =>
      composeMutationOptions({ requestFn, baseUrl }, schema, [
        { path: { id: '1' } },
        {
          mutationKey: [
            { url: schema.url, method: schema.method },
            { path: { id: '1' } },
          ],
        },
      ])
    ).toThrow(
      `'composeMutationOptions': parameters and 'options.mutationKey' cannot be used together`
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

    const result = composeMutationOptions(
      { requestFn: clientRequestFn, baseUrl },
      schema,
      [
        { path: { id: '5' } },
        {
          requestFn: customRequestFn,
          baseUrl: customBaseUrl,
          gcTime: 1000,
        },
      ]
    );

    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(result.gcTime).toBe(1000);

    const mutationFn = result.mutationFn as (
      variables: unknown
    ) => Promise<unknown>;
    await expect(mutationFn({ name: 'Test' })).resolves.toEqual({
      source: 'custom',
    });

    expect(clientRequestFn).not.toHaveBeenCalled();
    expect(customRequestFn).toHaveBeenCalledWith(schema, {
      parameters: { path: { id: '5' } },
      baseUrl: customBaseUrl,
      body: { name: 'Test' },
      meta: undefined,
    });
  });

  it('overrides only baseUrl (including empty string) while reusing qraftOptions.requestFn', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, [
      { path: { id: '5' } },
      { baseUrl: '' },
    ]);

    expect('baseUrl' in result).toBe(false);

    const mutationFn = result.mutationFn as (
      variables: unknown
    ) => Promise<unknown>;
    await mutationFn({ name: 'Test' });

    expect(requestFn).toHaveBeenCalledWith(schema, {
      parameters: { path: { id: '5' } },
      baseUrl: '',
      body: { name: 'Test' },
      meta: undefined,
    });
  });

  it('uses custom options.mutationFn instead of qraftOptions.requestFn', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customMutationFn = vi.fn(async () => ({ custom: true }));

    const result = composeMutationOptions({ requestFn, baseUrl }, schema, [
      { path: { id: '1' } },
      { mutationFn: customMutationFn },
    ]);

    expect(result.mutationFn).toBe(customMutationFn);
    expect('requestFn' in result).toBe(false);
    expect('baseUrl' in result).toBe(false);
    expect(requestFn).not.toHaveBeenCalled();
  });

  it('throws when both options.mutationFn and options.requestFn are provided', () => {
    const customMutationFn = vi.fn(async () => ({}));
    const customRequestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));

    expect(() =>
      composeMutationOptions({ requestFn: customRequestFn, baseUrl }, schema, [
        undefined,
        { mutationFn: customMutationFn, requestFn: customRequestFn },
      ])
    ).toThrow(
      'composeMutationOptions: options.mutationFn and options.requestFn are mutually exclusive'
    );
  });

  it('rejects when requestFn resolves with error response or rejects', async () => {
    const apiError = { message: 'Validation failed' };
    const errorResponseRequestFn = vi.fn(async () => ({
      error: apiError,
      response: new Response(null, { status: 422 }),
    }));

    const opts1 = composeMutationOptions(
      { requestFn: errorResponseRequestFn, baseUrl },
      schema,
      [{ path: { id: '1' } }]
    );
    const mutationFn1 = opts1.mutationFn as (
      variables: unknown
    ) => Promise<unknown>;
    await expect(mutationFn1({ name: 'Bad' })).rejects.toEqual(apiError);

    const networkError = new Error('Connection reset');
    const rejectingRequestFn = vi.fn(async () => {
      throw networkError;
    });

    const opts2 = composeMutationOptions(
      { requestFn: rejectingRequestFn, baseUrl },
      schema,
      []
    );
    const mutationFn2 = opts2.mutationFn as (
      variables: unknown
    ) => Promise<unknown>;
    await expect(mutationFn2({ body: { name: 'Bad' } })).rejects.toBe(
      networkError
    );
  });

  it('sets mutationFn to undefined when neither mutationFn nor requestFn is available', () => {
    const result = composeMutationOptions(undefined, schema, [
      { path: { id: '1' } },
    ]);

    expect(result.mutationKey).toEqual([
      { url: schema.url, method: schema.method },
      { path: { id: '1' } },
    ]);
    expect(result.mutationFn).toBeUndefined();
  });
});

describe('resolveMutationKey', () => {
  const schema = {
    url: '/users/{id}',
    method: 'post',
    security: ['bearerAuth'],
  } as const satisfies OperationSchema;

  it('composes a key from parameters or defaults to empty object when undefined', () => {
    expect(
      resolveMutationKey(
        schema,
        { path: { id: '42' } },
        undefined,
        'useMutation'
      )
    ).toEqual([
      { url: schema.url, method: schema.method },
      { path: { id: '42' } },
    ]);

    expect(
      resolveMutationKey(schema, undefined, undefined, 'composeMutationOptions')
    ).toEqual([{ url: schema.url, method: schema.method }, {}]);
  });

  it('returns explicit optionsMutationKey verbatim for 1-tuple and 2-tuple keys', () => {
    const singleTupleKey: ResolvedMutationKey = [
      { url: schema.url, method: schema.method },
    ];
    const paramsTupleKey: ResolvedMutationKey = [
      { url: schema.url, method: schema.method },
      { path: { id: '7' } },
    ];

    expect(
      resolveMutationKey(schema, undefined, singleTupleKey, 'useMutation')
    ).toBe(singleTupleKey);
    expect(
      resolveMutationKey(
        schema,
        undefined,
        paramsTupleKey,
        'composeMutationOptions'
      )
    ).toBe(paramsTupleKey);
  });

  it('throws with the caller name when object parameters (including empty {}) and optionsMutationKey are both passed', () => {
    const customMutationKey: ResolvedMutationKey = [
      { url: schema.url, method: schema.method },
      { path: { id: '1' } },
    ];

    expect(() =>
      resolveMutationKey(schema, {}, customMutationKey, 'useMutation')
    ).toThrow(
      `'useMutation': parameters and 'options.mutationKey' cannot be used together`
    );

    expect(() =>
      resolveMutationKey(
        schema,
        { path: { id: '1' } },
        customMutationKey,
        'composeMutationOptions'
      )
    ).toThrow(
      `'composeMutationOptions': parameters and 'options.mutationKey' cannot be used together`
    );
  });
});

describe('resolveMutationFn', () => {
  const schema = {
    url: '/users/{id}',
    method: 'post',
    security: ['bearerAuth'],
  } as const satisfies OperationSchema;

  const baseUrl = 'https://api.example.com';

  function createMutationContext(
    meta?: Record<string, unknown>
  ): MutationFunctionContext {
    return {
      client: {} as MutationFunctionContext['client'],
      meta,
    };
  }

  it('returns custom options.mutationFn or undefined when no requestFn is available', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const customMutationFn = vi.fn(async () => ({ custom: true }));

    expect(
      resolveMutationFn({ requestFn, baseUrl }, schema, undefined, {
        mutationFn: customMutationFn,
      })
    ).toBe(customMutationFn);
    expect(resolveMutationFn(undefined, schema, undefined)).toBeUndefined();
    expect(
      resolveMutationFn({}, schema, { path: { id: '1' } })
    ).toBeUndefined();
  });

  it('sends variables as body when parameters is truthy empty object {}, and extracts body when parameters is undefined', async () => {
    const requestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));

    const withEmptyParams = resolveMutationFn(
      { requestFn, baseUrl },
      schema,
      {}
    );
    expect(typeof withEmptyParams).toBe('function');

    await withEmptyParams?.(
      { body: { nested: true }, name: 'Alice' },
      createMutationContext({ source: 'empty-params' })
    );

    expect(requestFn).toHaveBeenNthCalledWith(1, schema, {
      parameters: {},
      baseUrl,
      body: { body: { nested: true }, name: 'Alice' },
      meta: { source: 'empty-params' },
    });

    const withoutParams = resolveMutationFn(
      { requestFn, baseUrl },
      schema,
      undefined
    );
    await withoutParams?.(
      { path: { id: '2' }, query: { draft: false }, body: { name: 'Bob' } },
      createMutationContext({ source: 'no-params' })
    );

    expect(requestFn).toHaveBeenNthCalledWith(2, schema, {
      parameters: { path: { id: '2' }, query: { draft: false } },
      baseUrl,
      body: { name: 'Bob' },
      meta: { source: 'no-params' },
    });
  });

  it('overrides requestFn and baseUrl (including empty string) from options', async () => {
    const defaultRequestFn = vi.fn(async () => ({
      data: { source: 'default' },
      response: new Response(),
    }));
    const customRequestFn = vi.fn(async () => ({
      data: { source: 'custom' },
      response: new Response(),
    }));

    const boundFn = resolveMutationFn(
      { requestFn: defaultRequestFn, baseUrl },
      schema,
      { path: { id: '5' } },
      { requestFn: customRequestFn, baseUrl: '' }
    );

    await expect(
      boundFn?.({ name: 'Override' }, createMutationContext())
    ).resolves.toEqual({ source: 'custom' });

    expect(defaultRequestFn).not.toHaveBeenCalled();
    expect(customRequestFn).toHaveBeenCalledWith(schema, {
      parameters: { path: { id: '5' } },
      baseUrl: '',
      body: { name: 'Override' },
      meta: undefined,
    });
  });
});
