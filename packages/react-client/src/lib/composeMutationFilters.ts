import type {
  OperationSchema,
  ServiceOperationMutationKey,
} from '@openapi-qraft/tanstack-query-react-types';
import { composeMutationKey } from './composeMutationKey.js';

type ComposedMutationFilters<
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
  const { mutationKey, parameters, ...filtersRest } = (filters ?? {}) as {
    mutationKey?: unknown;
    parameters?: unknown;
    [key: string]: unknown;
  };

  if (mutationKey !== undefined && parameters !== undefined) {
    throw new Error(
      `'composeMutationFilters': 'mutationKey' and 'parameters' cannot be used together`
    );
  }

  return {
    ...(mutationKey === undefined && parameters === undefined
      ? { exact: false }
      : undefined),
    ...filtersRest,
    mutationKey:
      mutationKey !== undefined
        ? mutationKey
        : composeMutationKey(schema, parameters),
  } as ComposedMutationFilters<Filters>;
}
