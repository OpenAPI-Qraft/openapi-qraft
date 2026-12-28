import type { ServiceOperationMutationKey } from '@openapi-qraft/tanstack-query-react-types';
import type { OperationSchema } from './requestFn.js';
import { composeMutationKey } from './composeMutationKey.js';

export type ComposedMutationFilters<
  Filters extends object & {
    mutationKey?: unknown;
    parameters?: unknown;
  },
> =
  | {
      exact: boolean;
      mutationKey: ServiceOperationMutationKey<OperationSchema, undefined>;
    }
  | (Omit<Filters, 'mutationKey' | 'parameters'> & {
      exact?: boolean;
      mutationKey: unknown;
    });

/**
 * Replaces the `parameters` field in the filters with a `mutationKey` field based on the schema.
 * If no filters are provided, a `mutationKey` will be composed from the schema's base mutation key.
 * @param schema
 * @param filters
 * @returns Mutation filters with a resolved `mutationKey`.
 * @throws Error when both `mutationKey` and `parameters` are defined.
 */
export function composeMutationFilters<
  Filters extends object & {
    mutationKey?: unknown;
    parameters?: unknown;
  },
>(
  schema: OperationSchema,
  filters: Filters | undefined
): ComposedMutationFilters<Filters> {
  if (!filters) {
    return {
      exact: false,
      mutationKey: composeMutationKey(schema, undefined),
    };
  }

  const { mutationKey, parameters, ...filtersRest } = filters;

  if (mutationKey !== undefined && parameters !== undefined) {
    throw new Error(
      `'composeMutationFilters': 'mutationKey' and 'parameters' cannot be used together`
    );
  }

  if (mutationKey !== undefined) {
    return {
      ...filtersRest,
      mutationKey,
    };
  }

  if (parameters !== undefined) {
    return {
      ...filtersRest,
      mutationKey: composeMutationKey(schema, parameters),
    };
  }

  return {
    exact: false,
    ...filtersRest,
    mutationKey: composeMutationKey(schema, undefined),
  };
}
