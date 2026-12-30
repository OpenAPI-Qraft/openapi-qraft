import type { AreAllOptional } from '@openapi-qraft/tanstack-query-react-types';
import type { DeepReadonly } from './DeepReadonly.js';
import type { QueryFnOptions } from './ServiceOperationQuery.js';

export type ServiceOperationMutationFnOptions<
  TBody,
  TParams,
  TMeta extends Record<string, any>,
  TSignal extends AbortSignal = AbortSignal,
> =
  AreAllOptional<TBody> extends true
    ? AreAllOptional<TParams> extends true
      ?
          | void // todo::try to move void to arguments
          | ({
              parameters?: DeepReadonly<TParams>;
              body?: TBody;
              queryKey?: never;
            } & QueryFnOptions<TMeta, TSignal>)
      : {
          parameters: DeepReadonly<TParams>;
          body?: TBody;
          queryKey?: never;
        } & QueryFnOptions<TMeta, TSignal>
    : AreAllOptional<TParams> extends true
      ? {
          parameters?: DeepReadonly<TParams>;
          body: TBody;
          queryKey?: never;
        } & QueryFnOptions<TMeta, TSignal>
      : {
          parameters: DeepReadonly<TParams>;
          body: TBody;
          queryKey?: never;
        } & QueryFnOptions<TMeta, TSignal>;

export type ServiceOperationMutationFnClientOptions<
  TBody,
  TParams,
  TMeta extends Record<string, any>,
  TSignal extends AbortSignal = AbortSignal,
> = (NonNullable<TBody> extends never
  ? { body?: never }
  : AreAllOptional<TBody> extends true
    ? { body?: TBody }
    : { body: TBody }) &
  (AreAllOptional<TParams> extends true
    ? { parameters?: DeepReadonly<TParams> }
    : { parameters: DeepReadonly<TParams> }) &
  QueryFnOptions<TMeta, TSignal>;
