import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryKey } from '../lib/composeQueryKey.js';

export const getQueryKey = (
  _qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: [parameters?: unknown]
) => {
  return composeQueryKey(schema, args[0]);
};
