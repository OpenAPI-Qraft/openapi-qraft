import type {
  OperationSchema,
  ServiceOperationMutationOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type {
  ComposedMutationOptions,
  ComposeMutationOptionsArgs,
} from '../lib/composeMutationOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeMutationOptions } from '../lib/composeMutationOptions.js';

export function mutationOptions(
  qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationMutationOptions<
      OperationSchema,
      unknown,
      unknown,
      unknown,
      DefaultError
    >['mutationOptions']
  >
): ComposedMutationOptions {
  return composeMutationOptions(
    qraftOptions,
    schema,
    args as ComposeMutationOptionsArgs
  );
}
