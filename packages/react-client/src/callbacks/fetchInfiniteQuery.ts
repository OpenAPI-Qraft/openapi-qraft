import type { QueryClientMethodArgs } from '../lib/callQueryClientFetchMethod.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';

export const fetchInfiniteQuery: <
  TSchema extends { url: string; method: 'get' | 'head' | 'options' },
  TData,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: TSchema,
  args: QueryClientMethodArgs
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'fetchInfiniteQuery',
    schema,
    true,
    args
  ) as never;
};
