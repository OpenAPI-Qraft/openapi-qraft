import type {
  OperationSchema,
  ServiceOperationGetQueryState,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { resolveQueryKey } from '../lib/resolveQueryOptions.js';

export function getInfiniteQueryState<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationGetQueryState<
      OperationSchema,
      unknown,
      TData,
      DefaultError
    >['getInfiniteQueryState']
  >
): TData | undefined {
  return assertQueryClient(qraftOptions, 'getInfiniteQueryState').getQueryState(
    resolveQueryKey(schema, args[0] as never, true)
  ) as never;
}
