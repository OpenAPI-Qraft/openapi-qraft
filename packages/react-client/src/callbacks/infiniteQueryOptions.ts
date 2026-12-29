import type {
  OperationSchema,
  ServiceOperationInfiniteQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsArgs,
} from '../lib/composeQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptionsWithFn } from '../lib/composeQueryOptions.js';
import { qraftInfiniteQueryFn } from '../lib/qraftQueryFn.js';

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
  return composeQueryOptionsWithFn(
    qraftOptions,
    schema,
    args as ComposeQueryOptionsArgs,
    true,
    qraftInfiniteQueryFn
  );
}
