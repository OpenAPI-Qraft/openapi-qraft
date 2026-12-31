import type {
  OperationSchema,
  ServiceOperationGetInfiniteQueryData,
} from '@openapi-qraft/tanstack-query-react-types';
import type { InfiniteData } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { resolveQueryKey } from '../lib/resolveQueryOptions.js';

export function getInfiniteQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationGetInfiniteQueryData<
      OperationSchema,
      unknown,
      TData
    >['getInfiniteQueryData']
  >
): InfiniteData<TData> | undefined {
  return assertQueryClient(qraftOptions, 'getInfiniteQueryData').getQueryData(
    resolveQueryKey(schema, args[0] as never, true)
  );
}
