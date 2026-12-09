import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeMutationKey } from '../lib/composeMutationKey.js';

export const getMutationKey = (
  _qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: [parameters?: unknown]
) => {
  return composeMutationKey(schema, args[0]);
};
