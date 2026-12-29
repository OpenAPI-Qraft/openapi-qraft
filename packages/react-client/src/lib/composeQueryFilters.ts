import type {
  OperationSchema,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

type ComposedQueryFilters<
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
 * Replaces the `parameters` field in the filters with a `queryKey` field based on the schema.
 * If no filters are provided, a `queryKey` will be composed from the schema's base query key.
 * @param schema - Operation schema used to construct the base query key.
 * @param filters - Optional query filters containing `parameters` or `queryKey`.
 * @param infiniteOverride - Optional `infinite` flag that overrides `filters.infinite` (and sets `infinite` on the base key when `filters` is omitted).
 * @returns Query filters with a resolved `queryKey`.
 * @throws Error when both `queryKey` and `parameters` are defined.
 */
export function composeQueryFilters<
  Filters extends {
    infinite?: boolean;
    parameters?: object;
  } & Record<string, unknown>,
>(
  schema: OperationSchema,
  filters: Filters | undefined,
  infiniteOverride?: boolean
): ComposedQueryFilters<Filters> {
  if (!filters) {
    return {
      queryKey: composeBaseQueryKey(schema, undefined, infiniteOverride),
    };
  }

  const { infinite, parameters, queryKey, ...filtersRest } = filters;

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
        : composeBaseQueryKey(
            schema,
            parameters,
            Boolean(infiniteOverride ?? infinite)
          ),
  };
}
