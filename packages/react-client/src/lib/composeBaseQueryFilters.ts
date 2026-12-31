import type {
  OperationSchema,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

export type ComposedQueryFilters<
  Filters extends {
    infinite?: boolean;
    parameters?: object;
  } & Record<string, unknown>,
> =
  | {
      queryKey:
        | ServiceOperationQueryKey<OperationSchema, undefined>
        | ServiceOperationInfiniteQueryKey<OperationSchema, undefined>
        | [OperationSchema, undefined];
    }
  | (Omit<Filters, 'infinite' | 'parameters' | 'queryKey'> & {
      queryKey: unknown;
    });

/**
 * Replaces the `parameters` field in query filters with a `queryKey` composed from `schema` and `infinite`.
 * If no filters are provided, a `queryKey` is composed from the schema's base query key.
 * @param schema - Operation schema used to construct the base query key.
 * @param filters - Optional query filters containing `parameters` or `queryKey`.
 * @param infinite - Explicit `infinite` flag forwarded directly to `composeBaseQueryKey`.
 * @returns Query filters with a resolved `queryKey`.
 * @throws Error when both `queryKey` and `parameters` are defined.
 */
export function composeBaseQueryFilters<
  Filters extends {
    infinite?: boolean;
    parameters?: object;
  } & Record<string, unknown>,
>(
  schema: OperationSchema,
  filters: Filters | undefined,
  infinite: boolean | undefined
): ComposedQueryFilters<Filters> {
  if (!filters) {
    return {
      queryKey: composeBaseQueryKey(schema, undefined, infinite),
    };
  }

  const { infinite: _infinite, parameters, queryKey, ...filtersRest } = filters;

  if (queryKey !== undefined && parameters !== undefined) {
    throw new Error(
      `'composeQueryFilters': 'queryKey' and 'parameters' cannot be used together`
    );
  }

  return {
    ...filtersRest,
    queryKey:
      queryKey !== undefined
        ? queryKey
        : composeBaseQueryKey(schema, parameters, infinite),
  };
}
