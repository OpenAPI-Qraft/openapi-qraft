import type {
  OperationSchema,
  ServiceOperationRegularQueryFilterInput,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryFilters } from '../lib/callQueryClientMethodWithQueryFilters.js';

export function getQueriesData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    filters?: ServiceOperationRegularQueryFilterInput<
      OperationSchema,
      unknown,
      TData,
      DefaultError
    >,
  ]
): TData | undefined {
  return callQueryClientMethodWithQueryFilters(
    qraftOptions,
    'getQueriesData',
    schema,
    args as never
  ) as never;
}
