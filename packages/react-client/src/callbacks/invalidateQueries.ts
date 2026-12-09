import type {
  OperationSchema,
  ServiceOperationRegularQueryFilterInput,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError, InvalidateOptions } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryFilters } from '../lib/callQueryClientMethodWithQueryFilters.js';

export function invalidateQueries<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    filters?: ServiceOperationRegularQueryFilterInput<
      OperationSchema,
      unknown,
      TData,
      DefaultError
    >,
    options?: InvalidateOptions,
  ]
): Promise<void> {
  return callQueryClientMethodWithQueryFilters(
    qraftOptions,
    'invalidateQueries',
    schema,
    args as never
  ) as never;
}
