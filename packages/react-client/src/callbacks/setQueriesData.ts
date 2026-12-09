import type {
  OperationSchema,
  ServiceOperationRegularQueryFilterInput,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefaultError,
  SetDataOptions,
  Updater,
} from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryFilters } from '../lib/callQueryClientMethodWithQueryFilters.js';

export function setQueriesData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    filters: ServiceOperationRegularQueryFilterInput<
      OperationSchema,
      unknown,
      TData,
      DefaultError
    >,
    updater: Updater<TData | undefined, TData | undefined>,
    options?: SetDataOptions,
  ]
): TData | undefined {
  return callQueryClientMethodWithQueryFilters(
    qraftOptions,
    'setQueriesData',
    schema,
    args as never
  ) as never;
}
