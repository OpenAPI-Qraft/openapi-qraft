import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryKey } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type {
  ComposeQueryOptionsInput,
  OperationParameters,
} from './composeQueryOptions.js';
import { assertQueryClient } from './assertQueryClient.js';
import { composeQueryOptionsWithFn } from './composeQueryOptions.js';
import { qraftQueryFn } from './qraftQueryFn.js';

/**
 * Calls a query client fetch method with parameters and options,
 * and automatically composes the `QueryKey` based on the schema and parameters.
 * @returns Promise returned by the underlying `QueryClient` fetch method.
 * @throws {Error} When both `options.queryKey` and `options.parameters`, or both `options.queryFn` and `options.requestFn`, are provided.
 */
export function callQueryClientFetchMethod<QFMethod extends QueryKeyMethods>(
  qraftOptions: CreateAPIQueryClientOptions,
  queryFilterMethod: QFMethod,
  schema: OperationSchema,
  infinite: boolean,
  args: QueryClientMethodArgs,
  queryFnImpl: typeof qraftQueryFn = qraftQueryFn
): Promise<unknown> {
  const queryClient = assertQueryClient(qraftOptions, queryFilterMethod);
  const { parameters, queryKey, ...restOptions } = args[0] ?? {};

  if (queryKey && parameters) {
    throw new Error(
      'callQueryClientFetchMethod: options.queryKey and options.parameters are mutually exclusive'
    );
  }

  const queryOptions = composeQueryOptionsWithFn(
    qraftOptions,
    schema,
    [queryKey ?? parameters, restOptions],
    infinite,
    queryFnImpl
  );

  // @ts-expect-error - Too complex union to type
  return queryClient[queryFilterMethod](queryOptions);
}

// Keep option/method types decoupled from QueryClient.prototype so emitted .d.ts
// stays compatible with @tanstack/react-query < 5.108.1 (e.g., 5.80.0).
type QueryClientFetchMethodOptions = ComposeQueryOptionsInput & {
  queryKey?: QueryKey;
  parameters?: OperationParameters;
};

type QueryClientMethodArgs = [
  options?: QueryClientFetchMethodOptions | void,
  ...rest: unknown[],
];

type QueryKeyMethods =
  | 'query'
  | 'infiniteQuery'
  | 'fetchQuery'
  | 'prefetchQuery'
  | 'ensureQueryData'
  | 'fetchInfiniteQuery'
  | 'prefetchInfiniteQuery'
  | 'ensureInfiniteQueryData';
