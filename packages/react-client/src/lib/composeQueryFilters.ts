import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ComposedQueryFilters } from './composeBaseQueryFilters.js';
import { composeBaseQueryFilters } from './composeBaseQueryFilters.js';

/**
 * Replaces the `parameters` and `infinite` fields in the filters with a `queryKey` field based on the schema.
 * If no filters are provided, a `queryKey` will be composed from the schema's base query key.
 * @param schema - Operation schema used to construct the base query key.
 * @param filters - Optional query filters containing `infinite`, `parameters`, or `queryKey`.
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
  filters: Filters | undefined
): ComposedQueryFilters<Filters> {
  return composeBaseQueryFilters(
    schema,
    filters,
    filters ? Boolean(filters.infinite) : undefined
  );
}
