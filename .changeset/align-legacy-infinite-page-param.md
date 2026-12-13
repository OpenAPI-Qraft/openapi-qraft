---
'@openapi-qraft/tanstack-query-react-types': patch
---

Align `TPageParam extends TQueryParams = TQueryParams` and wrap `TPageParam` in `NoInfer<TPageParam>` in the `options` parameter of legacy infinite query methods (`useInfiniteQuery`, `useSuspenseInfiniteQuery`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, `ensureInfiniteQueryData`), matching `infiniteQueryOptions` and `infiniteQuery`.
