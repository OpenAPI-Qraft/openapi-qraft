import type {
  IsMutatingMutationFilters,
  OperationSchema,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { callQueryClientMethodWithMutationFilters } from '../lib/callQueryClientMethodWithMutationFilters.js';

export function isMutating<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    filters?: IsMutatingMutationFilters<
      OperationSchema,
      unknown,
      TData,
      unknown,
      DefaultError
    >,
  ]
): Promise<void> {
  return callQueryClientMethodWithMutationFilters(
    qraftOptions,
    'isMutating',
    schema,
    args as never
  ) as never;
}
