import type {
  MutationFiltersByMutationKey,
  MutationFiltersByParameters,
  OperationError,
  ServiceOperationMutationFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationMutationFilter<
  TSchema extends { url: string; method: string },
  TBody,
  TMutationData,
  TMutationParams,
  TError,
> {
  mutationFilter<TContext = unknown>(
    filters?:
      | MutationFiltersByParameters<
          TBody,
          TMutationData,
          TMutationParams,
          OperationError<TError>,
          TContext
        >
      | MutationFiltersByMutationKey<
          TSchema,
          TBody,
          TMutationData,
          TMutationParams,
          OperationError<TError>,
          TContext
        >
  ): ServiceOperationMutationFilterResult<TSchema, TMutationParams>;
}
