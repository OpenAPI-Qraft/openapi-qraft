import type {
  OperationSchema,
  ServiceOperationMutationFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationMutationFilter } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

export function mutationFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationMutationFilter<
      OperationSchema,
      unknown,
      unknown,
      unknown,
      DefaultError
    >['mutationFilter']
  >
): ServiceOperationMutationFilterResult<OperationSchema, unknown> {
  return composeMutationFilters(schema, args[0]) as never;
}
