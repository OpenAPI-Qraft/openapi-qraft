import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from './assertQueryClient.js';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

/**
 * Calls a query client method with parameters and options,
 * and automatically composes the `QueryKey` based on the schema and parameters.
 */
export function callQueryClientMethodWithQueryKey<
  QFMethod extends QueryKeyMethods,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  queryClientMethod: QFMethod,
  schema: OperationSchema,
  infinite: boolean,
  args: [...Parameters<(typeof QueryClient.prototype)[QFMethod]>, QueryClient]
): ReturnType<(typeof QueryClient.prototype)[QFMethod]> {
  const queryClient = assertQueryClient(
    qraftOptions,
    infinite
      ? queryClientMethod.replace('Query', 'InfiniteQuery')
      : queryClientMethod
  );
  const parameters = args[0];

  const queryKey = Array.isArray(parameters)
    ? parameters
    : composeBaseQueryKey(schema, parameters, infinite);

  // @ts-expect-error - Too complex to type
  return queryClient[queryClientMethod](queryKey, ...args.slice(1));
}

type QueryKeyMethod<QFMethod extends keyof typeof QueryClient.prototype> =
  QFMethod;

type QueryKeyMethods =
  | QueryKeyMethod<'setQueryData'>
  | QueryKeyMethod<'getQueryData'>
  | QueryKeyMethod<'getQueryState'>
  | QueryKeyMethod<'setQueryDefaults'>
  | QueryKeyMethod<'getQueryDefaults'>;
