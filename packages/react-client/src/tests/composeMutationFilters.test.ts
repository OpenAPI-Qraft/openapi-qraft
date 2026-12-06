import { describe, expect, it } from 'vitest';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

describe('composeMutationFilters', () => {
  const predicate = (value: unknown): value is object =>
    typeof value === 'object';

  const schema = {
    url: '/files',
    method: 'post',
  } as const;

  it('should return filters with default mutationKey', () => {
    const result = composeMutationFilters(schema, undefined);

    expect(result).toEqual({
      exact: false,
      mutationKey: [schema, {}],
    });
  });

  it('should return filters with default mutationKey and predicate', () => {
    const result = composeMutationFilters(schema, { predicate });

    expect(result).toEqual({
      exact: false,
      mutationKey: [schema, {}],
      predicate,
    });
  });

  it('should return filters with predefined mutationKey', () => {
    const mutationKey = [
      {
        url: '/posts',
        method: 'post',
      },
      {},
    ];

    const result = composeMutationFilters(schema, { mutationKey, predicate });

    expect(result).toEqual({ mutationKey, predicate });
  });

  it('should return filters with predefined parameters', () => {
    const parameters = {
      path: {
        id: 1,
      },
    };

    const result = composeMutationFilters(schema, { parameters, predicate });

    expect(result).toEqual({ mutationKey: [schema, parameters], predicate });
  });

  it('should throw error if both mutationKey and parameters are provided', () => {
    expect(() =>
      composeMutationFilters(schema, {
        mutationKey: [schema, {}],
        parameters: {
          path: {
            id: 1,
          },
        },
      })
    ).toThrow(
      `'composeMutationFilters': 'mutationKey' and 'parameters' cannot be used together`
    );
  });

  it('composes default mutationKey when mutationKey is explicitly undefined without mutating input', () => {
    const filters = Object.freeze({
      mutationKey: undefined,
      predicate,
    });

    const result = composeMutationFilters(schema, filters);

    expect(result).toEqual({
      exact: false,
      mutationKey: [schema, {}],
      predicate,
    });
  });

  it('composes parameterized mutationKey when mutationKey is undefined and parameters are provided', () => {
    const parameters = {
      path: {
        id: 1,
      },
    };
    const filters = Object.freeze({
      mutationKey: undefined,
      parameters,
      predicate,
    });

    const result = composeMutationFilters(schema, filters);

    expect(result).toEqual({
      mutationKey: [schema, parameters],
      predicate,
    });
    expect('parameters' in result).toBe(false);
  });

  it('preserves explicit mutationKey when parameters is explicitly undefined without leaking parameters', () => {
    const mutationKey = [
      {
        url: '/posts',
        method: 'post',
      },
      {},
    ];

    const result = composeMutationFilters(
      schema,
      Object.freeze({
        mutationKey,
        parameters: undefined,
        predicate,
      })
    );

    expect(result).toEqual({ mutationKey, predicate });
    expect('parameters' in result).toBe(false);
  });
});
