import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeInfiniteQueryKey } from '../lib/composeInfiniteQueryKey.js';

export const getInfiniteQueryKey = (
  _qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: [parameters?: unknown]
) => {
  return composeInfiniteQueryKey(schema, args[0]);
};
