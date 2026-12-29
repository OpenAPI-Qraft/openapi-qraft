import type { ServiceOperationFetchInfiniteQuery } from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { qraftInfiniteQueryFn } from '../lib/qraftQueryFn.js';

export const ensureInfiniteQueryData: <
  TSchema extends { url: string; method: 'get' | 'head' | 'options' },
  TData,
  TParams,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: TSchema,
  args: Parameters<
    ServiceOperationFetchInfiniteQuery<
      TSchema,
      TData,
      TParams,
      DefaultError
    >['ensureInfiniteQueryData']
  >
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'ensureInfiniteQueryData',
    schema,
    true,
    args as never,
    qraftInfiniteQueryFn
  ) as never;
};
