import type {
  MutationFiltersByMutationKey,
  MutationFiltersByParameters,
  OperationSchema,
  ServiceOperationMutationFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

export function mutationFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: [
    filters?:
      | MutationFiltersByParameters<unknown, unknown, unknown, DefaultError>
      | MutationFiltersByMutationKey<
          OperationSchema,
          unknown,
          unknown,
          unknown,
          DefaultError
        >,
  ]
): ServiceOperationMutationFilterResult<OperationSchema, unknown> {
  return composeMutationFilters(schema, args[0]) as never;
}
