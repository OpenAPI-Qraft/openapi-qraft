import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationQueryOptions } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError } from '@tanstack/react-query';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsArgs,
} from '../lib/composeQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptions } from '../lib/composeQueryOptions.js';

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
    false
  );
}
