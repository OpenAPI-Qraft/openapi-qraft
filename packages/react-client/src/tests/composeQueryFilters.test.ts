import { describe, expect, it } from 'vitest';
import { composeQueryFilters } from '../lib/composeQueryFilters.js';

describe('composeQueryFilters', () => {
  const predicate = (value: unknown): value is object =>
    typeof value === 'object';

  const schema = {
    url: '/files',
    method: 'get',
  } as const;

  it('should return filters with default base queryKey', () => {
    const result = composeQueryFilters(schema, undefined);

    expect(result).toEqual({
      queryKey: [schema, {}],
    });
  });

  it('should return filters with default queryKey and predicate', () => {
    const result = composeQueryFilters(schema, { predicate, infinite: false });

    expect(result).toEqual({
      queryKey: [{ ...schema, infinite: false }, {}],
      predicate,
    });
  });

  it('should return filters with predefined queryKey', () => {
    const queryKey = [
      {
        url: '/posts',
        method: 'get',
      },
      {},
    ];

    const result = composeQueryFilters(schema, {
      queryKey,
      predicate,
      infinite: false,
    });

    expect(result).toEqual({ queryKey, predicate });
  });

  it('should return filters with predefined parameters', () => {
    const parameters = {
      path: {
        id: 1,
      },
    };

    const result = composeQueryFilters(schema, {
      parameters,
      predicate,
      infinite: false,
    });

    expect(result).toEqual({
      queryKey: [{ ...schema, infinite: false }, parameters],
      predicate,
    });
  });

  it('should throw error if both queryKey and parameters are provided', () => {
    expect(() =>
      composeQueryFilters(schema, {
        infinite: false,
        queryKey: [schema, {}],
        parameters: {
          path: {
            id: 1,
          },
        },
      })
    ).toThrow(
      `'composeQueryFilters': 'queryKey' and 'parameters' cannot be used together`
    );
  });

  it('composes base queryKey when queryKey is explicitly undefined without mutating input', () => {
    const regularFilters = Object.freeze({
      queryKey: undefined,
      predicate,
      infinite: false,
    });
    const infiniteFilters = Object.freeze({
      queryKey: undefined,
      predicate,
      infinite: true,
    });

    expect(composeQueryFilters(schema, regularFilters)).toEqual({
      queryKey: [{ ...schema, infinite: false }, {}],
      predicate,
    });
    expect(composeQueryFilters(schema, infiniteFilters)).toEqual({
      queryKey: [{ ...schema, infinite: true }, {}],
      predicate,
    });
  });

  it('composes parameterized queryKey when queryKey is undefined and parameters are provided', () => {
    const parameters = {
      path: {
        id: 1,
      },
    };
    const regularFilters = Object.freeze({
      queryKey: undefined,
      parameters,
      predicate,
      infinite: false,
    });
    const infiniteFilters = Object.freeze({
      queryKey: undefined,
      parameters,
      predicate,
      infinite: true,
    });

    const regularResult = composeQueryFilters(schema, regularFilters);
    const infiniteResult = composeQueryFilters(schema, infiniteFilters);

    expect(regularResult).toEqual({
      queryKey: [{ ...schema, infinite: false }, parameters],
      predicate,
    });
    expect('parameters' in regularResult).toBe(false);

    expect(infiniteResult).toEqual({
      queryKey: [{ ...schema, infinite: true }, parameters],
      predicate,
    });
    expect('parameters' in infiniteResult).toBe(false);
  });

  it('preserves explicit queryKey when parameters is explicitly undefined without leaking parameters or infinite', () => {
    const queryKey = [
      {
        url: '/posts',
        method: 'get',
      },
      {},
    ];

    const result = composeQueryFilters(
      schema,
      Object.freeze({
        queryKey,
        parameters: undefined,
        predicate,
        infinite: false,
      })
    );

    expect(result).toEqual({ queryKey, predicate });
    expect('parameters' in result).toBe(false);
    expect('infinite' in result).toBe(false);
  });
});
