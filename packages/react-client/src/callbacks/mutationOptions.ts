import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type {
  ComposedMutationOptions,
  ComposeMutationOptionsArgs,
} from '../lib/composeMutationOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeMutationOptions } from '../lib/composeMutationOptions.js';

export function mutationOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeMutationOptionsArgs
): ComposedMutationOptions {
  return composeMutationOptions(qraftOptions, schema, args);
}
