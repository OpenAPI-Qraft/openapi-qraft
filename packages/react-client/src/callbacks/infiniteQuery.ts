import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { qraftInfiniteQueryFn } from '../lib/qraftQueryFn.js';

export const infiniteQuery: <TData = unknown>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options?: Record<string, unknown>]
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'infiniteQuery',
    schema,
    true,
    args as never,
    qraftInfiniteQueryFn
  ) as never;
};
