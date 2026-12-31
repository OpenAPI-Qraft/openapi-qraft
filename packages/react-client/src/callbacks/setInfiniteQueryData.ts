import type {
  OperationSchema,
  ServiceOperationSetInfiniteQueryData,
} from '@openapi-qraft/tanstack-query-react-types';
import type { InfiniteData } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { resolveQueryKey } from '../lib/resolveQueryOptions.js';

export function setInfiniteQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationSetInfiniteQueryData<
      OperationSchema,
      unknown,
      TData
    >['setInfiniteQueryData']
  >
): InfiniteData<TData> | undefined {
  const [parameters, updater, options] = args;

  return assertQueryClient(qraftOptions, 'setInfiniteQueryData').setQueryData<
    InfiniteData<TData>
  >(
    resolveQueryKey(schema, parameters as never, true),
    updater as never,
    options
  );
}
