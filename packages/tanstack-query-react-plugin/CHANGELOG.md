# @openapi-qraft/tanstack-query-react-plugin

## 2.15.0-beta.15

### Minor Changes

- 5818b0c: Support `QueryFnOptionsByQueryKey` in direct operation invoke signatures for write operations generated with `--queryable-write-operations`:
  - Add `ServiceOperationQueryableMutationFn` and `ServiceOperationMutationFnClientOptions` to `@openapi-qraft/tanstack-query-react-types` accepting `QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal> | ServiceOperationMutationFnOptions<TBody, TMutationParams, TMeta, TSignal>` (with non-`void`, `exactOptionalPropertyTypes`-safe `client` callback options), and add mutually exclusive `queryKey?: never` / `body?: never` guards to prevent conflicting options.
  - Update `@openapi-qraft/tanstack-query-react-plugin` codegen to emit `ServiceOperationQueryableMutationFn` for write operations when `--queryable-write-operations` is enabled (preserving `QueryParameters` when `operationInvokeFn` is included), while keeping non-queryable write operation signatures unchanged.
  - Update `operationInvokeFn` typing and strip `queryKey`/`body`/`parameters` cleanly before forwarding to `requestFn`, with runtime and type-level tests in `@openapi-qraft/react`.

- d97d5c9: Reduce `@openapi-qraft/react` package size, runtime bundle footprint, and improve tree-shaking & code-splitting across usage patterns:
  - Add direct `./qraftAPIClient` and `./qraftReactAPIClient` subpath exports in `@openapi-qraft/react` so non-React and server-side consumers can import `qraftAPIClient` without crossing the `'use client'` boundary or resolving `react`.
  - Split internal `requestFn` helpers into dedicated `baseRequestFn`, `urlSerializer`, and `bodySerializer` modules while keeping full root-entry re-exports and moving `RequestFn*` / `OperationSchema` / `HeadersOptions` type imports to `@openapi-qraft/tanstack-query-react-types` directly.
  - Decouple internal runtime modules for cleaner tree-shaking and ESM code-splitting: move `queryClient` assertions out of `qraftAPIClient` into `queryClient`-requiring helpers, separate standard vs. infinite query execution and `pageParam` merging (`qraftQueryFn` / `qraftInfiniteQueryFn`, `prepareQueryParameters` / `prepareInfiniteQueryParameters`), separate `resolveQueryOptions` / `resolveMutationOptions` binding primitives from `composeQueryOptions` / `composeMutationOptions`, extract framework-agnostic `createSecureRequestFn`, and streamline `bodySerializer`, `responseUtils`, `urlSerializer`, `mergeHeaders`, `composeQueryFilters`, `composeMutationFilters`, `Unstable_QraftSecureRequestFn`, `jwt-decode`, `qraftPredefinedParametersRequestFn`, and `operationInvokeFn`.
  - Exclude colocated test files from the published package and omit duplicated `sourcesContent` from JS/CJS sourcemaps (`sourcemapExcludeSources: true`, since `src/` is published alongside `dist/`), reducing the unpacked package size by ~25% and unifying Rollup into a single multi-entry build pass.
  - Update `@openapi-qraft/tanstack-query-react-plugin` to emit direct subpath imports (`@openapi-qraft/react/qraftAPIClient`, `@openapi-qraft/react/qraftReactAPIClient`, and `@openapi-qraft/react/callbacks/<name>`) instead of barrel imports in generated client factories (requires `@openapi-qraft/react` with the new subpath exports).

### Patch Changes

- a63b49a: Align 2nd `client` callback parameter typing in `ServiceOperationMutationFn` and `ServiceOperationQueryFn`:
  - Add `ServiceOperationQueryFnClientOptions` in `@openapi-qraft/tanstack-query-react-types` (including `baseUrl?: string`, `parameters?: never` for no-parameter operations, and `Exclude<TParams, undefined>` for optional parameters) and use it for the 2nd `client` argument in `ServiceOperationQueryFn` as well as composing `ServiceOperationMutationFnClientOptions` on top of it.
  - Use `ServiceOperationMutationFnClientOptions` for the 2nd `client` argument in `ServiceOperationMutationFn` so passing `requestFn` (or inline callbacks accessing `options.parameters` / `options.baseUrl`) works for all-optional, multipart, and no-body operations, including under `exactOptionalPropertyTypes: true`.

- 927942f: Extract shared `parseBooleanOption` CLI boolean argument parser to `@qraft/plugin/lib/parseBooleanOption` and reuse it across `@qraft/asyncapi-typescript-plugin` and `@openapi-qraft/tanstack-query-react-plugin`.
- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/plugin@1.0.0-beta.14
  - @openapi-qraft/plugin@2.15.0-beta.15
  - @qraft/cli-utils@1.0.0-beta.14

## 2.15.0-beta.14

### Minor Changes

- f643e92: Add opt-in `--isolated-declarations [bool]` CLI option (default `false`) to emit explicit TypeScript `--isolatedDeclarations`-compatible type annotations across all 4 affected generated surfaces while keeping default generated output completely unchanged:
  - `services/index.ts` (`export const services: { readonly ... }`)
  - deprecated `export const <name>Service: { readonly ... }`
  - client factory `DefaultCallbacks` and `AllCallbacks` explicit `{ readonly <cb>: typeof <cb>; ... }` type literals
  - generated React context exports (`import type { Context } from 'react'` with `Context as ReactContext` aliasing on collision, plus explicit `: Context<...>` annotation)

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.14
- @qraft/cli-utils@1.0.0-beta.13
- @qraft/plugin@1.0.0-beta.13

## 2.15.0-beta.13

### Minor Changes

- 8da9eab: Extend `--service-object-exports` to a 3-mode option (`deprecated | true | false`) and tighten `[bool]` CLI option validation:
  - Change `--service-object-exports [mode]` to accept `'deprecated'` (default), `'true'`, or `'false'`:
    - `deprecated` _(default)_: emits `export const <name>Service` and `export type Services` with `@deprecated` JSDoc warnings.
    - `true`: emits `export const <name>Service` and `export type Services` without `@deprecated` JSDoc warnings.
    - `false` _(recommended)_: omits `export const <name>Service`, `export type Services`, and the `export type { Services }` re-export in the root `index.ts` (while keeping `export interface <Name>Service` and individual operation exports).
  - Tighten validation of `[bool]` CLI options so `parseBooleanOption` rejects non-boolean values instead of silently treating them as `true`.

- 3458c7f: Add `QraftServiceOperation` interface and widen `OperationSchema` `mediaType`/`security` to `readonly string[]` so generated `services/index.ts` emits compact `as const` exports without explicit `typeof` annotations, improving IDE Find Usages experience while preserving `declaration: true` compatibility.
- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- d3cb715: Emit explicit named callback imports from `@openapi-qraft/react/callbacks/index` instead of namespace barrel imports (`import * as allCallbacks` / `import type * as allCallbacks`) when generating `create-api-client.ts`:
  - Define `const allCallbacks = { ... } as const` (for `callbacks:all`) and `type AllCallbacks = { ... }` / `Record<never, never>` (for `callbacks:none` and subset callbacks).
  - Scope generated callback imports and `AllCallbacks` strictly to callbacks emitted across the generated service operations (respecting `--filter-callbacks`, operation types, and `@tanstack/react-query` `< 5.108.1` capability filtering).
  - Widen `APIUtilityClientServices` and the 2-argument `qraftAPIClient` overload constraint from `Pick<PartialServiceMethods, UtilityOperationCallbacks>` to `PartialServiceMethods` so clients with filtered callback subsets that exclude utility callbacks compile cleanly.

- 794e392: Reject generated filename collisions and invalid helper/client filenames:
  - Validate `--create-api-client-options-fn` and `--create-api-client-fn` filenames as flat path segments, rejecting path separators, `.`/`..`, and extra colons across sub-options.
  - Apply reserved generated filename checks and case-insensitive uniqueness checks consistently across options, client, and context filenames, including early collision checks against `create-predefined-parameters-request-fn` and `--openapi-types-file-name`.
  - Detect case-insensitive duplicate generated output paths across plugins in `QraftCommand` and `writeGeneratorFiles` before any directory cleanup or file writes (throwing `QraftCliError` with `ERR_DUPLICATE_GENERATED_FILE`).
  - Note: Because collision detection is now always case-insensitive across all platforms, configurations with case-only colliding filenames that previously appeared to work on case-sensitive filesystems (e.g. Linux) will now fail with an error.

- 43bbe62: Separate logical sections (imports, service interface, operations, service object, and operation types) in generated service files with blank lines via `astSectionsToString`.
- b2f59be: Tighten generated non-branded `createAPIClient` basic overloads with mutually exclusive `?: never` properties (`CreateAPIBasicQueryClientOptions & { requestFn?: never; baseUrl?: never }` and `CreateAPIBasicClientOptions & { queryClient?: never }`) to prevent wider non-literal option objects with invalid or incomplete fields from silently falling back to a basic overload.

  This is a soft breaking change at type-checking time for callers passing wider non-literal config objects (for example, an object containing both `queryClient` and `baseUrl` without `requestFn`, or an invalid `requestFn`) that previously matched a basic overload by accident.

- 60a1bf9: Unify generated filename validation primitives in `@qraft/plugin`, detect cross-plugin `.ts`/`.d.ts` TypeScript module stem collisions in `validateUniqueGeneratorFilePaths`, and remove cross-plugin `openapiTypesFileName` coupling from `@openapi-qraft/tanstack-query-react-plugin`.
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @qraft/plugin@1.0.0-beta.12
  - @openapi-qraft/plugin@2.15.0-beta.13
  - @qraft/cli-utils@1.0.0-beta.12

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

- d4ea325: Add the `--filter-callbacks <patterns...>` option to filter callback method types generated in service interfaces (`services/*.ts`) and prune unused imports:
  - **`@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli`**:
    - Support global modes: `all` (default), `none` (keeps only `schema` and `types`), `used` (union of callbacks across all `--create-api-client-fn` definitions), and explicit callback names or `micromatch` glob patterns with exclusions (e.g., `*Options`, `*,!use*`, `operationInvokeFn`).
    - Support per-operation rules by HTTP method and OpenAPI path via CLI (`'/files/** => queryOptions,infiniteQueryOptions'`, `'patch,delete /approval_policies/** => mutationOptions'`) and `redocly.yaml` (`x-openapi-qraft.filter-callbacks`), with optional global fallback and last-match-wins precedence.
    - Validate conflicts with `--create-api-client-fn`, failing with a clear error when an explicitly requested callback is excluded across all compatible operations, while respecting `--queryable-write-operations` and target `@tanstack/react-query` version capabilities.
  - **`@openapi-qraft/react`**:
    - Relax `OperationDeclaration` so generated service operations remain type-compatible with `qraftAPIClient` when `operationInvokeFn` is filtered out.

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

- 16246f3: Decouple `services/index.ts` from aggregating service objects and make service object exports configurable:
  - Switch generated `services/index.ts` to per-operation imports with unique local aliases (preserving original operation keys, `typeof` annotations for `declaration: true` / `TS4023` safety, and `export type Services`).
  - Add the `--service-object-exports [bool]` option (default: `true`; disable via `--service-object-exports false` or Redocly config `service-object-exports: false`) to control whether the aggregating `export const <name>Service = { ... } as const;` object is emitted in generated service files while preserving `export interface <Name>Service` and individual operation exports, reducing generated code/exports without relying on bundler tree-shaking heuristics.
  - Mark the default aggregating `export const <name>Service` export with a `@deprecated` JSDoc tag recommending importing individual operations directly.
  - Support boolean `false` values in Redocly YAML configuration (`parseConfigToArgs` / `QraftCommand`) for optional `[bool]` CLI options while keeping plain boolean toggle flags working when set to `false`.

- d4ea325: Unify `=>` as the primary separator for path-based CLI options and improve glob/method parsing:
  - **`@openapi-qraft/plugin` / `@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli` / `@qraft/cli`**:
    - Support `=>` (with surrounding spaces) as the primary separator for `--filter-callbacks` (`<operationPattern> => <callbacks>`), `--operation-predefined-parameters` (`<operationPattern> => <params>`), and `--operation-name-modifier` (`<operationPattern> => <regex> => <replacement>`), cleanly supporting OpenAPI paths containing `:` (e.g., `post /v1/items:query => useQuery`).
    - Keep full backward compatibility with legacy `:` (and `==>`) syntax; emit a warning suggesting `=>` when legacy `:` syntax contains multiple colons.
    - Make `splitCommaSeparatedGlobs` brace-aware so brace globs like `/{a,b}/**` and `use{Query,Mutation}` are not split on inner commas.
    - Export `supportedOperationMethods` and `isSupportedOperationMethod` from `parseOperationGlobs`, validate unknown HTTP methods strictly, and support negated path starts (`!/internal/**`, `post !/internal/**`).
  - **`@qraft/plugin`**:
    - Serialize `redocly.yaml` mappings for `filter-callbacks`, `operation-predefined-parameters`, and `operation-name-modifier` with `=>` so colon-containing paths (e.g., `'/v1/items:query': useQuery`) work without ambiguity.

### Patch Changes

- 4276d3a: Align generated service query, state, cache, and filter method error types with `OperationError<TError>` instead of raw `TError`:
  - Pass `OperationError<TError>` (respecting `--override-import-type`) into `useQuery`, `useInfiniteQuery`, `useSuspenseQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `fetchQuery`, `prefetchQuery`, `ensureQueryData`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, and `ensureInfiniteQueryData` options (affecting callbacks such as `retry`, `retryDelay`, `throwOnError`, and `requestFn`).
  - Use `OperationError<TError>` in `useQueries` / `useSuspenseQueries` results and `combine`, `getQueryState` / `getInfiniteQueryState`, `getMutationCache().find` / `findAll` return types, and query-filter methods (`getQueriesData`, `setQueriesData`, `invalidateQueries`, `cancelQueries`, `refetchQueries`, `removeQueries`, `resetQueries`, `isFetching`, `useIsFetching`).

  **Migration note**: Regenerate your service files after upgrading. If you manually instantiate `ServiceOperationFetchQueryOptions`, `ServiceOperationEnsureQueryDataOptions`, `ServiceOperationFetchInfiniteQueryOptions`, `ServiceOperationEnsureInfiniteQueryDataOptions`, `UseQueryOptionsForUseQueries`, `UseQueryOptionsForUseSuspenseQuery`, `QueryFiltersByParameters`, `QueryFiltersByQueryKey`, `IsFetchingQueryFilters`, or `InvalidateQueryFilters` and pass them to generated service methods, wrap the error type argument with `OperationError<...>`.

- e64aa31: Remove redundant `NoInfer` wrappers from `setQueryData` and `setInfiniteQueryData` updater types so TypeScript's built-in `NoInfer` no longer rejects valid object literals for nullable (`T | null`) and object union (`A | B`) operation responses.
- Updated dependencies [daf7294]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @qraft/plugin@1.0.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.12
  - @qraft/cli-utils@1.0.0-beta.11

## 2.15.0-beta.11

### Patch Changes

- 2440e9a: Remove `fetchStatus` from `isFetching` / `useIsFetching` filter types and `status` from `isMutating` / `useIsMutating` filter types, and derive query/mutation filter bases directly from TanStack Query's `QueryFilters` and `MutationFilters`.

  Previously, Qraft mirrored older TanStack Query filter types that still included `fetchStatus` and `status` on these methods, even though TanStack Query's runtime always overwrote them (`fetchStatus: 'fetching'` / `status: 'pending'`) so those options never had any effect. Aligning with TanStack Query `5.105.1+` removes these non-functional fields from the filter types.
  - @openapi-qraft/plugin@2.15.0-beta.11
  - @qraft/cli-utils@1.0.0-beta.10
  - @qraft/plugin@1.0.0-beta.10

## 2.15.0-beta.10

### Minor Changes

- d151af4: Fix operation naming collisions during code generation:
  - Apply operation name modifiers only to operations matching their method and path filters.
  - Reject empty or duplicate normalized operation names within a service before generating or writing files.
  - Generate safe operation variable names when names conflict with reserved words, imports, or service declarations, while preserving operation names on the service object.

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
- Updated dependencies [d151af4]
  - @openapi-qraft/plugin@2.15.0-beta.10
  - @qraft/cli-utils@1.0.0-beta.9
  - @qraft/plugin@1.0.0-beta.9

## 2.15.0-beta.9

### Patch Changes

- d1af027: Fix compatibility with `@tanstack/react-query@^5.100.14` by relying on TypeScript's built-in `NoInfer` type instead of importing `NoInfer` from TanStack Query.
  - @openapi-qraft/plugin@2.15.0-beta.9
  - @qraft/cli-utils@1.0.0-beta.8
  - @qraft/plugin@1.0.0-beta.8

## 2.15.0-beta.8

### Minor Changes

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

- Updated dependencies [67008b3]
  - @openapi-qraft/plugin@2.15.0-beta.8
  - @qraft/cli-utils@1.0.0-beta.7
  - @qraft/plugin@1.0.0-beta.7

## 2.15.0-beta.7

### Minor Changes

- f43bc5c: When an operation has only optional parameters, the imperative operation function now accepts `QueryFnOptions` (e.g. `signal`, `meta`) without requiring a `parameters` argument. This matches how optional request fields are already handled for hooks and improves typing for direct `qraft.<service>.<operation>(…)` calls.
- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
- a2327db: Added an optional `--root-security` flag that applies the OpenAPI document’s top-level `security` as the default for operations that omit their own `security`, while any operation-level `security` still overrides it as defined by the specification.
- 55a23fd: Updated the openapi-typescript package to the current compatible version.

### Patch Changes

- Updated dependencies [6a2f1ed]
- Updated dependencies [55a23fd]
  - @openapi-qraft/plugin@2.15.0-beta.7
  - @qraft/cli-utils@1.0.0-beta.6
  - @qraft/plugin@1.0.0-beta.6

## 2.15.0-beta.6

### Patch Changes

- Updated dependencies [5041c44]
  - @qraft/cli-utils@1.0.0-beta.5
  - @openapi-qraft/plugin@2.15.0-beta.6
  - @qraft/plugin@1.0.0-beta.5

## 2.15.0-beta.5

### Minor Changes

- 37eaa3c: Add `context:` option to `--create-api-client-fn` for React Context-based API clients. Enables creating API clients outside components with static hooks, making them compatible with React Compiler optimization.

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.5
- @qraft/cli-utils@1.0.0-beta.4
- @qraft/plugin@1.0.0-beta.4

## 2.15.0-beta.4

### Patch Changes

- 04fb1bd: Fixed callback typing and client factory overload generation for partial callback clients.
  - Added `getMutationCache` to mutation state callback typing in `qraftAPIClient`, so it is available on generated
    clients when relevant callbacks are provided.
  - Fixed generated `createAPIClient` operation-client overloads to return `APIBasicQueryClientServices<..., Callbacks>`
    and `APIBasicClientServices<..., Callbacks>` (instead of incorrectly locking to `DefaultCallbacks`) for partial
    callback configurations.
  - @openapi-qraft/plugin@2.15.0-beta.4
  - @qraft/cli-utils@1.0.0-beta.3
  - @qraft/plugin@1.0.0-beta.3

## 2.15.0-beta.3

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.3
- @qraft/cli-utils@1.0.0-beta.2
- @qraft/plugin@1.0.0-beta.2

## 2.15.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.2
- @qraft/cli-utils@1.0.0-beta.1
- @qraft/plugin@1.0.0-beta.1

## 2.15.0-beta.1

### Minor Changes

- a282960: Introduce unified CLI tool `@qraft/cli` that extends code generation capabilities beyond OpenAPI to support AsyncAPI
  specifications. The new CLI provides three main commands:
  - `qraft openapi` - Generate type-safe code from OpenAPI documents (React Query hooks and TypeScript types)
  - `qraft asyncapi` - Generate TypeScript types from AsyncAPI documents
  - `qraft redocly` - Generate code from Redocly configuration files supporting both OpenAPI and AsyncAPI APIs

  The CLI uses a plugin-based architecture where plugins are installed as peer dependencies, allowing users to install
  only the plugins they need. It maintains full backward compatibility with existing OpenAPI workflows while adding
  seamless support for event-driven API specifications.

### Patch Changes

- 7074f50: Fix incorrect overload order in `ServiceOperationUseQuery` and `ServiceOperationUseInfiniteQuery` interfaces. The overloads were swapped, causing TypeScript to incorrectly infer return types. Now the first overload correctly handles cases with `initialData` (returns `DefinedUseQueryResult`), and the second handles cases without it (returns `UseQueryResult`).
- Updated dependencies [a282960]
  - @openapi-qraft/plugin@2.15.0-beta.1
  - @qraft/cli-utils@1.0.0-beta.0
  - @qraft/plugin@1.0.0-beta.0

## 2.15.0-beta.0

### Minor Changes

- 87730d2: Add `--operation-parameters-type-wrapper` option to configure custom _ParametersWrapper_ types for specific operation patterns. The ParametersWrapper type now accepts four generic parameters: TSchema, TOperation, TData, and TError, allowing for more flexible parameter type customization.

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.0

## 2.14.0

### Minor Changes

- 3a7f9e1: Fix TS4023 error in services index export by using explicit `typeof` type annotation instead of `as const` assertion.

### Patch Changes

- @openapi-qraft/plugin@2.14.0

## 2.13.0

### Minor Changes

- 58cf835: Update `@redocly/openapi-core`, `openapi-typescript` and `ora`.

### Patch Changes

- eafe0b0: Fix incorrect service basename in TSDoc examples.
- Updated dependencies [58cf835]
  - @openapi-qraft/plugin@2.13.0

## 2.12.0

### Minor Changes

- cdc4bf3: Resolve unmet peerDependencies.

### Patch Changes

- 5430c32: Reorder generated service operation methods for better organization.
- Updated dependencies [cdc4bf3]
  - @openapi-qraft/plugin@2.12.0

## 2.11.0

### Minor Changes

- 56f4ae9: Added `getMutationCache()` method to query client operations.

### Patch Changes

- @openapi-qraft/plugin@2.11.0

## 2.10.2

### Patch Changes

- @openapi-qraft/plugin@2.10.2

## 2.10.1

### Patch Changes

- Updated dependencies [8f90621]
  - @openapi-qraft/plugin@2.10.1

## 2.10.0

### Patch Changes

- @openapi-qraft/plugin@2.10.0

## 2.9.0

### Patch Changes

- @openapi-qraft/plugin@2.9.0

## 2.8.0

### Patch Changes

- @openapi-qraft/plugin@2.8.0

## 2.7.2

### Patch Changes

- e45cdda: Moved `UseSuspenseInfiniteQueryOptions` type import from `@tanstack/react-query` to `@openapi-qraft/tanstack-query-react-types` and optimized generic parameters order for better compatibility with TanStack Query versions 5.79.2 and earlier.
  - @openapi-qraft/plugin@2.7.2

## 2.7.1

### Patch Changes

- @openapi-qraft/plugin@2.7.1

## 2.7.0

### Minor Changes

- 9c1c611: New `--override-import-type` option for the CLI that has been implemented to allow overriding import paths for specific
  types in generated files

  This feature has been designed to enable using custom type implementations instead of the default ones

- c990dc0: Updated the generated services to always import types from `@tanstack/react-query` instead of `@tanstack/query-core`.
  This simplifies the generated code and makes it easier to override types if needed.

### Patch Changes

- @openapi-qraft/plugin@2.7.0

## 2.6.4

### Patch Changes

- @openapi-qraft/plugin@2.6.4

## 2.6.3

### Patch Changes

- @openapi-qraft/plugin@2.6.3

## 2.6.2

### Patch Changes

- @openapi-qraft/plugin@2.6.2

## 2.6.2-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.6.2-beta.0

## 2.6.1

### Patch Changes

- 8d6385a: Added `operationInvokeFn` as an allowed callback.
- 64e5860: Do not generate default `createAPIClient` when custom is provided.
  - @openapi-qraft/plugin@2.6.1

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
  - @openapi-qraft/plugin@2.6.0

## 2.5.0

### Minor Changes

- 8b7e980: Added support for generating query hooks for writable HTTP methods via `--queryable-write-operations` option.
- c9afb3b: Generate `null` type and return `null` data for the empty (204) responses instead of an empty object `{}`.

### Patch Changes

- @openapi-qraft/plugin@2.5.0

## 2.5.0-beta.3

### Minor Changes

- c9afb3b: Generate `null` type and return `null` data for the empty (204) responses instead of an empty object `{}`.

### Patch Changes

- @openapi-qraft/plugin@2.5.0-beta.3

## 2.5.0-beta.2

### Patch Changes

- ece9c58: Generate types for empty responses

  Now, for both successful and error responses, we generate types for all possible response outcomes.
  For instance, if a 204 (No Content) response is possible, we now explicitly generate a type for it
  (represented as `undefined` in the generated code) instead of omitting it.

- Updated dependencies [ece9c58]
  - @openapi-qraft/plugin@2.5.0-beta.2

## 2.5.0-beta.1

### Patch Changes

- 2811346: Fixed generation of `invokeFn` for read-only operations when using `--queryable-write-operations`.
  - @openapi-qraft/plugin@2.5.0-beta.1

## 2.5.0-beta.0

### Minor Changes

- 8b7e980: Added support for generating query hooks for writable HTTP methods via `--queryable-write-operations` option.

### Patch Changes

- @openapi-qraft/plugin@2.5.0-beta.0

## 2.4.1

### Patch Changes

- @openapi-qraft/plugin@2.4.1

## 2.4.0

### Patch Changes

- Updated dependencies [cc314c3]
  - @openapi-qraft/plugin@2.4.0

## 2.3.2

### Patch Changes

- 1741d74: Allow the use of fetch\* query methods without optional parameters when appropriate.
- cae8247: Allow read-only objects to be used as query and body parameters in client methods.
  - @openapi-qraft/plugin@2.3.2

## 2.3.1

### Patch Changes

- ae16908: Simplified the generated code by replacing inlined `schema` types with references to named types where applicable.
- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

- Updated dependencies [37fbcd3]
  - @openapi-qraft/plugin@2.3.1

## 2.3.1-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.
- Updated dependencies [37fbcd3]
  - @openapi-qraft/plugin@2.3.1-provenance-test.0

## 2.3.0

### Minor Changes

- e26f895: Replaced empty object `{}` types in mutation parameters with `{ query?: never; header?: never; path?: never; }` to prevent accidental argument passing.

### Patch Changes

- @openapi-qraft/plugin@2.3.0

## 2.2.3

### Patch Changes

- 83c9d49: Add missing `peerDependencies`.
  - @openapi-qraft/plugin@2.2.3

## 2.2.2

### Patch Changes

- 3e90392: Added TSDoc `@example` generation for `useSuspenseQuery` and `useSuspenseQueries` hooks.
  - @openapi-qraft/plugin@2.2.2

## 2.2.1

### Patch Changes

- 92de06c: Added support for the verbatimModuleSyntax option in the TypeScript configuration.
  - @openapi-qraft/plugin@2.2.1

## 2.2.0

### Patch Changes

- Updated dependencies [9cef242]
  - @openapi-qraft/plugin@2.2.0

## 2.1.2

### Patch Changes

- 168b761: Improve types inferring on Infinite Queries
  - @openapi-qraft/plugin@2.1.2

## 2.1.1

### Patch Changes

- @openapi-qraft/plugin@2.1.1

## 2.1.0

### Patch Changes

- @openapi-qraft/plugin@2.1.0

## 2.1.0-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.1.0-beta.0

## 2.0.2

### Patch Changes

- @openapi-qraft/plugin@2.0.2

## 2.0.1

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.
- Updated dependencies [def57df]
  - @openapi-qraft/plugin@2.0.1

## 2.0.1-beta.0

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.
- Updated dependencies [def57df]
  - @openapi-qraft/plugin@2.0.1-beta.0

## 2.0.0

### Major Changes

- 5b64278: Refactored service method generation in **OpenAPI Qraft v2** with improved DX, including full TSDoc support and optimized autocomplete performance.
- 266611a: Enhance `createAPIClient` to accept `requestFn`, `baseUrl`, and optionally `queryClient`.
- 54fd011: Changed the exports from the schema file to include only the essential types: `$defs`, `paths`, `components`, `operations`, `webhooks`. This adjustment improves the development experience by preventing the export of all schema types, which could result in an excessive number of exported types, complicating development and reducing clarity.

### Minor Changes

- 56687f3: Added support for calling `qraftAPIClient(...)` with `{ queryClient }`, enabling non-fetching actions like `resetQueries()`.
- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.
- 2a53608: Updated TypeScript to version 5.5.4
- cd3fe16: Added a filtering mechanism to remove unused type imports from generated service files. This improves code readability by including only the necessary types and reduces clutter in the output.
- 0b3cda1: Updated the `qraftAPIClient(...)` to return only the set of services corresponding to the methods for which callbacks were passed.
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

### Patch Changes

- 4ef9ce0: Clarified `FetchInfiniteQueryOptions` type to align with the latest TanStack Query version (5.56.2).
- 7ab718b: Enhanced the `--explicit-import-extensions` option to support `.ts` in addition to `.js`, making it easier for projects using TypeScript to explicitly specify import extensions.
- 78638a5: Extended TSDoc generation for existing `useQuery`, `useMutation`, `useInfiniteQuery`, `useIsFetching` and `useIsMutating` hooks, now including detailed usage examples.
- 7e51026: Added the ability to call `getQueryKey`, `getMutationKey`, and similar non-request operations without providing `requestFn` or `baseUrl`
- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.
- 62ff8e0: Refactor `Service` and `ServiceOperation` types.
- fc6b4e7: Use `import type` for types in generated `qraftPredefinedParametersRequestFn`.
- Updated dependencies [16b380f]
- Updated dependencies [8c77eb2]
- Updated dependencies [2a53608]
- Updated dependencies [76634bf]
- Updated dependencies [c111be6]
- Updated dependencies [62ff8e0]
  - @openapi-qraft/plugin@2.0.0

## 2.0.0-next.19

### Patch Changes

- 62ff8e0: Refactor `Service` and `ServiceOperation` types.
- Updated dependencies [62ff8e0]
  - @openapi-qraft/plugin@2.0.0-next.19

## 2.0.0-next.18

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.18

## 2.0.0-next.17

### Minor Changes

- 8bbe14b: Added two new utility functions: `ensureQueryData` and `ensureInfiniteQueryData`. These methods improve data fetching workflows by allowing seamless retrieval of cached data or fetching it when unavailable. `ensureQueryData` supports standard queries, while `ensureInfiniteQueryData` is tailored for infinite queries, including paginated data handling.
- cd3fe16: Added a filtering mechanism to remove unused type imports from generated service files. This improves code readability by including only the necessary types and reduces clutter in the output.

### Patch Changes

- Updated dependencies [16b380f]
  - @openapi-qraft/plugin@2.0.0-next.17

## 2.0.0-next.16

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.16

## 2.0.0-next.15

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.15

## 2.0.0-next.14

### Major Changes

- 54fd011: Changed the exports from the schema file to include only the essential types: `$defs`, `paths`, `components`, `operations`, `webhooks`. This adjustment improves the development experience by preventing the export of all schema types, which could result in an excessive number of exported types, complicating development and reducing clarity.

### Patch Changes

- 7ab718b: Enhanced the `--explicit-import-extensions` option to support `.ts` in addition to `.js`, making it easier for projects using TypeScript to explicitly specify import extensions.
  - @openapi-qraft/plugin@2.0.0-next.14

## 2.0.0-next.13

### Patch Changes

- Updated dependencies [c111be6]
  - @openapi-qraft/plugin@2.0.0-next.13

## 2.0.0-next.12

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.12

## 2.0.0-next.11

### Patch Changes

- 3ed94dc: Implemented support for requests with multiple media types. Now, if an endpoint accepts more than one media type (e.g., JSON and form-data), types will be generated to account for all possible cases, ensuring compatibility with both JSON and form-data input formats.
  - @openapi-qraft/plugin@2.0.0-next.11

## 2.0.0-next.10

### Patch Changes

- Updated dependencies [8c77eb2]
  - @openapi-qraft/plugin@2.0.0-next.10

## 2.0.0-next.9

### Patch Changes

- 4ef9ce0: Clarified `FetchInfiniteQueryOptions` type to align with the latest TanStack Query version (5.56.2).
- 78638a5: Extended TSDoc generation for existing `useQuery`, `useMutation`, `useInfiniteQuery`, `useIsFetching` and `useIsMutating` hooks, now including detailed usage examples.
  - @openapi-qraft/plugin@2.0.0-next.9

## 2.0.0-next.8

### Major Changes

- 5b64278: Refactored service method generation in **OpenAPI Qraft v2** with improved DX, including full TSDoc support and optimized autocomplete performance.

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.8

## 2.0.0-next.7

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.7

## 2.0.0-next.6

### Patch Changes

- fc6b4e7: Use `import type` for types in generated `qraftPredefinedParametersRequestFn`.
  - @openapi-qraft/plugin@2.0.0-next.6

## 2.0.0-next.5

### Minor Changes

- 56687f3: Added support for calling `qraftAPIClient(...)` with `{ queryClient }`, enabling non-fetching actions like `resetQueries()`.

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.5

## 2.0.0-next.4

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.4

## 2.0.0-next.3

### Patch Changes

- 7e51026: Added the ability to call `getQueryKey`, `getMutationKey`, and similar non-request operations without providing `requestFn` or `baseUrl`
  - @openapi-qraft/plugin@2.0.0-next.3

## 2.0.0-next.2

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.2

## 2.0.0-next.1

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

### Patch Changes

- Updated dependencies [2a53608]
- Updated dependencies [76634bf]
  - @openapi-qraft/plugin@2.0.0-next.1

## 2.0.0-next.0

### Major Changes

- 266611a: Enhance `createAPIClient` to accept `requestFn`, `baseUrl`, and optionally `queryClient`.

### Minor Changes

- 0b3cda1: Updated the `qraftAPIClient(...)` to return only the set of services corresponding to the methods for which callbacks were passed.

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.0

## 1.14.0

### Patch Changes

- 49dc44f: Added Operation comments to service variable declarations.
- Updated dependencies [77f0812]
- Updated dependencies [7430754]
- Updated dependencies [346a408]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0

## 1.14.0-beta.5

### Patch Changes

- @openapi-qraft/plugin@1.14.0-beta.5

## 1.14.0-beta.4

### Patch Changes

- Updated dependencies [346a408]
  - @openapi-qraft/plugin@1.14.0-beta.4

## 1.14.0-beta.3

### Patch Changes

- Updated dependencies [c5c4426]
  - @openapi-qraft/plugin@1.14.0-beta.3

## 1.14.0-beta.2

### Patch Changes

- Updated dependencies [7430754]
  - @openapi-qraft/plugin@1.14.0-beta.2

## 1.14.0-beta.0

### Patch Changes

- 49dc44f: Added Operation comments to service variable declarations.
- Updated dependencies [77f0812]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0-beta.0

## 1.13.1

### Patch Changes

- Updated dependencies [63ba3ff]
  - @openapi-qraft/plugin@1.13.1

## 1.13.0

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0

## 1.13.0-beta.2

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0-beta.2

## 1.13.0-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.1

## 1.13.0-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.0

## 1.12.1

### Patch Changes

- eea0b30: Fixes the issue where enums were exported only as types, preventing their use as values.
  - @openapi-qraft/plugin@1.12.1

## 1.12.1-beta.0

### Patch Changes

- eea0b30: Fixes the issue where enums were exported only as types, preventing their use as values.
  - @openapi-qraft/plugin@1.12.1-beta.0

## 1.12.0

### Minor Changes

- 9cd9909: Added CommonJS distribution support and various module resolution types.

### Patch Changes

- Updated dependencies [d4bc3af]
  - @openapi-qraft/plugin@1.12.0

## 1.12.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.2

## 1.12.0-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.1

## 1.12.0-beta.0

### Minor Changes

- 9cd9909: Added CommonJS distribution support and various module resolution types.

### Patch Changes

- Updated dependencies [d4bc3af]
- Updated dependencies [3d2dd60]
  - @openapi-qraft/plugin@1.12.0-beta.0

## 1.11.0-beta.5

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.5

## 1.11.0-beta.4

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.4

## 1.11.0-beta.3

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.3

## 1.11.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.2

## 1.11.0-beta.1

### Patch Changes

- Updated dependencies [3d2dd60]
  - @openapi-qraft/plugin@1.11.0-beta.1

## 1.11.0-beta.0

### Minor Changes

- 1a4eaf8: Exported callbacks from the package index file.

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.0

## 1.10.1

### Patch Changes

- 759180d: Refactor the service output type to a flatter structure. This improves TypeScript compilation and enables easier distribution of the code as a library.
- cbabbba: Removed `as const` from Services variable for compatibility with older TypeScript versions.
  - @openapi-qraft/plugin@1.10.1

## 1.10.1-beta.2

### Patch Changes

- 759180d: Refactor the service output type to a flatter structure. This improves TypeScript compilation and enables easier distribution of the code as a library.
  - @openapi-qraft/plugin@1.10.1-beta.2

## 1.10.1-beta.1

### Patch Changes

- cbabbba: Removed `as const` from Services variable for compatibility with older TypeScript versions.
  - @openapi-qraft/plugin@1.10.1-beta.1

## 1.10.1-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.10.1-beta.0

## 1.10.0

### Minor Changes

- 4d8bd3c: Added `security` output for service operations. The schema object for each operation now includes a list of supported
  security schemes, detailing the authentication methods applicable to that operation.

### Patch Changes

- Updated dependencies [b04f28d]
  - @openapi-qraft/plugin@1.10.0

## 1.9.0

### Patch Changes

- Updated dependencies [943a9d3]
- Updated dependencies [3a75364]
  - @openapi-qraft/plugin@1.9.0

## 1.8.0

### Minor Changes

- 27d501a: Removed `ServicesCallbacksFilter` types from react-client to resolve conflict with the Operation Invoke method.

### Patch Changes

- Updated dependencies [788fa00]
  - @openapi-qraft/plugin@1.8.0
