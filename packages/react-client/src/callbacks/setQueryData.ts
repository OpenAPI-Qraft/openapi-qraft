import type {
  OperationSchema,
  ServiceOperationSetQueryData,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { resolveQueryKey } from '../lib/resolveQueryOptions.js';

export function setQueryData<TData>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationSetQueryData<
      OperationSchema,
      unknown,
      TData
    >['setQueryData']
  >
): TData | undefined {
  const [parameters, updater, options] = args;

  return assertQueryClient(qraftOptions, 'setQueryData').setQueryData<TData>(
    resolveQueryKey(schema, parameters as never, false),
    updater as never,
    options
  );
}
