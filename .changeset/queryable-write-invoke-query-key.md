---
'@openapi-qraft/tanstack-query-react-types': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/react': patch
---

Support `QueryFnOptionsByQueryKey` in direct operation invoke signatures for write operations generated with `--queryable-write-operations`:

- Add `ServiceOperationQueryableMutationFn` and `ServiceOperationMutationFnClientOptions` to `@openapi-qraft/tanstack-query-react-types` accepting `QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal> | ServiceOperationMutationFnOptions<TBody, TMutationParams, TMeta, TSignal>` (with non-`void`, `exactOptionalPropertyTypes`-safe `client` callback options), and add mutually exclusive `queryKey?: never` / `body?: never` guards to prevent conflicting options.
- Update `@openapi-qraft/tanstack-query-react-plugin` codegen to emit `ServiceOperationQueryableMutationFn` for write operations when `--queryable-write-operations` is enabled (preserving `QueryParameters` when `operationInvokeFn` is included), while keeping non-queryable write operation signatures unchanged.
- Update `operationInvokeFn` typing and strip `queryKey`/`body`/`parameters` cleanly before forwarding to `requestFn`, with runtime and type-level tests in `@openapi-qraft/react`.
