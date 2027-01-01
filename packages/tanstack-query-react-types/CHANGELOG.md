# @openapi-qraft/tanstack-query-react-types

## 2.15.0-beta.15

### Minor Changes

- 5818b0c: Support `QueryFnOptionsByQueryKey` in direct operation invoke signatures for write operations generated with `--queryable-write-operations`:
  - Add `ServiceOperationQueryableMutationFn` and `ServiceOperationMutationFnClientOptions` to `@openapi-qraft/tanstack-query-react-types` accepting `QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal> | ServiceOperationMutationFnOptions<TBody, TMutationParams, TMeta, TSignal>` (with non-`void`, `exactOptionalPropertyTypes`-safe `client` callback options), and add mutually exclusive `queryKey?: never` / `body?: never` guards to prevent conflicting options.
  - Update `@openapi-qraft/tanstack-query-react-plugin` codegen to emit `ServiceOperationQueryableMutationFn` for write operations when `--queryable-write-operations` is enabled (preserving `QueryParameters` when `operationInvokeFn` is included), while keeping non-queryable write operation signatures unchanged.
  - Update `operationInvokeFn` typing and strip `queryKey`/`body`/`parameters` cleanly before forwarding to `requestFn`, with runtime and type-level tests in `@openapi-qraft/react`.

- a63b49a: Align 2nd `client` callback parameter typing in `ServiceOperationMutationFn` and `ServiceOperationQueryFn`:
  - Add `ServiceOperationQueryFnClientOptions` in `@openapi-qraft/tanstack-query-react-types` (including `baseUrl?: string`, `parameters?: never` for no-parameter operations, and `Exclude<TParams, undefined>` for optional parameters) and use it for the 2nd `client` argument in `ServiceOperationQueryFn` as well as composing `ServiceOperationMutationFnClientOptions` on top of it.
  - Use `ServiceOperationMutationFnClientOptions` for the 2nd `client` argument in `ServiceOperationMutationFn` so passing `requestFn` (or inline callbacks accessing `options.parameters` / `options.baseUrl`) works for all-optional, multipart, and no-body operations, including under `exactOptionalPropertyTypes: true`.

## 2.15.0-beta.14

### Patch Changes

- f06dd10: Support stricter TypeScript compiler flags (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations`) for published packages:
  - Fix `exactOptionalPropertyTypes` incompatibilities in `@openapi-qraft/tanstack-query-react-types` for `initialData: undefined` in `UnusedSkipToken` options, `initialPageParam: undefined` when all parameters are optional, `requestFn: undefined`, and `queryFn: undefined` / `mutationFn: undefined` (preserving mutual exclusion with `requestFn`/`baseUrl`), and reuse the exported `QueryFnOptions` type in `ServiceOperationMutation` to avoid duplicate types.
  - Omit own properties with `undefined` values when constructing internal request, query, and mutation option objects in `@openapi-qraft/react` (without weakening `RequestFnInfo` or `OperationSchema`), fix `noUncheckedIndexedAccess` checks (keeping the classic indexed loop in `requestFn.ts`), and add explicit return types for `isolatedDeclarations`.
  - Enable `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations` in `tsconfig.build.json` for `@openapi-qraft/react` and `@openapi-qraft/tanstack-query-react-types`.

## 2.15.0-beta.13

### Minor Changes

- 3458c7f: Add `QraftServiceOperation` interface and widen `OperationSchema` `mediaType`/`security` to `readonly string[]` so generated `services/index.ts` emits compact `as const` exports without explicit `typeof` annotations, improving IDE Find Usages experience while preserving `declaration: true` compatibility.

## 2.15.0-beta.12

### Minor Changes

- 2cb22fe: Add support for TanStack Query `5.108.1+` imperative `QueryClient` methods (`query` and `infiniteQuery`), version-aware code generation, and opt-in deprecation annotations:
  - **`@openapi-qraft/tanstack-query-react-types`**: Add an isolated `@openapi-qraft/tanstack-query-react-types/imperative-query` subpath export (`ServiceOperationImperativeQuery`, `ServiceOperationImperativeInfiniteQuery`, `ServiceOperationImperativeQueryOptions`, and `ServiceOperationImperativeInfiniteQueryOptions`) with `NoInfer` on `TPageParam` and full `typesVersions` support for `moduleResolution: "Node"`, keeping `@tanstack/react-query` `5.80.0` compatibility intact.
  - **`@openapi-qraft/react`**: Add `query` and `infiniteQuery` client callbacks while keeping public declaration files decoupled from `QueryClient.prototype` for `< 5.108.1` compatibility.
  - **`@openapi-qraft/tanstack-query-react-plugin`**:
    - Add `--tanstack-query-version <version>` (auto-detected from installed `node_modules` or nearest `package.json`, defaulting conservatively to `< 5.108.1` when undetectable) to generate `query` and `infiniteQuery` methods for targets `>= 5.108.1`.
    - Add `--tanstack-query-deprecations [bool]` (defaulting to `true` for `>= 5.108.1` and `false` otherwise) to emit `@deprecated` TSDoc tags on `fetchQuery`, `prefetchQuery`, `ensureQueryData`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, and `ensureInfiniteQueryData`.
    - Add TSDoc `@see` links and `@example` blocks for `query`, `infiniteQuery`, and the six legacy `QueryClient` methods.

- acd81e0: Optimize generated service TypeScript types and client type utilities for faster `tsc` type-checking:
  - **`@openapi-qraft/tanstack-query-react-types` & `@openapi-qraft/tanstack-query-react-plugin`**:
    - Extract shared `ServiceOperationUse*Options` aliases (`ServiceOperationUseQueryDefinedOptions`, `ServiceOperationUseQueryUndefinedOptions`, `ServiceOperationUseSuspenseQueryOptions`, `ServiceOperationUseInfiniteQueryDefinedOptions`, `ServiceOperationUseInfiniteQueryUndefinedOptions`, `ServiceOperationUseSuspenseInfiniteQueryOptions`) and `ServiceOperationMutationCacheBase` so generated `*Service.ts` files reference reusable aliases instead of repeating inline `Omit<...>` expressions.
    - Factor Cartesian unions in `ServiceOperationFetchQueryOptions`, `ServiceOperationEnsureQueryDataOptions`, `ServiceOperationFetchInfiniteQueryOptions`, and `ServiceOperationEnsureInfiniteQueryDataOptions` into orthogonal intersections.
    - Eliminate redundant double `DeepReadonly<TPageParam>` wrapping on infinite query fetch/ensure/imperative methods.
  - **`@openapi-qraft/react`**:
    - Extract `FilterOperation` and apply `NoInfer` inside `ServicesFilteredByCallbacks` to avoid `LiteralKeyof` object synthesis and speed up type-checking on large API schemas.

  **Notes on `--override-import-type` and breaking type-level changes**:
  - **`--override-import-type` migration (type-level breaking)**: Generated `*Service.ts` files no longer directly import the 8 `@tanstack/react-query` types listed below. Existing `--override-import-type` entries targeting them are silently ignored without an error or warning; update your configuration to override the corresponding alias from `@openapi-qraft/tanstack-query-react-types` instead:

    | Old type (`@tanstack/react-query`)    | New alias (`@openapi-qraft/tanstack-query-react-types`)                                             |
    | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
    | `DefinedInitialDataOptions`           | `ServiceOperationUseQueryDefinedOptions`                                                            |
    | `UndefinedInitialDataOptions`         | `ServiceOperationUseQueryUndefinedOptions`                                                          |
    | `UseSuspenseQueryOptions`             | `ServiceOperationUseSuspenseQueryOptions`                                                           |
    | `DefinedInitialDataInfiniteOptions`   | `ServiceOperationUseInfiniteQueryDefinedOptions`                                                    |
    | `UndefinedInitialDataInfiniteOptions` | `ServiceOperationUseInfiniteQueryUndefinedOptions`                                                  |
    | `UseSuspenseInfiniteQueryOptions`     | `ServiceOperationUseSuspenseInfiniteQueryOptions`                                                   |
    | `InfiniteQueryPageParamsOptions`      | Folded into the `ServiceOperationUse*InfiniteQuery*Options` aliases above (no separate replacement) |
    | `MutationCache`                       | `ServiceOperationMutationCacheBase`                                                                 |

  - **Exact filtered client types (type-level breaking)**: `ServicesFilteredByCallbacks` (`FilterOperation`) no longer intersects with `Record<string, never>` when `operationInvokeFn` is excluded. `keyof` on filtered operations is now exact, and referencing filtered-out methods without invoking them is now a TypeScript error instead of resolving to `never`.
  - **Stricter `queryFn` exclusivity in fetch/ensure options (type-level breaking)**: `ServiceOperationFetchQueryOptions`, `ServiceOperationEnsureQueryDataOptions`, `ServiceOperationFetchInfiniteQueryOptions`, and `ServiceOperationEnsureInfiniteQueryDataOptions` now type `requestFn?: never` and `baseUrl?: never` in the `queryFn` branch to match runtime behavior (passing `queryFn` alongside `requestFn` throws at runtime, and `baseUrl` is ignored when `queryFn` is supplied).

- c554ea1: **Breaking change:** Remove internal `OperationError<TError>` wrapping from `RequestFnResponse`'s server-error branch and pass `OperationError<TError>` from generated `ServiceOperationQueryFn` / `ServiceOperationMutationFn` signatures instead.

  Previously, `RequestFnResponse<TData, TError>` hardcoded the internal, non-overridable `OperationError<TError>` (`TError | Error`) on its server-error branch (`response: Response`), while generated direct-call operation signatures passed raw `TError`. As a result, overriding `OperationError` via `--override-import-type` did not apply cleanly to direct operation calls and leaked `| Error` onto server-error responses.
  - **Generated services & custom `OperationError` overrides:** Regenerate your service files after upgrading. Direct operation calls now use `OperationError<TError>` consistently with `fetchQuery` / `queryOptions` / `mutationOptions`, and narrowing `if (res.response && res.error)` yields your `OperationError<TError>` directly without `| Error` (you no longer need a custom `RequestFnResponse` override to propagate a custom `OperationError` on server responses).
  - **Custom / direct `requestFn` usage:** If you implement a custom generic `requestFn<TData, TError>(): Promise<RequestFnResponse<TData, TError>>` that returns `{ response, error: new Error(...) }` on the server-error branch without a cast, cast the return value to `RequestFnResponse<TData, TError>` or wrap the error accordingly. If you call `requestFn<TData, TError>` directly and expect `TError | Error` when `response` is present, pass `OperationError<TError>` as `TError`.

### Patch Changes

- 18722df: Align `TPageParam extends TQueryParams = TQueryParams` and wrap `TPageParam` in `NoInfer<TPageParam>` in the `options` parameter of legacy infinite query methods (`useInfiniteQuery`, `useSuspenseInfiniteQuery`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, `ensureInfiniteQueryData`), matching `infiniteQueryOptions` and `infiniteQuery`.
- 4276d3a: Align generated service query, state, cache, and filter method error types with `OperationError<TError>` instead of raw `TError`:
  - Pass `OperationError<TError>` (respecting `--override-import-type`) into `useQuery`, `useInfiniteQuery`, `useSuspenseQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `fetchQuery`, `prefetchQuery`, `ensureQueryData`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, and `ensureInfiniteQueryData` options (affecting callbacks such as `retry`, `retryDelay`, `throwOnError`, and `requestFn`).
  - Use `OperationError<TError>` in `useQueries` / `useSuspenseQueries` results and `combine`, `getQueryState` / `getInfiniteQueryState`, `getMutationCache().find` / `findAll` return types, and query-filter methods (`getQueriesData`, `setQueriesData`, `invalidateQueries`, `cancelQueries`, `refetchQueries`, `removeQueries`, `resetQueries`, `isFetching`, `useIsFetching`).

  **Migration note**: Regenerate your service files after upgrading. If you manually instantiate `ServiceOperationFetchQueryOptions`, `ServiceOperationEnsureQueryDataOptions`, `ServiceOperationFetchInfiniteQueryOptions`, `ServiceOperationEnsureInfiniteQueryDataOptions`, `UseQueryOptionsForUseQueries`, `UseQueryOptionsForUseSuspenseQuery`, `QueryFiltersByParameters`, `QueryFiltersByQueryKey`, `IsFetchingQueryFilters`, or `InvalidateQueryFilters` and pass them to generated service methods, wrap the error type argument with `OperationError<...>`.

- e64aa31: Remove redundant `NoInfer` wrappers from `setQueryData` and `setInfiniteQueryData` updater types so TypeScript's built-in `NoInfer` no longer rejects valid object literals for nullable (`T | null`) and object union (`A | B`) operation responses.

## 2.15.0-beta.11

### Patch Changes

- 2440e9a: Remove `fetchStatus` from `isFetching` / `useIsFetching` filter types and `status` from `isMutating` / `useIsMutating` filter types, and derive query/mutation filter bases directly from TanStack Query's `QueryFilters` and `MutationFilters`.

  Previously, Qraft mirrored older TanStack Query filter types that still included `fetchStatus` and `status` on these methods, even though TanStack Query's runtime always overwrote them (`fetchStatus: 'fetching'` / `status: 'pending'`) so those options never had any effect. Aligning with TanStack Query `5.105.1+` removes these non-functional fields from the filter types.

- b6d976b: Remove the experimental `source` metadata field from `RequestFnInfo` and `requestFn` calls introduced in `2.15.0-beta.8`, while keeping lazy `signal` forwarding for query requests.

## 2.15.0-beta.10

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.

## 2.15.0-beta.9

### Patch Changes

- d1af027: Fix compatibility with `@tanstack/react-query@^5.100.14` by relying on TypeScript's built-in `NoInfer` type instead of importing `NoInfer` from TanStack Query.

## 2.15.0-beta.8

### Minor Changes

- 0da32c6: Expose request source metadata on `requestFn` calls. Query requests now include the original TanStack Query function context, mutation requests include variables and the computed mutation key, and direct operation calls are marked as invokes.

## 2.15.0-beta.7

### Minor Changes

- f43bc5c: When an operation has only optional parameters, the imperative operation function now accepts `QueryFnOptions` (e.g. `signal`, `meta`) without requiring a `parameters` argument. This matches how optional request fields are already handled for hooks and improves typing for direct `qraft.<service>.<operation>(…)` calls.
- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
- 55a23fd: Updated the openapi-typescript package to the current compatible version.

## 2.15.0-beta.6

## 2.15.0-beta.5

## 2.15.0-beta.4

## 2.15.0-beta.3

## 2.15.0-beta.2

## 2.15.0-beta.1

### Patch Changes

- 7074f50: Fix incorrect overload order in `ServiceOperationUseQuery` and `ServiceOperationUseInfiniteQuery` interfaces. The overloads were swapped, causing TypeScript to incorrectly infer return types. Now the first overload correctly handles cases with `initialData` (returns `DefinedUseQueryResult`), and the second handles cases without it (returns `UseQueryResult`).

## 2.15.0-beta.0

## 2.14.0

## 2.13.0

## 2.12.0

## 2.11.0

### Minor Changes

- 56f4ae9: Added `getMutationCache()` method to query client operations.

## 2.10.2

## 2.10.1

### Patch Changes

- 4618a66: Clarify `RequestFnInfo` type by adding missing `readonly` modifiers for consistency and correctness.

## 2.10.0

## 2.9.0

## 2.8.0

### Minor Changes

- 6419f64: Update `peerDependency` to `@tanstack/react-query@^5.80.0` due to breaking changes in the `UseSuspenseInfiniteQueryOptions` interface.

## 2.7.2

### Patch Changes

- e45cdda: Moved `UseSuspenseInfiniteQueryOptions` type import from `@tanstack/react-query` to `@openapi-qraft/tanstack-query-react-types` and optimized generic parameters order for better compatibility with TanStack Query versions 5.79.2 and earlier.

## 2.7.1

## 2.7.0

## 2.6.4

## 2.6.3

## 2.6.2

### Patch Changes

- 41e2181: Added support for `meta` and `signal` for mutating operations.

## 2.6.2-beta.0

### Patch Changes

- 41e2181: Added support for `meta` and `signal` for mutating operations.

## 2.6.1

## 2.6.0

### Minor Changes

- c71e7f9: ### Multiple API Client Generation
  - Added support for generating multiple custom API client functions for a single OpenAPI specification with the new `--create-api-client-fn` option
  - Improved modularity by allowing the creation of API clients with specific sets of services and callbacks
  - Enhanced type inference by removing generic type parameters from `qraftAPIClient` function, making it more user-friendly

  #### Breaking Changes
  - Removed generic type parameters from `qraftAPIClient` function - types are now automatically inferred from arguments
  - Updated return type of `createAPIClient` which may require changes to code that references this type in contexts or variables
    - Added a migration guide and codemod script to help users update their code to the new API

## 2.5.0

## 2.5.0-beta.3

## 2.5.0-beta.2

## 2.5.0-beta.1

## 2.5.0-beta.0

## 2.4.1

## 2.4.0

## 2.3.2

### Patch Changes

- 1741d74: Allow the use of fetch\* query methods without optional parameters when appropriate.
- cae8247: Allow read-only objects to be used as query and body parameters in client methods.

## 2.3.1

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

## 2.3.1-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

## 2.3.0

## 2.2.3

## 2.2.2

## 2.2.1

### Patch Changes

- 92de06c: Added support for the verbatimModuleSyntax option in the TypeScript configuration.

## 2.2.0

## 2.1.2

### Patch Changes

- 168b761: Improve types inferring on Infinite Queries

## 2.1.1

### Patch Changes

- 8a52230: Enhanced type consistency: now, in addition to the standard errors declared in the OpenAPI Document, all methods and
  hook-off mutations will also return the `Error` type.

## 2.1.0

## 2.1.0-beta.0

## 2.0.2

### Patch Changes

- 45f756b: Declared `@tanstack/*` modules as peer dependencies to ensure correct package resolution.

## 2.0.1

## 2.0.1-beta.0

## 2.0.0

### Minor Changes

- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.

### Patch Changes

- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.
- 34ff132: Added support for `void` and `undefined` arguments in mutation operations and `setQueryData`.

## 2.0.0-next.19

## 2.0.0-next.18

## 2.0.0-next.17

### Minor Changes

- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.

## 2.0.0-next.16

## 2.0.0-next.15

## 2.0.0-next.14

### Patch Changes

- 34ff132: Added support for `void` and `undefined` arguments in mutation operations and `setQueryData`.

## 2.0.0-next.13

## 2.0.0-next.12

## 2.0.0-next.11

### Patch Changes

- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.

## 2.0.0-next.10

## 2.0.0-next.9

## 2.0.0-next.8
