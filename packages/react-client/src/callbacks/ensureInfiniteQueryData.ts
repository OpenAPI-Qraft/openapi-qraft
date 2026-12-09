import type { QueryClientMethodArgs } from '../lib/callQueryClientFetchMethod.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';

export const ensureInfiniteQueryData: <
  TSchema extends { url: string; method: 'get' | 'head' | 'options' },
  TData,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: TSchema,
  args: QueryClientMethodArgs
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'ensureInfiniteQueryData',
    schema,
    true,
    args
  ) as never;
};
