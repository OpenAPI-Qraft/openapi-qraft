import type {
  OperationError,
  ServiceOperationQueryFilterResult,
  ServiceOperationRegularQueryFilterInput,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationQueryFilter<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  queryFilter(
    filters?: ServiceOperationRegularQueryFilterInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      OperationError<TError>
    >
  ): ServiceOperationQueryFilterResult<TSchema, false, TQueryParams>;
}
