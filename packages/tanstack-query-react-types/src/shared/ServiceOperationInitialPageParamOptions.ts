import type { InitialPageParam } from '@tanstack/react-query';
import type { AreAllOptional } from './AreAllOptional.js';
import type { DeepReadonly } from './DeepReadonly.js';
import type { PartialParameters } from './PartialParameters.js';

export type ServiceOperationInitialPageParamOptions<TParams, TPageParam> =
  AreAllOptional<TParams> extends true
    ? Partial<
        InitialPageParam<
          PartialParameters<DeepReadonly<TPageParam>> | undefined
        >
      >
    : InitialPageParam<PartialParameters<DeepReadonly<TPageParam>>>;
