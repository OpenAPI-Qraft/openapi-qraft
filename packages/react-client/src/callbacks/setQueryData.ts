import type {
  OperationSchema,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { SetDataOptions, Updater } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryKey } from '../lib/callQueryClientMethodWithQueryKey.js';

export function setQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    parametersOrQueryKey:
      | ServiceOperationQueryKey<OperationSchema, unknown>
      | unknown,
    updater: Updater<TData | undefined, TData | undefined>,
    options?: SetDataOptions,
  ]
): TData | undefined {
  return callQueryClientMethodWithQueryKey(
    qraftOptions,
    'setQueryData',
    schema,
    false,
    args as never
  ) as never;
}
