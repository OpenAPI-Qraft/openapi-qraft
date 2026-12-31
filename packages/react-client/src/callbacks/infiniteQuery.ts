import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { infiniteQueryMode } from '../lib/qraftInfiniteQueryFn.js';

export const infiniteQuery: <TData = unknown>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options?: Record<string, unknown>]
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'infiniteQuery',
    schema,
    infiniteQueryMode,
    args as never
  ) as never;
};
