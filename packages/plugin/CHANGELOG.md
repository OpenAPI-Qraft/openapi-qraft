# @qraft/plugin

## 1.0.0-beta.14

### Minor Changes

- 927942f: Extract shared `parseBooleanOption` CLI boolean argument parser to `@qraft/plugin/lib/parseBooleanOption` and reuse it across `@qraft/asyncapi-typescript-plugin` and `@openapi-qraft/tanstack-query-react-plugin`.

### Patch Changes

- 717fcd3: Drop `@asyncapi/parser` and Rollup bundling in `@qraft/asyncapi-plugin`, unify the plugin API around `schema`, and add an AsyncAPI 3.x-aware external `$ref` bundler:
  - Remove `@asyncapi/parser` and Rollup `_vendor`/`_virtual` bundling from `@qraft/asyncapi-plugin` (compiling directly with `tsc`), reducing published output size from ~16 MB to ~35 KB and eliminating the broken `@asyncapi/parser` `.d.ts` type import.
  - Remove `document` (`AsyncAPIDocumentInterface`) and rename `rawSchema` to `schema` across `@qraft/asyncapi-plugin` (`readSchema`, `AsyncAPIQraftCommandActionOptions`) and `@qraft/asyncapi-typescript-plugin` (`asyncapiTS(schema, options)`, `generateSchemaTypes`, `AsyncAPIContext`).
  - Add explicit AsyncAPI `3.x` version enforcement, flow-style and indented YAML support, `redocly: true` support, and root plus per-API `resolve.http.headers` support via Redocly's `readFileFromUrl`.
  - Add `bundleAsyncAPIDocument` to resolve and hoist external local/HTTP `$ref`s into the appropriate AsyncAPI 3.0 `components/*` sections while preserving root `$ref` topology, `$refs` metadata, and circular references.
  - Fix the lowercase `/docs/codegen/cli/redocly-config` documentation links in `@qraft/plugin`.

- dc6a6bd: Replace placeholder README files with accurate package documentation and align package metadata (`description`, `keywords`, `homepage`, `bugs`, and `packageManager`) across `@qraft/asyncapi-plugin`, `@qraft/asyncapi-typescript-plugin`, `@qraft/plugin`, and `@qraft/cli`.
- 7e13dd7: Unify root and per-API `apis.<name>.resolve.http.headers` merging via `getMergedRedoclyConfig` in `@qraft/plugin` and apply it in `@openapi-qraft/plugin` so per-API HTTP authentication headers work consistently alongside root-level rules.

## 1.0.0-beta.13

## 1.0.0-beta.12

### Minor Changes

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- 794e392: Reject generated filename collisions and invalid helper/client filenames:
  - Validate `--create-api-client-options-fn` and `--create-api-client-fn` filenames as flat path segments, rejecting path separators, `.`/`..`, and extra colons across sub-options.
  - Apply reserved generated filename checks and case-insensitive uniqueness checks consistently across options, client, and context filenames, including early collision checks against `create-predefined-parameters-request-fn` and `--openapi-types-file-name`.
  - Detect case-insensitive duplicate generated output paths across plugins in `QraftCommand` and `writeGeneratorFiles` before any directory cleanup or file writes (throwing `QraftCliError` with `ERR_DUPLICATE_GENERATED_FILE`).
  - Note: Because collision detection is now always case-insensitive across all platforms, configurations with case-only colliding filenames that previously appeared to work on case-sensitive filesystems (e.g. Linux) will now fail with an error.

- aee7333: Perform directory cleaning and creation globally across all plugins in `QraftCommand` before writing any generated files, using a two-pass clean-then-create strategy so later plugins with `clean: true` cannot erase outputs written by earlier plugins.
- 60a1bf9: Unify generated filename validation primitives in `@qraft/plugin`, detect cross-plugin `.ts`/`.d.ts` TypeScript module stem collisions in `validateUniqueGeneratorFilePaths`, and remove cross-plugin `openapiTypesFileName` coupling from `@openapi-qraft/tanstack-query-react-plugin`.
- 7e0b1dc: Update runtime dependencies (`@redocly/openapi-core`, `js-yaml`, `@typescript-eslint/utils`) to patched versions addressing Dependabot security advisories.

## 1.0.0-beta.11

### Minor Changes

- d4ea325: Unify `=>` as the primary separator for path-based CLI options and improve glob/method parsing:
  - **`@openapi-qraft/plugin` / `@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli` / `@qraft/cli`**:
    - Support `=>` (with surrounding spaces) as the primary separator for `--filter-callbacks` (`<operationPattern> => <callbacks>`), `--operation-predefined-parameters` (`<operationPattern> => <params>`), and `--operation-name-modifier` (`<operationPattern> => <regex> => <replacement>`), cleanly supporting OpenAPI paths containing `:` (e.g., `post /v1/items:query => useQuery`).
    - Keep full backward compatibility with legacy `:` (and `==>`) syntax; emit a warning suggesting `=>` when legacy `:` syntax contains multiple colons.
    - Make `splitCommaSeparatedGlobs` brace-aware so brace globs like `/{a,b}/**` and `use{Query,Mutation}` are not split on inner commas.
    - Export `supportedOperationMethods` and `isSupportedOperationMethod` from `parseOperationGlobs`, validate unknown HTTP methods strictly, and support negated path starts (`!/internal/**`, `post !/internal/**`).
  - **`@qraft/plugin`**:
    - Serialize `redocly.yaml` mappings for `filter-callbacks`, `operation-predefined-parameters`, and `operation-name-modifier` with `=>` so colon-containing paths (e.g., `'/v1/items:query': useQuery`) work without ambiguity.

### Patch Changes

- daf7294: Add branded API client options generation and generic context typing for `qraftReactAPIClient`:
  - **`@openapi-qraft/tanstack-query-react-plugin`**:
    - Add `--create-api-client-options-fn [functionName] [options...]` (supporting `filename:<name>` and `brand:<all | requestFn,baseUrl,queryClient>`, repeatable for multiple option factories) to generate branded client options factory modules and types.
    - Add the `optionsFn:<name>` sub-option to `--create-api-client-fn` to bind generated API client factories and contexts to specific branded options types.
    - Update generated `*Context.ts`, `create-api-client.ts`, and `index.ts` files to type contexts with branded options, re-export generated options factories/types from `index.ts`, and pass typed contexts directly to `qraftReactAPIClient` without casts.
  - **`@openapi-qraft/react`**:
    - Add an optional third generic type parameter `Options extends CreateAPIQueryClientOptions = CreateAPIQueryClientOptions` to `qraftReactAPIClient` so it accepts `Context<Options | undefined>` (such as branded client options contexts) without type casts.
  - **`@qraft/plugin`**:
    - Update `parseConfigToArgs` and `QraftCommand` to support optional variadic CLI flags (`[arg...]`) and empty arrays or maps in Redocly configuration.

- 16246f3: Decouple `services/index.ts` from aggregating service objects and make service object exports configurable:
  - Switch generated `services/index.ts` to per-operation imports with unique local aliases (preserving original operation keys, `typeof` annotations for `declaration: true` / `TS4023` safety, and `export type Services`).
  - Add the `--service-object-exports [bool]` option (default: `true`; disable via `--service-object-exports false` or Redocly config `service-object-exports: false`) to control whether the aggregating `export const <name>Service = { ... } as const;` object is emitted in generated service files while preserving `export interface <Name>Service` and individual operation exports, reducing generated code/exports without relying on bundler tree-shaking heuristics.
  - Mark the default aggregating `export const <name>Service` export with a `@deprecated` JSDoc tag recommending importing individual operations directly.
  - Support boolean `false` values in Redocly YAML configuration (`parseConfigToArgs` / `QraftCommand`) for optional `[bool]` CLI options while keeping plain boolean toggle flags working when set to `false`.

## 1.0.0-beta.10

## 1.0.0-beta.9

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.

## 1.0.0-beta.8

## 1.0.0-beta.7

## 1.0.0-beta.6

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.

## 1.0.0-beta.5

## 1.0.0-beta.4

## 1.0.0-beta.3

## 1.0.0-beta.2

## 1.0.0-beta.1

## 1.0.0-beta.0

### Minor Changes

- a282960: Introduce unified CLI tool `@qraft/cli` that extends code generation capabilities beyond OpenAPI to support AsyncAPI
  specifications. The new CLI provides three main commands:
  - `qraft openapi` - Generate type-safe code from OpenAPI documents (React Query hooks and TypeScript types)
  - `qraft asyncapi` - Generate TypeScript types from AsyncAPI documents
  - `qraft redocly` - Generate code from Redocly configuration files supporting both OpenAPI and AsyncAPI APIs

  The CLI uses a plugin-based architecture where plugins are installed as peer dependencies, allowing users to install
  only the plugins they need. It maintains full backward compatibility with existing OpenAPI workflows while adding
  seamless support for event-driven API specifications.
