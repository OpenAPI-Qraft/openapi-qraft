import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { standardQueryMode } from '../lib/qraftQueryFn.js';

export const query: <TData = unknown>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options?: Record<string, unknown> | void]
) => Promise<TData> = (qraftOptions, schema, args) => {
  return callQueryClientFetchMethod(
    qraftOptions,
    'query',
    schema,
    standardQueryMode,
    args as never
  ) as never;
};
