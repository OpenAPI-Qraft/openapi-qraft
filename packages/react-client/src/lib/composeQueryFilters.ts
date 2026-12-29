import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';
import { composeInfiniteQueryKey } from './composeInfiniteQueryKey.js';
import { composeQueryKey } from './composeQueryKey.js';

type ComposedQueryFilters<
  Filters extends {
    infinite: boolean;
    parameters?: object;
  } & Record<string, unknown>,
> =
  | {
      queryKey: [OperationSchema, undefined];
    }
  | (Omit<Filters, 'infinite' | 'parameters' | 'queryKey'> & {
      queryKey: unknown;
    });

/**
 * Replaces the `parameters` field in the filters with a `queryKey` field based on the schema.
 * If no filters are provided, a `queryKey` will be composed from the schema's base query key.
 * @param schema
 * @param filters
 * @returns Query filters with a resolved `queryKey`.
 * @throws Error when both `queryKey` and `parameters` are defined.
 */
export function composeQueryFilters<
  Filters extends {
    infinite: boolean;
    parameters?: object;
  } & Record<string, unknown>,
>(
  schema: OperationSchema,
  filters: Filters | undefined
): ComposedQueryFilters<Filters> {
  if (!filters) {
    return {
      queryKey: composeBaseQueryKey(schema, undefined, undefined),
    };
  }

  const { infinite, parameters, queryKey, ...filtersRest } = filters;

  if (queryKey !== undefined && parameters !== undefined) {
    throw new Error(
      `'composeQueryFilters': 'queryKey' and 'parameters' cannot be used together`
    );
  }

  if (queryKey !== undefined) {
    return {
      ...filtersRest,
      queryKey,
    };
  }

  return {
    ...filtersRest,
    queryKey: infinite
      ? composeInfiniteQueryKey(schema, parameters)
      : composeQueryKey(schema, parameters),
  };
}
