import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

type ComposedQueryFilters<
  Filters extends {
    infinite?: boolean;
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
 * @param defaultInfinite - Optional default `infinite` flag when omitted from `filters`.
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
  defaultInfinite?: boolean
): ComposedQueryFilters<Filters> {
  if (!filters) {
    return {
      queryKey: composeBaseQueryKey(
        schema,
        undefined,
        defaultInfinite as never
      ),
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
            Boolean(defaultInfinite ?? infinite)
          ),
  };
}
