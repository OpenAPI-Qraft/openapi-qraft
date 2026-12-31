import type {
  OperationSchema,
  ServiceOperationGetQueryData,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { resolveQueryKey } from '../lib/resolveQueryOptions.js';

export function getQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationGetQueryData<
      OperationSchema,
      unknown,
      TData
    >['getQueryData']
  >
): TData | undefined {
  return assertQueryClient(qraftOptions, 'getQueryData').getQueryData(
    resolveQueryKey(schema, args[0] as never, false)
  );
}
