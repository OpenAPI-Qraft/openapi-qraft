import type { ServiceOperationFetchQuery } from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { standardQueryMode } from '../lib/qraftQueryFn.js';

export const prefetchQuery: <
  TSchema extends { url: string; method: 'get' | 'head' | 'options' },
  TData,
  TParams,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: TSchema,
  args: Parameters<
    ServiceOperationFetchQuery<
      TSchema,
      TData,
      TParams,
      DefaultError
    >['prefetchQuery']
  >
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'prefetchQuery',
    schema,
    standardQueryMode,
    args as never
  ) as never;
};
