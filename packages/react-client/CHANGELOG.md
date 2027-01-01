# @openapi-qraft/react

## 2.15.0-beta.15

### Minor Changes

- d97d5c9: Reduce `@openapi-qraft/react` package size, runtime bundle footprint, and improve tree-shaking & code-splitting across usage patterns:
  - Add direct `./qraftAPIClient` and `./qraftReactAPIClient` subpath exports in `@openapi-qraft/react` so non-React and server-side consumers can import `qraftAPIClient` without crossing the `'use client'` boundary or resolving `react`.
  - Split internal `requestFn` helpers into dedicated `baseRequestFn`, `urlSerializer`, and `bodySerializer` modules while keeping full root-entry re-exports and moving `RequestFn*` / `OperationSchema` / `HeadersOptions` type imports to `@openapi-qraft/tanstack-query-react-types` directly.
  - Decouple internal runtime modules for cleaner tree-shaking and ESM code-splitting: move `queryClient` assertions out of `qraftAPIClient` into `queryClient`-requiring helpers, separate standard vs. infinite query execution and `pageParam` merging (`qraftQueryFn` / `qraftInfiniteQueryFn`, `prepareQueryParameters` / `prepareInfiniteQueryParameters`), separate `resolveQueryOptions` / `resolveMutationOptions` binding primitives from `composeQueryOptions` / `composeMutationOptions`, extract framework-agnostic `createSecureRequestFn`, and streamline `bodySerializer`, `responseUtils`, `urlSerializer`, `mergeHeaders`, `composeQueryFilters`, `composeMutationFilters`, `Unstable_QraftSecureRequestFn`, `jwt-decode`, `qraftPredefinedParametersRequestFn`, and `operationInvokeFn`.
  - Exclude colocated test files from the published package and omit duplicated `sourcesContent` from JS/CJS sourcemaps (`sourcemapExcludeSources: true`, since `src/` is published alongside `dist/`), reducing the unpacked package size by ~25% and unifying Rollup into a single multi-entry build pass.
  - Update `@openapi-qraft/tanstack-query-react-plugin` to emit direct subpath imports (`@openapi-qraft/react/qraftAPIClient`, `@openapi-qraft/react/qraftReactAPIClient`, and `@openapi-qraft/react/callbacks/<name>`) instead of barrel imports in generated client factories (requires `@openapi-qraft/react` with the new subpath exports).

### Patch Changes

- 5818b0c: Support `QueryFnOptionsByQueryKey` in direct operation invoke signatures for write operations generated with `--queryable-write-operations`:
  - Add `ServiceOperationQueryableMutationFn` and `ServiceOperationMutationFnClientOptions` to `@openapi-qraft/tanstack-query-react-types` accepting `QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal> | ServiceOperationMutationFnOptions<TBody, TMutationParams, TMeta, TSignal>` (with non-`void`, `exactOptionalPropertyTypes`-safe `client` callback options), and add mutually exclusive `queryKey?: never` / `body?: never` guards to prevent conflicting options.
  - Update `@openapi-qraft/tanstack-query-react-plugin` codegen to emit `ServiceOperationQueryableMutationFn` for write operations when `--queryable-write-operations` is enabled (preserving `QueryParameters` when `operationInvokeFn` is included), while keeping non-queryable write operation signatures unchanged.
  - Update `operationInvokeFn` typing and strip `queryKey`/`body`/`parameters` cleanly before forwarding to `requestFn`, with runtime and type-level tests in `@openapi-qraft/react`.

- Updated dependencies [5818b0c]
- Updated dependencies [a63b49a]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.15

## 2.15.0-beta.14

### Patch Changes

- 79e910a: Improve infinite-query parameter/body merging and non-plain value handling:
  - Avoid unnecessary cloning when preparing query parameters: reuse `parameters` (and untouched nested groups such as `path` or `header`) by reference when possible. Custom `requestFn` implementations should treat `requestInfo.parameters` as readonly.
  - Treat only plain objects (`Object.prototype` or `null` prototype) as mergeable so `null`, arrays, `BodyInit` (`string`, `FormData`, `Blob`, `URLSearchParams`, `ArrayBuffer`, `ReadableStream`), and built-in instances are preserved instead of being coerced into `{}`.
  - Ignore `undefined` overrides for `pageParam.body` and parameter groups (preserving base values), shallow-merge plain-object bodies, and let other `pageParam.body` values override cleanly.
  - Preserve predefined headers in `qraftPredefinedParametersRequestFn` when callers pass `parameters.header` as a `Headers` instance or `[name, value]` tuple array, and support tuple-array `HeadersInit` entries in `mergeHeaders`.

- f06dd10: Support stricter TypeScript compiler flags (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations`) for published packages:
  - Fix `exactOptionalPropertyTypes` incompatibilities in `@openapi-qraft/tanstack-query-react-types` for `initialData: undefined` in `UnusedSkipToken` options, `initialPageParam: undefined` when all parameters are optional, `requestFn: undefined`, and `queryFn: undefined` / `mutationFn: undefined` (preserving mutual exclusion with `requestFn`/`baseUrl`), and reuse the exported `QueryFnOptions` type in `ServiceOperationMutation` to avoid duplicate types.
  - Omit own properties with `undefined` values when constructing internal request, query, and mutation option objects in `@openapi-qraft/react` (without weakening `RequestFnInfo` or `OperationSchema`), fix `noUncheckedIndexedAccess` checks (keeping the classic indexed loop in `requestFn.ts`), and add explicit return types for `isolatedDeclarations`.
  - Enable `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations` in `tsconfig.build.json` for `@openapi-qraft/react` and `@openapi-qraft/tanstack-query-react-types`.

- Updated dependencies [f06dd10]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.14

## 2.15.0-beta.13

### Patch Changes

- d3cb715: Emit explicit named callback imports from `@openapi-qraft/react/callbacks/index` instead of namespace barrel imports (`import * as allCallbacks` / `import type * as allCallbacks`) when generating `create-api-client.ts`:
  - Define `const allCallbacks = { ... } as const` (for `callbacks:all`) and `type AllCallbacks = { ... }` / `Record<never, never>` (for `callbacks:none` and subset callbacks).
  - Scope generated callback imports and `AllCallbacks` strictly to callbacks emitted across the generated service operations (respecting `--filter-callbacks`, operation types, and `@tanstack/react-query` `< 5.108.1` capability filtering).
  - Widen `APIUtilityClientServices` and the 2-argument `qraftAPIClient` overload constraint from `Pick<PartialServiceMethods, UtilityOperationCallbacks>` to `PartialServiceMethods` so clients with filtered callback subsets that exclude utility callbacks compile cleanly.

- Updated dependencies [3458c7f]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.13

## 2.15.0-beta.12

### Minor Changes

- daf7294: Add branded API client options generation and generic context typing for `qraftReactAPIClient`:
  - **`@openapi-qraft/tanstack-query-react-plugin`**:
    - Add `--create-api-client-options-fn [functionName] [options...]` (supporting `filename:<name>` and `brand:<all | requestFn,baseUrl,queryClient>`, repeatable for multiple option factories) to generate branded client options factory modules and types.
    - Add the `optionsFn:<name>` sub-option to `--create-api-client-fn` to bind generated API client factories and contexts to specific branded options types.
    - Update generated `*Context.ts`, `create-api-client.ts`, and `index.ts` files to type contexts with branded options, re-export generated options factories/types from `index.ts`, and pass typed contexts directly to `qraftReactAPIClient` without casts.
  - **`@openapi-qraft/react`**:
    - Add an optional third generic type parameter `Options extends CreateAPIQueryClientOptions = CreateAPIQueryClientOptions` to `qraftReactAPIClient` so it accepts `Context<Options | undefined>` (such as branded client options contexts) without type casts.
  - **`@qraft/plugin`**:
    - Update `parseConfigToArgs` and `QraftCommand` to support optional variadic CLI flags (`[arg...]`) and empty arrays or maps in Redocly configuration.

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

- 4353835: Add the `migrate-to-options-and-filters` jscodeshift codemod and bundle its configuration JSON schema in `@openapi-qraft/react`:
  - **Codemod (`@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.js`)**: Automatically migrates `@openapi-qraft/react` calls from legacy positional/filter signatures to the unified `options` and `filters` object API across hooks, imperative fetch methods, cache methods, `QueryClient` resolution, and context-based client factories.
  - **Unified Strict JSON Config & Schema**: Supports `--config <path>` with strict JSON validation, per-client `importSpecifiers` / `outputDir` / `factory` / `queryClient` configuration, and bundles `migrate-to-options-and-filters.schema.json` in `dist/codemods/` for editor autocompletion and validation.
  - **Legacy Codemods**: Bundles `migrate-to-v2-codemod.js` and `migrate-to-v2.6.0-codemod.js` in `dist/codemods/` via `@openapi-qraft/react-client-codemod`.

- c554ea1: **Breaking change:** Remove internal `OperationError<TError>` wrapping from `RequestFnResponse`'s server-error branch and pass `OperationError<TError>` from generated `ServiceOperationQueryFn` / `ServiceOperationMutationFn` signatures instead.

  Previously, `RequestFnResponse<TData, TError>` hardcoded the internal, non-overridable `OperationError<TError>` (`TError | Error`) on its server-error branch (`response: Response`), while generated direct-call operation signatures passed raw `TError`. As a result, overriding `OperationError` via `--override-import-type` did not apply cleanly to direct operation calls and leaked `| Error` onto server-error responses.
  - **Generated services & custom `OperationError` overrides:** Regenerate your service files after upgrading. Direct operation calls now use `OperationError<TError>` consistently with `fetchQuery` / `queryOptions` / `mutationOptions`, and narrowing `if (res.response && res.error)` yields your `OperationError<TError>` directly without `| Error` (you no longer need a custom `RequestFnResponse` override to propagate a custom `OperationError` on server responses).
  - **Custom / direct `requestFn` usage:** If you implement a custom generic `requestFn<TData, TError>(): Promise<RequestFnResponse<TData, TError>>` that returns `{ response, error: new Error(...) }` on the server-error branch without a cast, cast the return value to `RequestFnResponse<TData, TError>` or wrap the error accordingly. If you call `requestFn<TData, TError>` directly and expect `TError | Error` when `response` is present, pass `OperationError<TError>` as `TError`.

### Patch Changes

- d4ea325: Add the `--filter-callbacks <patterns...>` option to filter callback method types generated in service interfaces (`services/*.ts`) and prune unused imports:
  - **`@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli`**:
    - Support global modes: `all` (default), `none` (keeps only `schema` and `types`), `used` (union of callbacks across all `--create-api-client-fn` definitions), and explicit callback names or `micromatch` glob patterns with exclusions (e.g., `*Options`, `*,!use*`, `operationInvokeFn`).
    - Support per-operation rules by HTTP method and OpenAPI path via CLI (`'/files/** => queryOptions,infiniteQueryOptions'`, `'patch,delete /approval_policies/** => mutationOptions'`) and `redocly.yaml` (`x-openapi-qraft.filter-callbacks`), with optional global fallback and last-match-wins precedence.
    - Validate conflicts with `--create-api-client-fn`, failing with a clear error when an explicitly requested callback is excluded across all compatible operations, while respecting `--queryable-write-operations` and target `@tanstack/react-query` version capabilities.
  - **`@openapi-qraft/react`**:
    - Relax `OperationDeclaration` so generated service operations remain type-compatible with `qraftAPIClient` when `operationInvokeFn` is filtered out.

- 3f345f5: Ignore explicit `queryKey: undefined` and `mutationKey: undefined` in query and mutation filter composers so filters fall back to the operation's base key instead of passing `undefined` keys to TanStack Query.
- 98e7ab9: Remove `Buffer` dependency from internal JWT decoding (`jwtDecode`), using `atob` with `TextDecoder` / `decodeURIComponent` UTF-8 decoding and Latin-1 fallback for browser and edge runtime compatibility.
- f6a26eb: Remove the redundant `Callbacks extends ServiceMethods` overload from `qraftReactAPIClient`, which was completely covered by the `Callbacks extends PartialServiceMethods` overload.
- a31b65f: Simplify internal `OperationDeclaration` type constraint by removing the redundant `Partial<Record<..., any>>` intersection from `OperationDeclaration[QraftServiceOperationsToken]` and narrowing `types: any` to `types: unknown`, reducing type-checking overhead on `UnionServiceOperationsDeclaration`.
- Updated dependencies [18722df]
- Updated dependencies [4276d3a]
- Updated dependencies [e64aa31]
- Updated dependencies [2cb22fe]
- Updated dependencies [acd81e0]
- Updated dependencies [c554ea1]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.12

## 2.15.0-beta.11

### Patch Changes

- 7280c6e: Forward `meta` from TanStack Query's `MutationFunctionContext` to `requestFn` in `useMutation`.
- b6d976b: Remove the experimental `source` metadata field from `RequestFnInfo` and `requestFn` calls introduced in `2.15.0-beta.8`, while keeping lazy `signal` forwarding for query requests.
- Updated dependencies [2440e9a]
- Updated dependencies [b6d976b]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.11

## 2.15.0-beta.10

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.10

## 2.15.0-beta.9

### Patch Changes

- d1af027: Fix compatibility with `@tanstack/react-query@^5.100.14` by relying on TypeScript's built-in `NoInfer` type instead of importing `NoInfer` from TanStack Query.
- Updated dependencies [d1af027]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.9

## 2.15.0-beta.8

### Minor Changes

- 0da32c6: Expose request source metadata on `requestFn` calls. Query requests now include the original TanStack Query function context, mutation requests include variables and the computed mutation key, and direct operation calls are marked as invokes.
- c993e89: Clarify and narrow the type surface of context-based React API clients.

  Context-based clients created without options remain the React-friendly static
  hooks client: create them outside components, provide `queryClient`, `requestFn`,
  and `baseUrl` through the generated React Context, and call hooks inside
  components.

  When the same context-based factory is called with an explicit options object,
  including the full `queryClient`, `requestFn`, and `baseUrl` set, it now exposes
  only method callbacks and operation calls. React hooks are intentionally omitted
  from that runtime-configured surface so the API does not encourage creating a
  hooks client during a component render. This keeps hook usage tied to the static
  client shape that React Compiler can reason about, while still allowing callback
  code to build a method-only client from the current Context value for cache
  updates, invalidation, and imperative request methods.

### Patch Changes

- Updated dependencies [0da32c6]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.8

## 2.15.0-beta.7

### Minor Changes

- f43bc5c: When an operation has only optional parameters, the imperative operation function now accepts `QueryFnOptions` (e.g. `signal`, `meta`) without requiring a `parameters` argument. This matches how optional request fields are already handled for hooks and improves typing for direct `qraft.<service>.<operation>(…)` calls.
- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.

### Patch Changes

- Updated dependencies [f43bc5c]
- Updated dependencies [6a2f1ed]
- Updated dependencies [55a23fd]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.7

## 2.15.0-beta.6

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.15.0-beta.6

## 2.15.0-beta.5

### Minor Changes

- 37eaa3c: Add `context:` option to `--create-api-client-fn` for React Context-based API clients. Enables creating API clients outside components with static hooks, making them compatible with React Compiler optimization.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.15.0-beta.5

## 2.15.0-beta.4

### Patch Changes

- 04fb1bd: Fixed callback typing and client factory overload generation for partial callback clients.
  - Added `getMutationCache` to mutation state callback typing in `qraftAPIClient`, so it is available on generated
    clients when relevant callbacks are provided.
  - Fixed generated `createAPIClient` operation-client overloads to return `APIBasicQueryClientServices<..., Callbacks>`
    and `APIBasicClientServices<..., Callbacks>` (instead of incorrectly locking to `DefaultCallbacks`) for partial
    callback configurations.

- e22e6ce: Fix a mutation-related destructuring runtime error when `body` is missing.
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.4

## 2.15.0-beta.3

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.15.0-beta.3

## 2.15.0-beta.2

### Patch Changes

- 6fa60c4: Fix `body` handling for queryable write operations in `useQueries` and `useSuspenseQueries`.
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.2

## 2.15.0-beta.1

### Patch Changes

- Updated dependencies [7074f50]
  - @openapi-qraft/tanstack-query-react-types@2.15.0-beta.1

## 2.15.0-beta.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.15.0-beta.0

## 2.14.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.14.0

## 2.13.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.13.0

## 2.12.0

### Minor Changes

- cdc4bf3: Resolve unmet peerDependencies.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.12.0

## 2.11.0

### Minor Changes

- 56f4ae9: Added `getMutationCache()` method to query client operations.
- 7f63c73: getMutationCache() auto-sets `exact: false` for base filters

  When calling `getMutationCache().find()` or `getMutationCache().findAll()` without providing `parameters` or
  `mutationKey` filters, the `exact` option is now automatically set to `false`.

  **Why this change?**

  TanStack Query sets `exact: true` by default for mutation filters. Without this automatic override,
  no mutations would match when using only predicate functions or no filters at all,
  since the base mutation key wouldn't match exactly against specific mutation instances.

  **Example:**

  ```ts
  // Returns all mutations for the endpoint due to auto-set exact: false
  const mutations = qraft.entities.postEntitiesIdDocuments
    .getMutationCache()
    .findAll();
  ```

  This ensures that predicate-based filtering and endpoint-wide mutation searches work as expected.

### Patch Changes

- Updated dependencies [56f4ae9]
  - @openapi-qraft/tanstack-query-react-types@2.11.0

## 2.10.2

### Patch Changes

- 2a4db33: Refactored parameter preparation logic for queryable write operations to correctly handle body parameters in both regular and infinite queries. The update extracts shared logic into a reusable utility and ensures consistent parameter handling across all affected query methods.
  - @openapi-qraft/tanstack-query-react-types@2.10.2

## 2.10.1

### Patch Changes

- Updated dependencies [4618a66]
  - @openapi-qraft/tanstack-query-react-types@2.10.1

## 2.10.0

### Minor Changes

- ea029f5: Refactor `getQueryString` function to use native `URLSearchParams` instead of custom implementation for better maintainability.

### Patch Changes

- 16e68c8: Fix URL serialization using `encodeURIComponent` instead of `encodeURI` to avoid issues with slash serialization in path parameters.
  - @openapi-qraft/tanstack-query-react-types@2.10.0

## 2.9.0

### Minor Changes

- 8f0b86a: Enable all hooks to automatically retrieve the QueryClient from the `<QueryClientProvider />` context instead of requiring it to be passed in explicitly when the API Client created.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.9.0

## 2.8.0

### Minor Changes

- 6419f64: Update `peerDependency` to `@tanstack/react-query@^5.80.0` due to breaking changes in the `UseSuspenseInfiniteQueryOptions` interface.

### Patch Changes

- Updated dependencies [6419f64]
  - @openapi-qraft/tanstack-query-react-types@2.8.0

## 2.7.2

### Patch Changes

- e45cdda: Moved `UseSuspenseInfiniteQueryOptions` type import from `@tanstack/react-query` to `@openapi-qraft/tanstack-query-react-types` and optimized generic parameters order for better compatibility with TanStack Query versions 5.79.2 and earlier.
- Updated dependencies [e45cdda]
  - @openapi-qraft/tanstack-query-react-types@2.7.2

## 2.7.1

### Patch Changes

- e69c2f4: Simplify `requestFn` parameter for the `createSecureRequest()`.
  - @openapi-qraft/tanstack-query-react-types@2.7.1

## 2.7.0

### Minor Changes

- c990dc0: Updated the generated services to always import types from `@tanstack/react-query` instead of `@tanstack/query-core`.
  This simplifies the generated code and makes it easier to override types if needed.

### Patch Changes

- 098bab3: Make the type of the input `requestFn` parameter more flexible.
- 0df9921: Fix the handling of the external abort signal for the `requestInfo` in the `createSecureRequest()` function.
  - @openapi-qraft/tanstack-query-react-types@2.7.0

## 2.6.4

### Patch Changes

- c796132: Ensure `resolveResponse` always **resolves** promises.

  This change modifies the `resolveResponse` function to always return a resolved Promise
  rather than rejecting when no `responsePromise` is provided. This brings the function's
  behavior in line with the `requestFn` pattern, ensuring consistent error handling.
  - @openapi-qraft/tanstack-query-react-types@2.6.4

## 2.6.3

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.6.3

## 2.6.2

### Patch Changes

- Updated dependencies [41e2181]
  - @openapi-qraft/tanstack-query-react-types@2.6.2

## 2.6.2-beta.0

### Patch Changes

- Updated dependencies [41e2181]
  - @openapi-qraft/tanstack-query-react-types@2.6.2-beta.0

## 2.6.1

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.6.1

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

### Patch Changes

- Updated dependencies [c71e7f9]
  - @openapi-qraft/tanstack-query-react-types@2.6.0

## 2.5.0

### Minor Changes

- 8b7e980: Added support for generating query hooks for writable HTTP methods via `--queryable-write-operations` option.
- c9afb3b: Generate `null` type and return `null` data for the empty (204) responses instead of an empty object `{}`.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.5.0

## 2.5.0-beta.3

### Minor Changes

- c9afb3b: Generate `null` type and return `null` data for the empty (204) responses instead of an empty object `{}`.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.5.0-beta.3

## 2.5.0-beta.2

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.5.0-beta.2

## 2.5.0-beta.1

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.5.0-beta.1

## 2.5.0-beta.0

### Minor Changes

- 8b7e980: Added support for generating query hooks for writable HTTP methods via `--queryable-write-operations` option.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.5.0-beta.0

## 2.4.1

### Patch Changes

- 70518c4: Fixed error handling issues with `<QraftSecureRequestFn/>` by implementing dedicated error rejection handling instead of incorrectly using the same resolver for both success and error cases.
  - @openapi-qraft/tanstack-query-react-types@2.4.1

## 2.4.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.4.0

## 2.3.2

### Patch Changes

- Updated dependencies [1741d74]
- Updated dependencies [cae8247]
  - @openapi-qraft/tanstack-query-react-types@2.3.2

## 2.3.1

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

- Updated dependencies [37fbcd3]
  - @openapi-qraft/tanstack-query-react-types@2.3.1

## 2.3.1-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.
- Updated dependencies [37fbcd3]
  - @openapi-qraft/tanstack-query-react-types@2.3.1-provenance-test.0

## 2.3.0

### Minor Changes

- 50a784e: Handle primitive methods (toString, toJSON, etc.) in API client to avoid implicit errors.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.3.0

## 2.2.3

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.2.3

## 2.2.2

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.2.2

## 2.2.1

### Patch Changes

- 92de06c: Added support for the verbatimModuleSyntax option in the TypeScript configuration.
- Updated dependencies [92de06c]
  - @openapi-qraft/tanstack-query-react-types@2.2.1

## 2.2.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.2.0

## 2.1.2

### Patch Changes

- Updated dependencies [168b761]
  - @openapi-qraft/tanstack-query-react-types@2.1.2

## 2.1.1

### Patch Changes

- Updated dependencies [8a52230]
  - @openapi-qraft/tanstack-query-react-types@2.1.1

## 2.1.0

### Minor Changes

- 3da985f: Added support for React 19.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.1.0

## 2.1.0-beta.0

### Minor Changes

- 3da985f: Added support for React 19.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.1.0-beta.0

## 2.0.2

### Patch Changes

- Updated dependencies [45f756b]
  - @openapi-qraft/tanstack-query-react-types@2.0.2

## 2.0.1

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.1

## 2.0.1-beta.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.1-beta.0

## 2.0.0

### Major Changes

- 5b64278: Refactored service method generation in **OpenAPI Qraft v2** with improved DX, including full TSDoc support and optimized autocomplete performance.
- caff377: Removed the option to pass a `QueryClient` for hooks or methods.

  **Details**:
  This decision was made to streamline the developer experience and to reduce the potential for errors.
  - The `QueryClient` is no longer needed for methods like `qraft.<service>.<operation>.getQueryData(...)` and has been
    removed entirely.
    This change was made to simplify the API and avoid potential confusion.
  - The ability to pass an optional `QueryClient` for hooks has been removed.
  - Now, there is only one `QueryClient` instance associated with the `createAPIClient`.
    This ensures consistent data management throughout the project.

  **Impact**:
  - All hooks or methods that previously accepted an optional/required `QueryClient` should now rely on the single,
    consistent `QueryClient` associated with the `createAPIClient`.

- 2b0fb30: Return `{ data, error, response }` from `requestFn` Instead of `Promise.reject(error)`

  This change promotes stricter error handling within the application.

- 266611a: Enhance `createAPIClient` to accept `requestFn`, `baseUrl`, and optionally `queryClient`.
- 0aca269: Removed `QraftContext` in favor of enhanced functionality in `createAPIClient(...)`.

### Minor Changes

- 56687f3: Added support for calling `qraftAPIClient(...)` with `{ queryClient }`, enabling non-fetching actions like `resetQueries()`.
- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.
- 0b3cda1: Updated the `qraftAPIClient(...)` to return only the set of services corresponding to the methods for which callbacks were passed.
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

- a50253a: Responses with the `text/plain` content type are now always processed as plain text, without attempting to fallback to `JSON.parse`.
- 2099907: Enhanced usage of `parameters`
  in `getQueryData(...)`, `getInfiniteQueryData(...)`, `getMutationData(...)`, `getQueryKey(...)`,
  and `getInfiniteQueryKey(...)`. Now, when not all query parameters are optional (according to OpenAPI), the parameters
  can be omitted as the first argument.

### Patch Changes

- 4ef9ce0: Clarified `FetchInfiniteQueryOptions` type to align with the latest TanStack Query version (5.56.2).
- 057292f: Removed deprecated `mutationFn` and `queryFn` methods.
- 5b864e5: Improved parameter types for `useSuspenseInfiniteQuery(...)` and `useSuspenseQuery(...)`.
- 9dc1918: Simplified `TParams` type for conditional expressions.
- aff34d8: Made `RequestFnResponse` type more strict.
- 78638a5: Extended TSDoc generation for existing `useQuery`, `useMutation`, `useInfiniteQuery`, `useIsFetching` and `useIsMutating` hooks, now including detailed usage examples.
- 665a77d: Add `ensureQueryData` methods to `QueryOperationCallbacks`.
- 56191e1: Updated the `getQueryState(...)` function to support being invoked without parameters if they are not required. This enhancement simplifies the usage in scenarios where the parameters are optional, providing a more flexible API.
- 7e51026: Added the ability to call `getQueryKey`, `getMutationKey`, and similar non-request operations without providing `requestFn` or `baseUrl`
- bbcac65: Refined all types related to value in the `qraftPredefinedParametersRequestFn(...)` function.
- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.
- 1168760: Marked `RequestFnPayload` as deprecated in favor of `RequestFnInfo` for a more descriptive and consistent API.
- cfe7d0a: `createAPIClient` now allows calling `getInfiniteQueryKey()` without requiring `queryClient` in options.
- d804cb6: Added missing dist file for `qraftPredefinedParametersRequestFn`.
- Updated dependencies [8bbe14b]
- Updated dependencies [3ed94dc]
- Updated dependencies [34ff132]
  - @openapi-qraft/tanstack-query-react-types@2.0.0

## 2.0.0-next.19

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.0-next.19

## 2.0.0-next.18

### Patch Changes

- 665a77d: Add `ensureQueryData` methods to `QueryOperationCallbacks`.
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.18

## 2.0.0-next.17

### Minor Changes

- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.

### Patch Changes

- Updated dependencies [8bbe14b]
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.17

## 2.0.0-next.16

### Patch Changes

- cfe7d0a: `createAPIClient` now allows calling `getInfiniteQueryKey()` without requiring `queryClient` in options.
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.16

## 2.0.0-next.15

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.0-next.15

## 2.0.0-next.14

### Patch Changes

- Updated dependencies [34ff132]
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.14

## 2.0.0-next.13

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.0-next.13

## 2.0.0-next.12

### Minor Changes

- a50253a: Responses with the `text/plain` content type are now always processed as plain text, without attempting to fallback to `JSON.parse`.

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.0-next.12

## 2.0.0-next.11

### Patch Changes

- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.
- Updated dependencies [3ed94dc]
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.11

## 2.0.0-next.10

### Patch Changes

- @openapi-qraft/tanstack-query-react-types@2.0.0-next.10

## 2.0.0-next.9

### Patch Changes

- 4ef9ce0: Clarified `FetchInfiniteQueryOptions` type to align with the latest TanStack Query version (5.56.2).
- 9dc1918: Simplified `TParams` type for conditional expressions.
- 78638a5: Extended TSDoc generation for existing `useQuery`, `useMutation`, `useInfiniteQuery`, `useIsFetching` and `useIsMutating` hooks, now including detailed usage examples.
- 1168760: Marked `RequestFnPayload` as deprecated in favor of `RequestFnInfo` for a more descriptive and consistent API.
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.9

## 2.0.0-next.8

### Major Changes

- 5b64278: Refactored service method generation in **OpenAPI Qraft v2** with improved DX, including full TSDoc support and optimized autocomplete performance.

### Patch Changes

- 5b864e5: Improved parameter types for `useSuspenseInfiniteQuery(...)` and `useSuspenseQuery(...)`.
  - @openapi-qraft/tanstack-query-react-types@2.0.0-next.8

## 2.0.0-next.7

### Patch Changes

- aff34d8: Made `RequestFnResponse` type more strict.

## 2.0.0-next.6

### Patch Changes

- d804cb6: Added missing dist file for `qraftPredefinedParametersRequestFn`.

## 2.0.0-next.5

### Minor Changes

- 56687f3: Added support for calling `qraftAPIClient(...)` with `{ queryClient }`, enabling non-fetching actions like `resetQueries()`.

## 2.0.0-next.4

## 2.0.0-next.3

### Patch Changes

- 7e51026: Added the ability to call `getQueryKey`, `getMutationKey`, and similar non-request operations without providing `requestFn` or `baseUrl`

## 2.0.0-next.2

### Patch Changes

- 56191e1: Updated the `getQueryState(...)` function to support being invoked without parameters if they are not required. This enhancement simplifies the usage in scenarios where the parameters are optional, providing a more flexible API.
- bbcac65: Refined all types related to value in the `qraftPredefinedParametersRequestFn(...)` function.

## 2.0.0-next.1

### Minor Changes

- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

## 2.0.0-next.0

### Major Changes

- caff377: Removed the option to pass a `QueryClient` for hooks or methods.

  **Details**:
  This decision was made to streamline the developer experience and to reduce the potential for errors.
  - The `QueryClient` is no longer needed for methods like `qraft.<service>.<operation>.getQueryData(...)` and has been
    removed entirely.
    This change was made to simplify the API and avoid potential confusion.
  - The ability to pass an optional `QueryClient` for hooks has been removed.
  - Now, there is only one `QueryClient` instance associated with the `createAPIClient`.
    This ensures consistent data management throughout the project.

  **Impact**:
  - All hooks or methods that previously accepted an optional/required `QueryClient` should now rely on the single,
    consistent `QueryClient` associated with the `createAPIClient`.

- 2b0fb30: Return `{ data, error, response }` from `requestFn` Instead of `Promise.reject(error)`

  This change promotes stricter error handling within the application.

- 266611a: Enhance `createAPIClient` to accept `requestFn`, `baseUrl`, and optionally `queryClient`.
- 0aca269: Removed `QraftContext` in favor of enhanced functionality in `createAPIClient(...)`.

### Minor Changes

- 0b3cda1: Updated the `qraftAPIClient(...)` to return only the set of services corresponding to the methods for which callbacks were passed.
- 2099907: Enhanced usage of `parameters`
  in `getQueryData(...)`, `getInfiniteQueryData(...)`, `getMutationData(...)`, `getQueryKey(...)`,
  and `getInfiniteQueryKey(...)`. Now, when not all query parameters are optional (according to OpenAPI), the parameters
  can be omitted as the first argument.

### Patch Changes

- 057292f: Removed deprecated `mutationFn` and `queryFn` methods.

## 1.14.0

## 1.14.0-beta.5

## 1.14.0-beta.4

## 1.14.0-beta.3

## 1.14.0-beta.2

## 1.14.0-beta.0

## 1.13.1

## 1.13.0

### Minor Changes

- 6d35890: Improve `userQuery()` to support calling without `{}` as the first argument if all parameters are optional or no parameters are required.
- 39a159c: Improve `useMutation` to support calling `mutate()` or `mutateAsync()` without arguments if body or parameters are optional or `undefined`.

### Patch Changes

- 6eec6d9: Update import attributes syntax to use `with` instead of `assert`.
- 4e4a571: Add backward compatibility for `undefined` body mutations, allowing `useMutation` to support `mutate()` and `mutateAsync()` without arguments when the body is `undefined`.

## 1.13.0-beta.2

### Patch Changes

- 6eec6d9: Update import attributes syntax to use `with` instead of `assert`.

## 1.13.0-beta.1

### Patch Changes

- 4e4a571: Add backward compatibility for `undefined` body mutations, allowing `useMutation` to support `mutate()` and `mutateAsync()` without arguments when the body is `undefined`.

## 1.13.0-beta.0

### Minor Changes

- 6d35890: Improve `userQuery()` to support calling without `{}` as the first argument if all parameters are optional or no parameters are required.
- 39a159c: Improve `useMutation` to support calling `mutate()` or `mutateAsync()` without arguments if body or parameters are optional or `undefined`.

## 1.12.1

## 1.12.1-beta.0

## 1.12.0

### Minor Changes

- 225f7f4: feat: make `requestFn` optional if `queryFn` or `mutationFn` is specified in hooks.
- 9cd9909: Added CommonJS distribution support and various module resolution types.

### Patch Changes

- 8531e42: Fixed output type for `useQueries(...)` and `useSuspenseQueries(...)`.
- 7a50463: Fixed typing for `select(...)` in `useQuery(...)` and `useSuspenseQuery`.
- 7dff8fa: Fixed typing for `select(...)` in `useInfiniteQuery(...)` and `useSuspenseInfiniteQuery(...)`.

## 1.12.0-beta.2

### Patch Changes

- 8531e42: Fixed output type for `useQueries(...)` and `useSuspenseQueries(...)`.
- 7a50463: Fixed typing for `select(...)` in `useQuery(...)` and `useSuspenseQuery`.
- 7dff8fa: Fixed typing for `select(...)` in `useInfiniteQuery(...)` and `useSuspenseInfiniteQuery(...)`.

## 1.12.0-beta.1

### Minor Changes

- 225f7f4: feat: make `requestFn` optional if `queryFn` or `mutationFn` is specified in hooks.

## 1.12.0-beta.0

### Minor Changes

- 9cd9909: Added CommonJS distribution support and various module resolution types.

### Patch Changes

- 3d2dd60: Added initial implementation of `--operation-predefined-parameter` option

## 1.11.0-beta.5

### Patch Changes

- 7cf6ae1: revert: Export callbacks from the index

## 1.11.0-beta.4

### Minor Changes

- 3d4f489: Improved compatibility with CommonJS and enhanced type support across various IDEs.

## 1.11.0-beta.3

### Patch Changes

- 5a103b2: Do not bundle dist to maintain compatibility with Next.js Server Actions.

## 1.11.0-beta.2

### Patch Changes

- d77f53b: Use a single source `d.ts` file for all module formats

## 1.11.0-beta.1

### Patch Changes

- 3d2dd60: Added initial implementation of `--operation-predefined-parameter` option

## 1.11.0-beta.0

### Minor Changes

- 84fb5e9: Added CommonJS distribution support.
- de7ba93: `<QraftSecureRequestFn />` is now exported from the index.

## 1.10.1

## 1.10.1-beta.2

## 1.10.1-beta.1

## 1.10.1-beta.0

## 1.10.0

### Minor Changes

- 67c1432: Added the `<QraftSecureRequestFn />` component to enhance secure request handling. This component supports
  multiple authentication methods including API Key, Basic, Bearer, and Cookie authentication. Integrates seamlessly with
  QraftContext for secure API requests.

## 1.9.0

## 1.8.0

### Minor Changes

- 7d4402e: Direct OpenAPI method invocation capability added to Qraft. Users can now perform GET, POST, and other HTTP operations on OpenAPI endpoints without using TanStack Query, specifying necessary parameters and base URLs.

## 1.7.0

### Minor Changes

- 8e8ee11: `ServiceOperation` type has been moved to `/service-operation` and separated out

### Patch Changes

- 56ea791: Added support for a non-exact Query Key in Query Filters

## 1.6.0

## 1.5.0

### Minor Changes

- 5c965ab: Unified QueryKey for Infinite and regular Queries: `[TSchema & { infinite: boolean}, TParams]`
- 8db4067: Added support for `QueryClient.getQueriesData(...)` method

### Patch Changes

- c761191: Added support for `QueryClient.setQueriesData(...)` method
- bf43192: feature: add support for `QueryClient.getQueryState(...)` method

## 1.4.0

### Minor Changes

- 6343a8d: Added support for `QueryClient.isMutating(...)` method
- b297c10: Unified `composeMutationKey(...)` to return the same key structure as `composeQueryKey(...)` if no parameters are passed
- 42a0b11: Added support for `QueryClient.removeQueries(...)` method

### Patch Changes

- 34fd459: Fixed `fetchQuery(...)` documentation

## 1.3.2

### Patch Changes

- cc36283: Republished

## 1.3.1

### Patch Changes

- df98bc2: Fixed issue with `fetch(this, ...)`

## 1.3.0

### Minor Changes

- 7c81509: Add support for `QueryClient.fetchInfiniteQuery(...)` and `QueryClient.prefetchInfiniteQuery(...)` methods
- 8e47c05: Simplified `QueryClient.setQueryData(...)` API
- 48e662d: Added support for `QueryClient.fetchQuery(...)` method
- 315883b: Changed `requestFn(...)` API to simplify the usage
- d48a40e: Renamed the `request` property to `requestFn` for `QraftContext.value`

### Patch Changes

- 472ae32: Added support for `QueryClient.prefetchQuery(...)` method

## 1.2.0

### Minor Changes

- d52d96e: Simplified `QraftContext` API

## 1.1.5

### Patch Changes

- 1f7c029: Added support for `useIsFetching(...)` hook
- 8c833ec: Added support for `QueryClient.isFetching(...)` method
- e8861a3: Added support for `QueryClient.refetchQueries(...)` method

## 1.1.4

### Patch Changes

- 3268dd6: Added support for `QueryClient.resetQueries(...)` method

## 1.1.3

### Patch Changes

- 1f2f7ea: Fix release

## 1.1.2

### Patch Changes

- 2d92043: feature: add support for `cancelQueries` method

## 1.1.1

### Patch Changes

- cd51935: docs: Update docs
- 1674847: refactor: optimize TanStack type imports

## 1.1.0

### Minor Changes

- 2cacc3b: feature: Add the use of `queryKey` as an alternative to `parameters`.
- 546b9c8: feature: Add support for `invalidateQueries(..)` method
- f120ba7: feature: Improve error handling with the fallback to text error

## 1.0.10

### Patch Changes

- 52eaba7: feature: Add the use of `QueryClient` to `QraftContext.value`

## 1.0.9

### Patch Changes

- e482dbe: chore: Remove `DeepReadonly<TParams>`

## 1.0.8

### Patch Changes

- 9018be7: feature: Add support for `useQueries(..)` hook

## 1.0.7

### Patch Changes

- bf0c4c7: chore: Add 'use client' to `QraftContext.ts`
- 26980c7: docs: Update README.md

## 1.0.6

### Patch Changes

- 128465a: refactor: Change npm "files"

## 1.0.5

### Patch Changes

- 3694231: refactor: Optimize types

## 1.0.4

### Patch Changes

- c02aade: feature: Improve `queryFn({queryKey})` usage and handling
- d3420eb: feature: Add `method` to `queryKey`
- ab3ac31: feature: Add services output types: `types={parameters, data, error, body}`

## 1.0.3

### Patch Changes

- 179fdaf: docs: Update README with `useQueries` hook

## 1.0.2

### Patch Changes

- 16cf4df: Update README
- dbf1bdc: feature: Add support for `useQueries(..)` hook

## 1.0.1

### Major Changes

- c545cb2: chore: First release of the `@openapi-qraft/*` packages.

### Patch Changes

- 269e464: feature: Add support for `useSuspenseQuery(..)` hook
- 8f0359d: Add a 'use client' header for compatibility with Next.js /app
- 0640daf: feature: Add support for `useMutationState(..)` hook
- ddb4d87: docs: Update README
- cc93fc3: feature: Add support for `useSuspenseInfiniteQuery(..)` hook
- 2509822: refactor: `getMutationKey` type, and change key composition logic if parameters are `undefined`
- fb6b450: chore: Bump

## 1.0.0-beta.6

### Patch Changes

- 75dbf6f: feature: add support of `useMutationState(..)` hook
- 1ae85df: refactor: `getMutationKey` type and composed key if parameters are `undefined`

## 1.0.0-beta.5

### Patch Changes

- cd66c2e: feature: add support of `useSuspenseQuery(..)` hook
- 1b93dc7: feature: add support of `useSuspenseInfiniteQuery(..)` hook

## 1.0.0-beta.4

### Patch Changes

- c940886: Add 'use client' header for Next.js /app compatibility

## 1.0.0-beta.3

### Patch Changes

- ab8d154: Update README

## 1.0.0-beta.2

### Patch Changes

- 9bf6a4c: republish

## 1.0.0-beta.1

### Major Changes

- 2034eba: First release of the `@openapi-qraft/*` packages.
