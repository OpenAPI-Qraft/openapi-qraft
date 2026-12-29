import type {
  OperationSchema,
  ServiceOperationInfiniteQueryFilter,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeBaseQueryFilters } from '../lib/composeBaseQueryFilters.js';

export function infiniteQueryFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationInfiniteQueryFilter<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['infiniteQueryFilter']
  >
): ServiceOperationQueryFilterResult<OperationSchema, true, unknown> {
  return composeBaseQueryFilters(schema, args[0] as never, true) as never;
}
