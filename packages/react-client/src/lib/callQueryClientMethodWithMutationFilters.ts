import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from './assertQueryClient.js';
import { composeMutationFilters } from './composeMutationFilters.js';

/**
 * Calls a query client method with mutation filters and options,
 * and automatically composes the `MutationKey` based on the schema and parameters.
 */
export function callQueryClientMethodWithMutationFilters<
  QFMethod extends QueryFilterMethods,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  queryFilterMethod: QFMethod,
  schema: OperationSchema,
  args: [...Parameters<(typeof QueryClient.prototype)[QFMethod]>, QueryClient]
): ReturnType<(typeof QueryClient.prototype)[QFMethod]> {
  const queryClient = assertQueryClient(qraftOptions, queryFilterMethod);
  const filters = args[0];

  // @ts-expect-error - Too complex to type
  return queryClient[queryFilterMethod](
    composeMutationFilters(schema, filters as never),
    // @ts-expect-error - Argument types are too complex
    ...args.slice(1, args.length)
  );
}

type QueryFiltersMethod<QFMethod extends keyof typeof QueryClient.prototype> =
  QFMethod;

type QueryFilterMethods = QueryFiltersMethod<'isMutating'>;
