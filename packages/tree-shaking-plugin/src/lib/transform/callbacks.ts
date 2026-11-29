type CallbackMetadata = {
  needsOptions: boolean;
  needsReactRuntime: boolean;
  isUtilityOperation: boolean;
};

export const supportedCallbacks = {
  cancelQueries: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  ensureInfiniteQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  ensureQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  fetchInfiniteQuery: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  fetchQuery: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getInfiniteQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getInfiniteQueryKey: {
    needsOptions: false,
    needsReactRuntime: false,
    isUtilityOperation: true,
  },
  getInfiniteQueryState: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getMutationCache: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getMutationKey: {
    needsOptions: false,
    needsReactRuntime: false,
    isUtilityOperation: true,
  },
  getQueriesData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  getQueryKey: {
    needsOptions: false,
    needsReactRuntime: false,
    isUtilityOperation: true,
  },
  getQueryState: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  invalidateQueries: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  isFetching: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  isMutating: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  operationInvokeFn: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  prefetchInfiniteQuery: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  prefetchQuery: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  refetchQueries: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  removeQueries: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  resetQueries: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  setInfiniteQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  setQueriesData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  setQueryData: {
    needsOptions: true,
    needsReactRuntime: false,
    isUtilityOperation: false,
  },
  useInfiniteQuery: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useIsFetching: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: true,
  },
  useIsMutating: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: true,
  },
  useMutation: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useMutationState: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: true,
  },
  useQueries: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useQuery: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useSuspenseInfiniteQuery: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useSuspenseQueries: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
  useSuspenseQuery: {
    needsOptions: true,
    needsReactRuntime: true,
    isUtilityOperation: false,
  },
} as const satisfies Readonly<Record<string, CallbackMetadata>>;

type SupportedCallbackName = keyof typeof supportedCallbacks;

export function isSupportedCallbackName(
  callbackName: string
): callbackName is SupportedCallbackName {
  return callbackName in supportedCallbacks;
}

export function callbackNeedsOptions(callbackName: string): boolean {
  if (!isSupportedCallbackName(callbackName)) return true;
  return supportedCallbacks[callbackName].needsOptions;
}

export function callbackNeedsReactRuntime(callbackName: string): boolean {
  if (!isSupportedCallbackName(callbackName)) return true;
  return supportedCallbacks[callbackName].needsReactRuntime;
}

/**
 * Returns true when the callback belongs to `UtilityOperationCallbacks`
 * (callbacks available without requestFn or queryClient options).
 */
export function isUtilityOperationCallback(callbackName: string): boolean {
  return (
    isSupportedCallbackName(callbackName) &&
    supportedCallbacks[callbackName].isUtilityOperation
  );
}
