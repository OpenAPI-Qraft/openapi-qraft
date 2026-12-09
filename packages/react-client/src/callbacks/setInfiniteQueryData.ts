import type {
  OperationSchema,
  ServiceOperationInfiniteQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  InfiniteData,
  SetDataOptions,
  Updater,
} from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryKey } from '../lib/callQueryClientMethodWithQueryKey.js';

export function setInfiniteQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    parametersOrQueryKey:
      | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
      | unknown,
    updater: Updater<
      InfiniteData<TData, unknown> | undefined,
      InfiniteData<TData, unknown> | undefined
    >,
    options?: SetDataOptions,
  ]
): InfiniteData<TData> | undefined {
  return callQueryClientMethodWithQueryKey(
    qraftOptions,
    'setQueryData',
    schema,
    true,
    args as never
  ) as never;
}
