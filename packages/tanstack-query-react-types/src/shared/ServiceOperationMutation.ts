import type { AreAllOptional } from '@openapi-qraft/tanstack-query-react-types';
import type { DeepReadonly } from './DeepReadonly.js';
import type {
  QueryFnOptions,
  ServiceOperationQueryFnClientOptions,
} from './ServiceOperationQuery.js';

type MutationFnParametersOption<TParams> =
  AreAllOptional<TParams> extends true
    ? { parameters?: DeepReadonly<TParams> }
    : { parameters: DeepReadonly<TParams> };

type MutationFnBodyOption<TBody> =
  AreAllOptional<TBody> extends true ? { body?: TBody } : { body: TBody };

type MutationFnClientBodyOption<TBody> = [TBody] extends [undefined]
  ? { body?: never }
  : AreAllOptional<TBody> extends true
    ? { body?: Exclude<TBody, undefined> }
    : { body: TBody };

export type ServiceOperationMutationFnOptions<
  TBody,
  TParams,
  TMeta extends Record<string, any>,
  TSignal extends AbortSignal = AbortSignal,
> =
  | (MutationFnParametersOption<TParams> &
      MutationFnBodyOption<TBody> & {
        queryKey?: never;
      } & QueryFnOptions<TMeta, TSignal>)
  | (AreAllOptional<TBody> extends true
      ? AreAllOptional<TParams> extends true
        ? void // todo::try to move void to arguments
        : never
      : never);

export type ServiceOperationMutationFnClientOptions<
  TBody,
  TParams,
  TMeta extends Record<string, any>,
  TSignal extends AbortSignal = AbortSignal,
> = MutationFnClientBodyOption<TBody> &
  ServiceOperationQueryFnClientOptions<TParams, TMeta, TSignal>;
