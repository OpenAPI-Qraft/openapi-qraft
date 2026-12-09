import type {
  OperationSchema,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryKey } from '../lib/callQueryClientMethodWithQueryKey.js';

export function getQueryState<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    parametersOrQueryKey?:
      | ServiceOperationQueryKey<OperationSchema, unknown>
      | unknown,
  ]
): TData | undefined {
  return callQueryClientMethodWithQueryKey(
    qraftOptions,
    'getQueryState',
    schema,
    false,
    args as never
  ) as never;
}
