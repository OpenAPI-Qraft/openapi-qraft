import type {
  OperationSchema,
  ServiceOperationQueryFilter,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeBaseQueryFilters } from '../lib/composeBaseQueryFilters.js';

export function queryFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationQueryFilter<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['queryFilter']
  >
): ServiceOperationQueryFilterResult<OperationSchema, false, unknown> {
  return composeBaseQueryFilters(schema, args[0] as never, false) as never;
}
