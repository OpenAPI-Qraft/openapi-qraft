import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationMutationOptions } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError } from '@tanstack/react-query';
import type { ComposedMutationOptions } from '../lib/composeMutationOptions.js';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeMutationOptions } from '../lib/composeMutationOptions.js';

export function mutationOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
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
  return composeMutationOptions(qraftOptions, schema, args);
}
