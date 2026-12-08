---
'@openapi-qraft/tanstack-query-react-plugin': patch
'@openapi-qraft/tanstack-query-react-types': patch
---

Align generated service query, state, cache, and filter method error types with `OperationError<TError>` instead of raw `TError`:

- Pass `OperationError<TError>` (respecting `--override-import-type`) into `useQuery`, `useInfiniteQuery`, `useSuspenseQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `fetchQuery`, `prefetchQuery`, `ensureQueryData`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, and `ensureInfiniteQueryData` options (affecting callbacks such as `retry`, `retryDelay`, `throwOnError`, and `requestFn`).
- Use `OperationError<TError>` in `useQueries` / `useSuspenseQueries` results and `combine`, `getQueryState` / `getInfiniteQueryState`, `getMutationCache().find` / `findAll` return types, and query-filter methods (`getQueriesData`, `setQueriesData`, `invalidateQueries`, `cancelQueries`, `refetchQueries`, `removeQueries`, `resetQueries`, `isFetching`, `useIsFetching`).

**Migration note**: Regenerate your service files after upgrading. If you manually instantiate `ServiceOperationFetchQueryOptions`, `ServiceOperationEnsureQueryDataOptions`, `ServiceOperationFetchInfiniteQueryOptions`, `ServiceOperationEnsureInfiniteQueryDataOptions`, `UseQueryOptionsForUseQueries`, `UseQueryOptionsForUseSuspenseQuery`, `QueryFiltersByParameters`, `QueryFiltersByQueryKey`, `IsFetchingQueryFilters`, or `InvalidateQueryFilters` and pass them to generated service methods, wrap the error type argument with `OperationError<...>`.
