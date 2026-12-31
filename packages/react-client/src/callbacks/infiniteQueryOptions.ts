import type {
  OperationSchema,
  ServiceOperationInfiniteQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { ComposeQueryOptionsArgs } from '../lib/composeQueryOptions.js';
import type { ComposedQueryOptions } from '../lib/resolveQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptions } from '../lib/composeQueryOptions.js';
import { infiniteQueryMode } from '../lib/qraftInfiniteQueryFn.js';

export function infiniteQueryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationInfiniteQueryOptions<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['infiniteQueryOptions']
  >
): ComposedQueryOptions<true> {
  return composeQueryOptions(
    qraftOptions,
    schema,
    args as ComposeQueryOptionsArgs,
    infiniteQueryMode
  );
}
