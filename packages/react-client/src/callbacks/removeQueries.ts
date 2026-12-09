import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationRemoveQueries } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithQueryFilters } from '../lib/callQueryClientMethodWithQueryFilters.js';

export function removeQueries<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationRemoveQueries<
      OperationSchema,
      unknown,
      TData,
      DefaultError
    >['removeQueries']
  >
): Promise<void> {
  return callQueryClientMethodWithQueryFilters(
    qraftOptions,
    'removeQueries',
    schema,
    args as never
  ) as never;
}
