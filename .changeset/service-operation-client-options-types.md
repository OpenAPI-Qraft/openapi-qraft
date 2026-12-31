---
'@openapi-qraft/tanstack-query-react-types': minor
'@openapi-qraft/tanstack-query-react-plugin': patch
---

Align 2nd `client` callback parameter typing in `ServiceOperationMutationFn` and `ServiceOperationQueryFn`:

- Add `ServiceOperationQueryFnClientOptions` in `@openapi-qraft/tanstack-query-react-types` (including `baseUrl?: string`, `parameters?: never` for no-parameter operations, and `Exclude<TParams, undefined>` for optional parameters) and use it for the 2nd `client` argument in `ServiceOperationQueryFn` as well as composing `ServiceOperationMutationFnClientOptions` on top of it.
- Use `ServiceOperationMutationFnClientOptions` for the 2nd `client` argument in `ServiceOperationMutationFn` so passing `requestFn` (or inline callbacks accessing `options.parameters` / `options.baseUrl`) works for all-optional, multipart, and no-body operations, including under `exactOptionalPropertyTypes: true`.
