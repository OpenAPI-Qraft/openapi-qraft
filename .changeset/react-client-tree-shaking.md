---
'@openapi-qraft/react': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
---

Reduce `@openapi-qraft/react` package size, runtime bundle footprint, and improve tree-shaking & code-splitting across usage patterns:

- Add direct `./qraftAPIClient` and `./qraftReactAPIClient` subpath exports in `@openapi-qraft/react` so non-React and server-side consumers can import `qraftAPIClient` without crossing the `'use client'` boundary or resolving `react`.
- Split internal `requestFn` helpers into dedicated `baseRequestFn`, `urlSerializer`, and `bodySerializer` modules while keeping full root-entry re-exports and moving `RequestFn*` / `OperationSchema` / `HeadersOptions` type imports to `@openapi-qraft/tanstack-query-react-types` directly.
- Decouple internal runtime modules for cleaner tree-shaking and ESM code-splitting: move `queryClient` assertions out of `qraftAPIClient` into `queryClient`-requiring helpers, separate standard vs. infinite query execution and `pageParam` merging (`qraftQueryFn` / `qraftInfiniteQueryFn`, `prepareQueryParameters` / `prepareInfiniteQueryParameters`), separate `resolveQueryOptions` / `resolveMutationOptions` binding primitives from `composeQueryOptions` / `composeMutationOptions`, extract framework-agnostic `createSecureRequestFn`, and streamline `bodySerializer`, `responseUtils`, `urlSerializer`, `mergeHeaders`, `composeQueryFilters`, `composeMutationFilters`, `Unstable_QraftSecureRequestFn`, `jwt-decode`, `qraftPredefinedParametersRequestFn`, and `operationInvokeFn`.
- Exclude colocated test files from the published package and omit duplicated `sourcesContent` from JS/CJS sourcemaps (`sourcemapExcludeSources: true`, since `src/` is published alongside `dist/`), reducing the unpacked package size by ~25% and unifying Rollup into a single multi-entry build pass.
- Update `@openapi-qraft/tanstack-query-react-plugin` to emit direct subpath imports (`@openapi-qraft/react/qraftAPIClient`, `@openapi-qraft/react/qraftReactAPIClient`, and `@openapi-qraft/react/callbacks/<name>`) instead of barrel imports in generated client factories (requires `@openapi-qraft/react` with the new subpath exports).
