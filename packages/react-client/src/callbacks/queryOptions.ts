import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsArgs,
} from '../lib/composeQueryOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeQueryOptions } from '../lib/composeQueryOptions.js';

export function queryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs
): ComposedQueryOptions<false> {
  return composeQueryOptions(qraftOptions, schema, args, false);
}
