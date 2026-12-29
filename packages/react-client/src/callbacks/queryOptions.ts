import type {
  OperationSchema,
  ServiceOperationQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { ComposeQueryOptionsArgs } from '../lib/composeQueryOptions.js';
import type { ComposedQueryOptions } from '../lib/resolveQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptions } from '../lib/composeQueryOptions.js';
import { standardQueryMode } from '../lib/qraftQueryFn.js';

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
  return composeQueryOptions(
    qraftOptions,
    schema,
    args as ComposeQueryOptionsArgs,
    standardQueryMode
  );
}
