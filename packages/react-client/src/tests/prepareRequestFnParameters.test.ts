import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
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

  it.each([
    { label: 'JSON object', createBody: () => ({ filter: 'active' }) },
    { label: 'string', createBody: () => 'raw-payload' },
    {
      label: 'FormData',
      createBody: () => {
        const formData = new FormData();
        formData.append('field', 'value');
        return formData;
      },
    },
  ])(
    'preserves original $label body by reference when pageParam has no body',
    ({ createBody }) => {
      const body = createBody();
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
  );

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

  it.each([
    { label: 'string', createBody: () => 'plain text' },
    {
      label: 'FormData',
      createBody: () => {
        const formData = new FormData();
        formData.append('name', 'Alice');
        return formData;
      },
    },
    {
      label: 'Blob',
      createBody: () => new Blob(['hello'], { type: 'text/plain' }),
    },
    { label: 'null', createBody: () => null },
  ])('handles $label body for non-infinite queries', ({ createBody }) => {
    const body = createBody();

    expect(prepareRequestFnParameters({ body }, undefined, false)).toEqual({
      parameters: {},
      body,
    });
  });

  it('returns undefined body when omitted for non-infinite queries', () => {
    const queryParams = { query: { page: 1 } };
    const result = prepareRequestFnParameters(queryParams, undefined, false);

    expect(result).toEqual({
      parameters: { query: { page: 1 } },
      body: undefined,
    });
    expect(result.parameters).toBe(queryParams);
  });

  it('avoids cloning when pageParam is absent, non-plain, or empty', () => {
    const queryParams = { query: { limit: 10 } };

    expect(
      prepareRequestFnParameters(queryParams, undefined, true).parameters
    ).toBe(queryParams);
    expect(prepareRequestFnParameters(queryParams, null, true).parameters).toBe(
      queryParams
    );
    expect(
      prepareRequestFnParameters(queryParams, ['page'], true).parameters
    ).toBe(queryParams);
    expect(
      prepareRequestFnParameters(queryParams, new URLSearchParams('p=2'), true)
        .parameters
    ).toBe(queryParams);
    expect(prepareRequestFnParameters(queryParams, {}, true).parameters).toBe(
      queryParams
    );
    expect(prepareRequestFnParameters(['invalid'], ['page'], true)).toEqual({
      parameters: {},
      body: undefined,
    });
    expect(
      prepareRequestFnParameters(new Date(), new FormData(), true)
    ).toEqual({
      parameters: {},
      body: undefined,
    });
  });

  it('reuses pageParam by reference when queryParams is absent or body-only', () => {
    const pageParam = { query: { cursor: 'p2' } };

    expect(
      prepareRequestFnParameters(undefined, pageParam, true).parameters
    ).toBe(pageParam);
    const fromBodyOnly = prepareRequestFnParameters(
      { body: { filter: 'active' } },
      pageParam,
      true
    );
    expect(fromBodyOnly.parameters).toBe(pageParam);
    expect(fromBodyOnly.body).toEqual({ filter: 'active' });

    const baseParams = { query: { limit: 10 } };
    const fromBodyOnlyPage = prepareRequestFnParameters(
      baseParams,
      { body: { offset: 20 } },
      true
    );
    expect(fromBodyOnlyPage.parameters).toBe(baseParams);
    expect(fromBodyOnlyPage.body).toEqual({ offset: 20 });

    expect(
      prepareRequestFnParameters({ body: { a: 1 } }, { body: { b: 2 } }, true)
    ).toEqual({
      parameters: {},
      body: { a: 1, b: 2 },
    });
  });

  it('preserves base parameter group when pageParam sets that group to undefined', () => {
    const query = { limit: 10 };
    const result = prepareRequestFnParameters(
      { query },
      { query: undefined, header: { 'x-page': '2' } },
      true
    );

    expect(result.parameters).toEqual({
      query: { limit: 10 },
      header: { 'x-page': '2' },
    });
    expect(result.parameters?.query).toBe(query);
  });

  it('preserves untouched parameter groups by reference while merging overlapping groups', () => {
    const path = { id: '42' };
    const queryParams = { path, query: { limit: 10, cursor: 'p1' } };
    const pageParam = { query: { cursor: 'p2', filter: 'active' } };

    const result = prepareRequestFnParameters(queryParams, pageParam, true);

    expect(result.parameters).toEqual({
      path: { id: '42' },
      query: { limit: 10, cursor: 'p2', filter: 'active' },
    });
    expect(result.parameters?.path).toBe(path);
    expect(queryParams.query).toEqual({ limit: 10, cursor: 'p1' });
  });

  it('preserves base body by reference when pageParam.body is undefined', () => {
    const jsonBody = { filter: 'active' };
    const formData = new FormData();
    formData.append('field', 'value');

    for (const body of [jsonBody, formData]) {
      const result = prepareRequestFnParameters(
        { query: { limit: 10 }, body },
        { query: { cursor: 'p2' }, body: undefined },
        true
      );
      expect(result.parameters).toEqual({ query: { limit: 10, cursor: 'p2' } });
      expect(result.parameters).not.toHaveProperty('body');
      expect(result.body).toBe(body);
    }
  });

  it.each([
    { label: 'string', createBody: () => 'next-page' },
    {
      label: 'FormData',
      createBody: () => {
        const formData = new FormData();
        formData.append('cursor', 'p2');
        return formData;
      },
    },
    { label: 'array', createBody: () => ['a', 'b'] },
    { label: 'null', createBody: () => null },
  ])(
    'overrides missing, plain-object, or non-plain base body with $label pageParam.body',
    ({ createBody }) => {
      const pageBody = createBody();

      expect(
        prepareRequestFnParameters(
          { query: { limit: 10 } },
          { query: { cursor: 'p2' }, body: pageBody },
          true
        ).body
      ).toBe(pageBody);
      expect(
        prepareRequestFnParameters(
          { query: { limit: 10 }, body: { filter: 'active' } },
          { query: { cursor: 'p2' }, body: pageBody },
          true
        ).body
      ).toBe(pageBody);
      expect(
        prepareRequestFnParameters(
          { query: { limit: 10 }, body: 'base-payload' },
          { query: { cursor: 'p2' }, body: pageBody },
          true
        ).body
      ).toBe(pageBody);
    }
  );

  it('overrides non-plain base body with plain object pageParam.body cleanly', () => {
    const pageBody = { cursor: 'p2' };

    expect(
      prepareRequestFnParameters(
        { query: { limit: 10 }, body: [1, 2] },
        { query: { page: 2 }, body: pageBody },
        true
      ).body
    ).toBe(pageBody);

    expect(
      prepareRequestFnParameters(
        { query: { limit: 10 }, body: new FormData() },
        { query: { page: 2 }, body: pageBody },
        true
      ).body
    ).toBe(pageBody);
  });

  it('strips explicit undefined body from parameters', () => {
    const nonInfinite = prepareRequestFnParameters(
      { query: { page: 1 }, body: undefined },
      undefined,
      false
    );
    expect(nonInfinite.parameters).toEqual({ query: { page: 1 } });
    expect(nonInfinite.parameters).not.toHaveProperty('body');
    expect(nonInfinite.body).toBeUndefined();

    const fromPageParam = prepareRequestFnParameters(
      undefined,
      { query: { page: 2 }, body: undefined },
      true
    );
    expect(fromPageParam.parameters).toEqual({ query: { page: 2 } });
    expect(fromPageParam.parameters).not.toHaveProperty('body');
    expect(fromPageParam.body).toBeUndefined();
  });

  it('supports null-prototype objects and preserves null parameter overrides', () => {
    const base = Object.create(null) as Record<string, unknown>;
    base.query = { limit: 10 };
    base.body = { filter: 'active' };

    const page = Object.create(null) as Record<string, unknown>;
    page.query = null;
    page.body = { offset: 20 };

    expect(prepareRequestFnParameters(base, page, true)).toEqual({
      parameters: { query: null },
      body: { filter: 'active', offset: 20 },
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
