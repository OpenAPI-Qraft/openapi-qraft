import type { RequestFnInfo } from '../lib/requestFn.js';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { prepareRequestFnParameters } from '../lib/prepareRequestFnParameters.js';

describe('prepareRequestFnParameters', () => {
  it('separates JSON object body from parameters for non-infinite queries and ignores pageParam', () => {
    const jsonBody = { filter: 'active', tags: ['a', 'b'] };
    const result = prepareRequestFnParameters(
      {
        path: { id: '42' },
        query: { expand: true },
        header: { 'x-trace': '1' },
        body: jsonBody,
      },
      {
        query: { cursor: 'next' },
        body: { offset: 10 },
      },
      false
    );

    expect(result.parameters).toEqual({
      path: { id: '42' },
      query: { expand: true },
      header: { 'x-trace': '1' },
    });
    expect(result.parameters).not.toHaveProperty('body');
    expect(result.body).toEqual(jsonBody);
  });

  it('merges parameters at depth 2 and JSON body at depth 1 for infinite queries', () => {
    const result = prepareRequestFnParameters(
      {
        query: { limit: 10, sort: 'asc' },
        body: {
          filter: 'active',
          nested: { keep: false, fromBase: true },
        },
      },
      {
        query: { cursor: 'p2' },
        body: {
          offset: 20,
          nested: { fromPage: true },
        },
      },
      true
    );

    expect(result.parameters).toEqual({
      query: { limit: 10, sort: 'asc', cursor: 'p2' },
    });
    expect(result.parameters).not.toHaveProperty('body');
    expect(result.body).toEqual({
      filter: 'active',
      offset: 20,
      // Body merge uses depth 1, so nested objects are replaced instead of deep-merged.
      nested: { fromPage: true },
    });
  });

  it('preserves original JSON object or BodyInit body by reference when pageParam has no body', () => {
    const jsonBody = { filter: 'active' };
    const formDataBody = new FormData();
    formDataBody.append('field', 'value');

    for (const body of [jsonBody, 'raw-payload', formDataBody]) {
      const result = prepareRequestFnParameters(
        { query: { limit: 10 }, body },
        { query: { cursor: 'p2' } },
        true
      );

      expect(result.parameters).toEqual({
        query: { limit: 10, cursor: 'p2' },
      });
      expect(result.body).toBe(body);
    }
  });

  it('handles non-object queryParams and pageParam safely', () => {
    expect(prepareRequestFnParameters(undefined, undefined, false)).toEqual({
      parameters: {},
      body: undefined,
    });

    expect(prepareRequestFnParameters(null, null, false)).toEqual({
      parameters: {},
      body: undefined,
    });

    expect(
      prepareRequestFnParameters(undefined, { query: { page: 2 } }, true)
    ).toEqual({
      parameters: { query: { page: 2 } },
      body: undefined,
    });

    expect(
      prepareRequestFnParameters({ query: { limit: 5 } }, null, true)
    ).toEqual({
      parameters: { query: { limit: 5 } },
      body: undefined,
    });

    expect(prepareRequestFnParameters('invalid', 123, true)).toEqual({
      parameters: {},
      body: undefined,
    });
  });

  it('handles BodyInit, null, and undefined bodies for non-infinite queries', () => {
    const formData = new FormData();
    formData.append('name', 'Alice');
    const blob = new Blob(['hello'], { type: 'text/plain' });

    for (const body of ['plain text', formData, blob, null]) {
      expect(prepareRequestFnParameters({ body }, undefined, false)).toEqual({
        parameters: {},
        body,
      });
    }

    expect(
      prepareRequestFnParameters({ query: { page: 1 } }, undefined, false)
    ).toEqual({
      parameters: { query: { page: 1 } },
      body: undefined,
    });
  });

  it('returns RequestFnInfo parameters and body types assignable without casts', () => {
    expectTypeOf(prepareRequestFnParameters).returns.toEqualTypeOf<{
      parameters: RequestFnInfo['parameters'];
      body: RequestFnInfo['body'];
    }>();

    const result = prepareRequestFnParameters(
      { path: { id: '1' }, body: { title: 'hello' } },
      undefined,
      false
    );

    expectTypeOf(result.parameters).toEqualTypeOf<
      RequestFnInfo['parameters']
    >();
    expectTypeOf(result.body).toEqualTypeOf<RequestFnInfo['body']>();
    expectTypeOf(result.body).toEqualTypeOf<
      BodyInit | Record<string, unknown> | null | undefined
    >();

    const requestInfo: Omit<RequestFnInfo, 'signal'> = {
      parameters: result.parameters,
      body: result.body,
    };
    expect(requestInfo.body).toEqual({ title: 'hello' });
  });
});
