import type {
  OperationSchema,
  ServiceOperationQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsArgs,
} from '../lib/composeQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptionsWithFn } from '../lib/composeQueryOptions.js';
import { qraftQueryFn } from '../lib/qraftQueryFn.js';

export function queryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationQueryOptions<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['queryOptions']
  >
): ComposedQueryOptions<false> {
  return composeQueryOptionsWithFn(
    qraftOptions,
    schema,
    args as ComposeQueryOptionsArgs,
    false,
    qraftQueryFn
  );
}
