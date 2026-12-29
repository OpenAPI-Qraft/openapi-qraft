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

  it.each([
    { label: 'regular (infinite: false)', infinite: false },
    { label: 'infinite (infinite: true)', infinite: true },
  ])(
    'composes base queryKey for $label when queryKey is explicitly undefined without mutating input',
    ({ infinite }) => {
      const filters = Object.freeze({
        queryKey: undefined,
        predicate,
        infinite,
      });

      expect(composeQueryFilters(schema, filters)).toEqual({
        queryKey: [{ ...schema, infinite }, {}],
        predicate,
      });
    }
  );

  it.each([
    { label: 'regular (infinite: false)', infinite: false },
    { label: 'infinite (infinite: true)', infinite: true },
  ])(
    'composes parameterized queryKey for $label when queryKey is undefined and parameters are provided',
    ({ infinite }) => {
      const parameters = {
        path: {
          id: 1,
        },
      };
      const filters = Object.freeze({
        queryKey: undefined,
        parameters,
        predicate,
        infinite,
      });

      const result = composeQueryFilters(schema, filters);

      expect(result).toEqual({
        queryKey: [{ ...schema, infinite }, parameters],
        predicate,
      });
      expect('parameters' in result).toBe(false);
    }
  );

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

  it('applies infiniteOverride when filters are omitted and overrides filters.infinite when provided', () => {
    expect(composeQueryFilters(schema, undefined, false)).toEqual({
      queryKey: [{ ...schema, infinite: false }, {}],
    });
    expect(composeQueryFilters(schema, undefined, true)).toEqual({
      queryKey: [{ ...schema, infinite: true }, {}],
    });
    expect(
      composeQueryFilters(schema, { predicate, infinite: true }, false)
    ).toEqual({
      queryKey: [{ ...schema, infinite: false }, {}],
      predicate,
    });
    expect(
      composeQueryFilters(schema, { predicate, infinite: false }, true)
    ).toEqual({
      queryKey: [{ ...schema, infinite: true }, {}],
      predicate,
    });
  });
});
