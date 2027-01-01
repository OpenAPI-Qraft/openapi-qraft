# @openapi-qraft/cli

## 2.15.0-beta.15

### Patch Changes

- Updated dependencies [100c47c]
- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [5818b0c]
- Updated dependencies [d97d5c9]
- Updated dependencies [a63b49a]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.15
  - @qraft/plugin@1.0.0-beta.14
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.15
  - @openapi-qraft/plugin@2.15.0-beta.15
  - @qraft/cli-utils@1.0.0-beta.14

## 2.15.0-beta.14

### Patch Changes

- Updated dependencies [f643e92]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.14
  - @openapi-qraft/plugin@2.15.0-beta.14
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.14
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

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- Updated dependencies [d3cb715]
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [43bbe62]
- Updated dependencies [8da9eab]
- Updated dependencies [3458c7f]
- Updated dependencies [b2f59be]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.13
  - @qraft/plugin@1.0.0-beta.12
  - @openapi-qraft/plugin@2.15.0-beta.13
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.13
  - @qraft/cli-utils@1.0.0-beta.12

## 2.15.0-beta.12

### Minor Changes

- d4ea325: Add the `--filter-callbacks <patterns...>` option to filter callback method types generated in service interfaces (`services/*.ts`) and prune unused imports:
  - **`@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli`**:
    - Support global modes: `all` (default), `none` (keeps only `schema` and `types`), `used` (union of callbacks across all `--create-api-client-fn` definitions), and explicit callback names or `micromatch` glob patterns with exclusions (e.g., `*Options`, `*,!use*`, `operationInvokeFn`).
    - Support per-operation rules by HTTP method and OpenAPI path via CLI (`'/files/** => queryOptions,infiniteQueryOptions'`, `'patch,delete /approval_policies/** => mutationOptions'`) and `redocly.yaml` (`x-openapi-qraft.filter-callbacks`), with optional global fallback and last-match-wins precedence.
    - Validate conflicts with `--create-api-client-fn`, failing with a clear error when an explicitly requested callback is excluded across all compatible operations, while respecting `--queryable-write-operations` and target `@tanstack/react-query` version capabilities.
  - **`@openapi-qraft/react`**:
    - Relax `OperationDeclaration` so generated service operations remain type-compatible with `qraftAPIClient` when `operationInvokeFn` is filtered out.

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

- Updated dependencies [daf7294]
- Updated dependencies [d4ea325]
- Updated dependencies [4276d3a]
- Updated dependencies [e64aa31]
- Updated dependencies [2cb22fe]
- Updated dependencies [acd81e0]
- Updated dependencies [c554ea1]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.12
  - @qraft/plugin@1.0.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.12
  - @qraft/cli-utils@1.0.0-beta.11
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.12

## 2.15.0-beta.11

### Patch Changes

- Updated dependencies [2440e9a]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.11
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.11
  - @qraft/cli-utils@1.0.0-beta.10
  - @qraft/plugin@1.0.0-beta.10

## 2.15.0-beta.10

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
- Updated dependencies [d151af4]
  - @openapi-qraft/plugin@2.15.0-beta.10
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.10
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.10
  - @qraft/cli-utils@1.0.0-beta.9
  - @qraft/plugin@1.0.0-beta.9

## 2.15.0-beta.9

### Patch Changes

- Updated dependencies [d1af027]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.9
  - @openapi-qraft/plugin@2.15.0-beta.9
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.9
  - @qraft/cli-utils@1.0.0-beta.8
  - @qraft/plugin@1.0.0-beta.8

## 2.15.0-beta.8

### Patch Changes

- Updated dependencies [67008b3]
- Updated dependencies [c993e89]
  - @openapi-qraft/plugin@2.15.0-beta.8
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.8
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.8
  - @qraft/cli-utils@1.0.0-beta.7
  - @qraft/plugin@1.0.0-beta.7

## 2.15.0-beta.7

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.

### Patch Changes

- Updated dependencies [f43bc5c]
- Updated dependencies [6a2f1ed]
- Updated dependencies [a2327db]
- Updated dependencies [55a23fd]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.7
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.7
  - @openapi-qraft/plugin@2.15.0-beta.7
  - @qraft/cli-utils@1.0.0-beta.6
  - @qraft/plugin@1.0.0-beta.6

## 2.15.0-beta.6

### Patch Changes

- Updated dependencies [5041c44]
  - @qraft/cli-utils@1.0.0-beta.5
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.6
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.6
  - @openapi-qraft/plugin@2.15.0-beta.6
  - @qraft/plugin@1.0.0-beta.5

## 2.15.0-beta.5

### Patch Changes

- Updated dependencies [37eaa3c]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.5
  - @openapi-qraft/plugin@2.15.0-beta.5
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.5
  - @qraft/cli-utils@1.0.0-beta.4
  - @qraft/plugin@1.0.0-beta.4

## 2.15.0-beta.4

### Patch Changes

- Updated dependencies [04fb1bd]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.4
  - @openapi-qraft/plugin@2.15.0-beta.4
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.4
  - @qraft/cli-utils@1.0.0-beta.3
  - @qraft/plugin@1.0.0-beta.3

## 2.15.0-beta.3

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.3
- @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.3
- @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.3
- @qraft/cli-utils@1.0.0-beta.2
- @qraft/plugin@1.0.0-beta.2

## 2.15.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.2
- @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.2
- @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.2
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

- Updated dependencies [7074f50]
- Updated dependencies [a282960]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.1
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.1
  - @openapi-qraft/plugin@2.15.0-beta.1
  - @qraft/cli-utils@1.0.0-beta.0
  - @qraft/plugin@1.0.0-beta.0

## 2.15.0-beta.0

### Patch Changes

- Updated dependencies [87730d2]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.0
  - @openapi-qraft/plugin@2.15.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.0

## 2.14.0

### Patch Changes

- Updated dependencies [3a7f9e1]
  - @openapi-qraft/tanstack-query-react-plugin@2.14.0
  - @openapi-qraft/plugin@2.14.0
  - @openapi-qraft/openapi-typescript-plugin@2.14.0

## 2.13.0

### Minor Changes

- 79ec773: Deprecate `-rm` CLI option in favor of `-c` for `--clean` flag.

  The `-rm` short flag for the `--clean` option has been deprecated due to commander.js v14 requiring single-character
  short flags. The option will continue to work but will show a deprecation warning. Please migrate to using `-c` or
  `--clean` instead. The `-rm` flag will be removed in v3.0.

### Patch Changes

- Updated dependencies [58cf835]
- Updated dependencies [eafe0b0]
  - @openapi-qraft/tanstack-query-react-plugin@2.13.0
  - @openapi-qraft/openapi-typescript-plugin@2.13.0
  - @openapi-qraft/plugin@2.13.0

## 2.12.0

### Minor Changes

- cdc4bf3: Resolve unmet peerDependencies.

### Patch Changes

- Updated dependencies [cdc4bf3]
- Updated dependencies [5430c32]
  - @openapi-qraft/tanstack-query-react-plugin@2.12.0
  - @openapi-qraft/openapi-typescript-plugin@2.12.0
  - @openapi-qraft/plugin@2.12.0

## 2.11.0

### Patch Changes

- Updated dependencies [56f4ae9]
  - @openapi-qraft/tanstack-query-react-plugin@2.11.0
  - @openapi-qraft/plugin@2.11.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.29

## 2.10.2

### Patch Changes

- @openapi-qraft/plugin@2.10.2
- @openapi-qraft/tanstack-query-react-plugin@2.10.2
- @openapi-qraft/openapi-typescript-plugin@1.2.28

## 2.10.1

### Patch Changes

- Updated dependencies [8f90621]
  - @openapi-qraft/plugin@2.10.1
  - @openapi-qraft/tanstack-query-react-plugin@2.10.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.27

## 2.10.0

### Patch Changes

- @openapi-qraft/plugin@2.10.0
- @openapi-qraft/tanstack-query-react-plugin@2.10.0
- @openapi-qraft/openapi-typescript-plugin@1.2.26

## 2.9.0

### Patch Changes

- @openapi-qraft/plugin@2.9.0
- @openapi-qraft/tanstack-query-react-plugin@2.9.0
- @openapi-qraft/openapi-typescript-plugin@1.2.25

## 2.8.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-plugin@2.8.0
- @openapi-qraft/plugin@2.8.0
- @openapi-qraft/openapi-typescript-plugin@1.2.24

## 2.7.2

### Patch Changes

- Updated dependencies [e45cdda]
  - @openapi-qraft/tanstack-query-react-plugin@2.7.2
  - @openapi-qraft/plugin@2.7.2
  - @openapi-qraft/openapi-typescript-plugin@1.2.23

## 2.7.1

### Patch Changes

- @openapi-qraft/plugin@2.7.1
- @openapi-qraft/tanstack-query-react-plugin@2.7.1
- @openapi-qraft/openapi-typescript-plugin@1.2.22

## 2.7.0

### Minor Changes

- 339250c: Global `x-openapi-qraft` configuration has been added to the Redocly config support.

  This feature has been implemented to allow specifying `x-openapi-qraft` options at the global level in the Redocly
  configuration, rather than repeating the same options for each API client.

### Patch Changes

- Updated dependencies [9c1c611]
- Updated dependencies [c990dc0]
  - @openapi-qraft/tanstack-query-react-plugin@2.7.0
  - @openapi-qraft/plugin@2.7.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.21

## 2.6.4

### Patch Changes

- @openapi-qraft/plugin@2.6.4
- @openapi-qraft/tanstack-query-react-plugin@2.6.4
- @openapi-qraft/openapi-typescript-plugin@1.2.20

## 2.6.3

### Patch Changes

- Updated dependencies [697bb28]
  - @openapi-qraft/openapi-typescript-plugin@1.2.19
  - @openapi-qraft/plugin@2.6.3
  - @openapi-qraft/tanstack-query-react-plugin@2.6.3

## 2.6.2

### Patch Changes

- @openapi-qraft/tanstack-query-react-plugin@2.6.2
- @openapi-qraft/plugin@2.6.2
- @openapi-qraft/openapi-typescript-plugin@1.2.18

## 2.6.2-beta.0

### Patch Changes

- @openapi-qraft/tanstack-query-react-plugin@2.6.2-beta.0
- @openapi-qraft/plugin@2.6.2-beta.0
- @openapi-qraft/openapi-typescript-plugin@1.2.18-beta.0

## 2.6.1

### Patch Changes

- Updated dependencies [8d6385a]
- Updated dependencies [64e5860]
  - @openapi-qraft/tanstack-query-react-plugin@2.6.1
  - @openapi-qraft/plugin@2.6.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.17

## 2.6.0

### Patch Changes

- Updated dependencies [c71e7f9]
  - @openapi-qraft/tanstack-query-react-plugin@2.6.0
  - @openapi-qraft/plugin@2.6.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.16

## 2.5.0

### Patch Changes

- Updated dependencies [8b7e980]
- Updated dependencies [c9afb3b]
  - @openapi-qraft/tanstack-query-react-plugin@2.5.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.15
  - @openapi-qraft/plugin@2.5.0

## 2.5.0-beta.3

### Patch Changes

- Updated dependencies [c9afb3b]
  - @openapi-qraft/tanstack-query-react-plugin@2.5.0-beta.3
  - @openapi-qraft/openapi-typescript-plugin@1.2.15-beta.3
  - @openapi-qraft/plugin@2.5.0-beta.3

## 2.5.0-beta.2

### Patch Changes

- Updated dependencies [ece9c58]
  - @openapi-qraft/tanstack-query-react-plugin@2.5.0-beta.2
  - @openapi-qraft/plugin@2.5.0-beta.2
  - @openapi-qraft/openapi-typescript-plugin@1.2.15-beta.2

## 2.5.0-beta.1

### Patch Changes

- Updated dependencies [2811346]
  - @openapi-qraft/tanstack-query-react-plugin@2.5.0-beta.1
  - @openapi-qraft/plugin@2.5.0-beta.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.15-beta.1

## 2.5.0-beta.0

### Patch Changes

- Updated dependencies [8b7e980]
  - @openapi-qraft/tanstack-query-react-plugin@2.5.0-beta.0
  - @openapi-qraft/plugin@2.5.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.15-beta.0

## 2.4.1

### Patch Changes

- @openapi-qraft/plugin@2.4.1
- @openapi-qraft/tanstack-query-react-plugin@2.4.1
- @openapi-qraft/openapi-typescript-plugin@1.2.14

## 2.4.0

### Minor Changes

- cc314c3: Added support for Redocly configuration, allowing to generate multiple API clients in a single command.

### Patch Changes

- Updated dependencies [cc314c3]
  - @openapi-qraft/plugin@2.4.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.13
  - @openapi-qraft/tanstack-query-react-plugin@2.4.0

## 2.3.2

### Patch Changes

- Updated dependencies [1741d74]
- Updated dependencies [cae8247]
  - @openapi-qraft/tanstack-query-react-plugin@2.3.2
  - @openapi-qraft/plugin@2.3.2
  - @openapi-qraft/openapi-typescript-plugin@1.2.12

## 2.3.1

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

- Updated dependencies [ae16908]
- Updated dependencies [37fbcd3]
  - @openapi-qraft/tanstack-query-react-plugin@2.3.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.11
  - @openapi-qraft/plugin@2.3.1

## 2.3.1-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.
- Updated dependencies [37fbcd3]
  - @openapi-qraft/tanstack-query-react-plugin@2.3.1-provenance-test.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.11-provenance-test.0
  - @openapi-qraft/plugin@2.3.1-provenance-test.0

## 2.3.0

### Patch Changes

- Updated dependencies [e26f895]
  - @openapi-qraft/tanstack-query-react-plugin@2.3.0
  - @openapi-qraft/plugin@2.3.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.10

## 2.2.3

### Patch Changes

- Updated dependencies [83c9d49]
  - @openapi-qraft/tanstack-query-react-plugin@2.2.3
  - @openapi-qraft/openapi-typescript-plugin@1.2.9
  - @openapi-qraft/plugin@2.2.3

## 2.2.2

### Patch Changes

- Updated dependencies [3e90392]
  - @openapi-qraft/tanstack-query-react-plugin@2.2.2
  - @openapi-qraft/plugin@2.2.2
  - @openapi-qraft/openapi-typescript-plugin@1.2.8

## 2.2.1

### Patch Changes

- Updated dependencies [92de06c]
  - @openapi-qraft/tanstack-query-react-plugin@2.2.1
  - @openapi-qraft/plugin@2.2.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.7

## 2.2.0

### Patch Changes

- Updated dependencies [9cef242]
  - @openapi-qraft/plugin@2.2.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.6
  - @openapi-qraft/tanstack-query-react-plugin@2.2.0

## 2.1.2

### Patch Changes

- Updated dependencies [168b761]
  - @openapi-qraft/tanstack-query-react-plugin@2.1.2
  - @openapi-qraft/plugin@2.1.2
  - @openapi-qraft/openapi-typescript-plugin@1.2.5

## 2.1.1

### Patch Changes

- @openapi-qraft/plugin@2.1.1
- @openapi-qraft/tanstack-query-react-plugin@2.1.1
- @openapi-qraft/openapi-typescript-plugin@1.2.4

## 2.1.0

### Patch Changes

- @openapi-qraft/plugin@2.1.0
- @openapi-qraft/tanstack-query-react-plugin@2.1.0
- @openapi-qraft/openapi-typescript-plugin@1.2.3

## 2.1.0-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.1.0-beta.0
- @openapi-qraft/tanstack-query-react-plugin@2.1.0-beta.0
- @openapi-qraft/openapi-typescript-plugin@1.2.3-beta.0

## 2.0.2

### Patch Changes

- @openapi-qraft/plugin@2.0.2
- @openapi-qraft/tanstack-query-react-plugin@2.0.2
- @openapi-qraft/openapi-typescript-plugin@1.2.2

## 2.0.1

### Patch Changes

- Updated dependencies [def57df]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.1
  - @openapi-qraft/plugin@2.0.1

## 2.0.1-beta.0

### Patch Changes

- Updated dependencies [def57df]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.1-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.1-beta.0
  - @openapi-qraft/plugin@2.0.1-beta.0

## 2.0.0

### Major Changes

- 8c77eb2: Generate comprehensive operation names with consideration of the `--service-name-base` option. Operation names now
  include all path parts and parameters, and the structure can be customized based on the `--service-name-base` value.

  **Breaking Changes:**
  - Operation names now include all path parts and parameters by default.
  - `/api/v{api-version}` is no longer automatically removed from the path when generating operation names.
  - The `--service-name-base` option now influences the generated operation names with a new structure.

  **Examples:**
  - With `--service-name-base=endpoint[0]`:
    `POST /v1/users/{id}` → `api.v1.postUsersId`
  - With `--service-name-base=endpoint[1]`:
    `GET /v1/users/{id}` → `api.users.getId`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/suspend` → `api.users.postSuspend`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/{id}/{key}` → `api.postIdKey`
  - With `--service-name-base=tags`:
    `POST /v1/users/{id}/{key}` → `api.<tag>.postV1UsersIdKey`

  This change provides more flexibility in operation name generation and allows for better customization based on project
  requirements.

- 54fd011: Changed the exports from the schema file to include only the essential types: `$defs`, `paths`, `components`, `operations`, `webhooks`. This adjustment improves the development experience by preventing the export of all schema types, which could result in an excessive number of exported types, complicating development and reducing clarity.

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

### Patch Changes

- 7ab718b: Enhanced the `--explicit-import-extensions` option to support `.ts` in addition to `.js`, making it easier for projects using TypeScript to explicitly specify import extensions.
- Updated dependencies [4ef9ce0]
- Updated dependencies [56687f3]
- Updated dependencies [8bbe14b]
- Updated dependencies [16b380f]
- Updated dependencies [7ab718b]
- Updated dependencies [8c77eb2]
- Updated dependencies [9dc1918]
- Updated dependencies [2a53608]
- Updated dependencies [cd3fe16]
- Updated dependencies [0b3cda1]
- Updated dependencies [76634bf]
- Updated dependencies [78638a5]
- Updated dependencies [5b64278]
- Updated dependencies [c111be6]
- Updated dependencies [7e51026]
- Updated dependencies [cd8a856]
- Updated dependencies [266611a]
- Updated dependencies [3ed94dc]
- Updated dependencies [62ff8e0]
- Updated dependencies [54fd011]
- Updated dependencies [fc6b4e7]
- Updated dependencies [34ff132]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0
  - @openapi-qraft/plugin@2.0.0
  - @openapi-qraft/openapi-typescript-plugin@1.2.0

## 2.0.0-next.19

### Patch Changes

- Updated dependencies [62ff8e0]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.19
  - @openapi-qraft/plugin@2.0.0-next.19
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.19

## 2.0.0-next.18

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.18
- @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.18
- @openapi-qraft/openapi-typescript-plugin@1.2.0-next.18

## 2.0.0-next.17

### Patch Changes

- Updated dependencies [8bbe14b]
- Updated dependencies [16b380f]
- Updated dependencies [cd3fe16]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.17
  - @openapi-qraft/plugin@2.0.0-next.17
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.17

## 2.0.0-next.16

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.16
- @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.16
- @openapi-qraft/openapi-typescript-plugin@1.2.0-next.16

## 2.0.0-next.15

### Patch Changes

- Updated dependencies [4b1c13f]
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.15
  - @openapi-qraft/plugin@2.0.0-next.15
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.15

## 2.0.0-next.14

### Major Changes

- 54fd011: Changed the exports from the schema file to include only the essential types: `$defs`, `paths`, `components`, `operations`, `webhooks`. This adjustment improves the development experience by preventing the export of all schema types, which could result in an excessive number of exported types, complicating development and reducing clarity.

### Patch Changes

- 7ab718b: Enhanced the `--explicit-import-extensions` option to support `.ts` in addition to `.js`, making it easier for projects using TypeScript to explicitly specify import extensions.
- Updated dependencies [7ab718b]
- Updated dependencies [54fd011]
- Updated dependencies [34ff132]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.14
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.14
  - @openapi-qraft/plugin@2.0.0-next.14

## 2.0.0-next.13

### Patch Changes

- Updated dependencies [c111be6]
  - @openapi-qraft/plugin@2.0.0-next.13
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.13
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.13

## 2.0.0-next.12

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.12
- @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.12
- @openapi-qraft/openapi-typescript-plugin@1.2.0-next.12

## 2.0.0-next.11

### Patch Changes

- Updated dependencies [3ed94dc]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.11
  - @openapi-qraft/plugin@2.0.0-next.11
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.11

## 2.0.0-next.10

### Major Changes

- 8c77eb2: Generate comprehensive operation names with consideration of the `--service-name-base` option. Operation names now
  include all path parts and parameters, and the structure can be customized based on the `--service-name-base` value.

  **Breaking Changes:**
  - Operation names now include all path parts and parameters by default.
  - `/api/v{api-version}` is no longer automatically removed from the path when generating operation names.
  - The `--service-name-base` option now influences the generated operation names with a new structure.

  **Examples:**
  - With `--service-name-base=endpoint[0]`:
    `POST /v1/users/{id}` → `api.v1.postUsersId`
  - With `--service-name-base=endpoint[1]`:
    `GET /v1/users/{id}` → `api.users.getId`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/suspend` → `api.users.postSuspend`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/{id}/{key}` → `api.postIdKey`
  - With `--service-name-base=tags`:
    `POST /v1/users/{id}/{key}` → `api.<tag>.postV1UsersIdKey`

  This change provides more flexibility in operation name generation and allows for better customization based on project
  requirements.

### Patch Changes

- Updated dependencies [8c77eb2]
  - @openapi-qraft/plugin@2.0.0-next.10
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.10
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.10

## 2.0.0-next.9

### Patch Changes

- Updated dependencies [4ef9ce0]
- Updated dependencies [9dc1918]
- Updated dependencies [78638a5]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.9
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.9
  - @openapi-qraft/plugin@2.0.0-next.9

## 2.0.0-next.8

### Patch Changes

- Updated dependencies [5b64278]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.8
  - @openapi-qraft/plugin@2.0.0-next.8
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.8

## 2.0.0-next.7

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.7
- @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.7
- @openapi-qraft/openapi-typescript-plugin@1.2.0-next.7

## 2.0.0-next.6

### Patch Changes

- Updated dependencies [fc6b4e7]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.6
  - @openapi-qraft/plugin@2.0.0-next.6
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.6

## 2.0.0-next.5

### Patch Changes

- Updated dependencies [56687f3]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.5
  - @openapi-qraft/plugin@2.0.0-next.5
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.5

## 2.0.0-next.4

### Patch Changes

- Updated dependencies [cd8a856]
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.4
  - @openapi-qraft/plugin@2.0.0-next.4
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.4

## 2.0.0-next.3

### Patch Changes

- Updated dependencies [7e51026]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.3
  - @openapi-qraft/plugin@2.0.0-next.3
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.3

## 2.0.0-next.2

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.2
- @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.2
- @openapi-qraft/openapi-typescript-plugin@1.2.0-next.2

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
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.1
  - @openapi-qraft/openapi-typescript-plugin@1.2.0-next.1
  - @openapi-qraft/plugin@2.0.0-next.1

## 2.0.0-next.0

### Patch Changes

- Updated dependencies [0b3cda1]
- Updated dependencies [266611a]
  - @openapi-qraft/tanstack-query-react-plugin@2.0.0-next.0
  - @openapi-qraft/plugin@2.0.0-next.0
  - @openapi-qraft/openapi-typescript-plugin@1.1.1-next.0

## 1.14.0

### Patch Changes

- Updated dependencies [77f0812]
- Updated dependencies [7430754]
- Updated dependencies [49dc44f]
- Updated dependencies [346a408]
- Updated dependencies [0df334b]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0
  - @openapi-qraft/openapi-typescript-plugin@1.1.0

## 1.14.0-beta.5

### Patch Changes

- Updated dependencies [0df334b]
  - @openapi-qraft/openapi-typescript-plugin@1.1.0-beta.5
  - @openapi-qraft/plugin@1.14.0-beta.5
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0-beta.5

## 1.14.0-beta.4

### Patch Changes

- Updated dependencies [346a408]
  - @openapi-qraft/plugin@1.14.0-beta.4
  - @openapi-qraft/openapi-typescript-plugin@1.1.0-beta.4
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0-beta.4

## 1.14.0-beta.3

### Patch Changes

- Updated dependencies [c5c4426]
  - @openapi-qraft/plugin@1.14.0-beta.3
  - @openapi-qraft/openapi-typescript-plugin@1.1.0-beta.3
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0-beta.3

## 1.14.0-beta.2

### Patch Changes

- Updated dependencies [7430754]
  - @openapi-qraft/plugin@1.14.0-beta.2
  - @openapi-qraft/openapi-typescript-plugin@1.1.0-beta.2
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0-beta.2

## 1.14.0-beta.0

### Patch Changes

- Updated dependencies [77f0812]
- Updated dependencies [49dc44f]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0-beta.0
  - @openapi-qraft/tanstack-query-react-plugin@1.14.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.1.0-beta.0

## 1.13.1

### Patch Changes

- Updated dependencies [63ba3ff]
  - @openapi-qraft/plugin@1.13.1
  - @openapi-qraft/openapi-typescript-plugin@1.0.8
  - @openapi-qraft/tanstack-query-react-plugin@1.13.1

## 1.13.0

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.7
  - @openapi-qraft/tanstack-query-react-plugin@1.13.0

## 1.13.0-beta.2

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0-beta.2
  - @openapi-qraft/openapi-typescript-plugin@1.0.7-beta.2
  - @openapi-qraft/tanstack-query-react-plugin@1.13.0-beta.2

## 1.13.0-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.1
- @openapi-qraft/tanstack-query-react-plugin@1.13.0-beta.1
- @openapi-qraft/openapi-typescript-plugin@1.0.7-beta.1

## 1.13.0-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.0
- @openapi-qraft/tanstack-query-react-plugin@1.13.0-beta.0
- @openapi-qraft/openapi-typescript-plugin@1.0.7-beta.0

## 1.12.1

### Patch Changes

- Updated dependencies [eea0b30]
  - @openapi-qraft/tanstack-query-react-plugin@1.12.1
  - @openapi-qraft/plugin@1.12.1
  - @openapi-qraft/openapi-typescript-plugin@1.0.6

## 1.12.1-beta.0

### Patch Changes

- Updated dependencies [eea0b30]
  - @openapi-qraft/tanstack-query-react-plugin@1.12.1-beta.0
  - @openapi-qraft/plugin@1.12.1-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.6-beta.0

## 1.12.0

### Patch Changes

- Updated dependencies [d4bc3af]
- Updated dependencies [9cd9909]
  - @openapi-qraft/plugin@1.12.0
  - @openapi-qraft/tanstack-query-react-plugin@1.12.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.5

## 1.12.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.2
- @openapi-qraft/tanstack-query-react-plugin@1.12.0-beta.2
- @openapi-qraft/openapi-typescript-plugin@1.0.5-beta.2

## 1.12.0-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.1
- @openapi-qraft/tanstack-query-react-plugin@1.12.0-beta.1
- @openapi-qraft/openapi-typescript-plugin@1.0.5-beta.1

## 1.12.0-beta.0

### Patch Changes

- Updated dependencies [d4bc3af]
- Updated dependencies [3d2dd60]
- Updated dependencies [9cd9909]
  - @openapi-qraft/plugin@1.12.0-beta.0
  - @openapi-qraft/tanstack-query-react-plugin@1.12.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.5-beta.0

## 1.11.0-beta.5

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.5
- @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.5
- @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.5

## 1.11.0-beta.4

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.4
- @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.4
- @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.4

## 1.11.0-beta.3

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.3
- @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.3
- @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.3

## 1.11.0-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.2
- @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.2
- @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.2

## 1.11.0-beta.1

### Patch Changes

- Updated dependencies [3d2dd60]
  - @openapi-qraft/plugin@1.11.0-beta.1
  - @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.1
  - @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.1

## 1.11.0-beta.0

### Patch Changes

- Updated dependencies [1a4eaf8]
  - @openapi-qraft/tanstack-query-react-plugin@1.11.0-beta.0
  - @openapi-qraft/plugin@1.11.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.4-beta.0

## 1.10.1

### Patch Changes

- Updated dependencies [759180d]
- Updated dependencies [1ed521e]
- Updated dependencies [cbabbba]
  - @openapi-qraft/tanstack-query-react-plugin@1.10.1
  - @openapi-qraft/openapi-typescript-plugin@1.0.3
  - @openapi-qraft/plugin@1.10.1

## 1.10.1-beta.2

### Patch Changes

- Updated dependencies [759180d]
  - @openapi-qraft/tanstack-query-react-plugin@1.10.1-beta.2
  - @openapi-qraft/plugin@1.10.1-beta.2
  - @openapi-qraft/openapi-typescript-plugin@1.0.3-beta.2

## 1.10.1-beta.1

### Patch Changes

- Updated dependencies [cbabbba]
  - @openapi-qraft/tanstack-query-react-plugin@1.10.1-beta.1
  - @openapi-qraft/plugin@1.10.1-beta.1
  - @openapi-qraft/openapi-typescript-plugin@1.0.3-beta.1

## 1.10.1-beta.0

### Patch Changes

- Updated dependencies [1ed521e]
  - @openapi-qraft/openapi-typescript-plugin@1.0.3-beta.0
  - @openapi-qraft/plugin@1.10.1-beta.0
  - @openapi-qraft/tanstack-query-react-plugin@1.10.1-beta.0

## 1.10.0

### Patch Changes

- Updated dependencies [b04f28d]
- Updated dependencies [4d8bd3c]
  - @openapi-qraft/plugin@1.10.0
  - @openapi-qraft/tanstack-query-react-plugin@1.10.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.2

## 1.9.0

### Minor Changes

- 3a75364: **Plugin Support in CLI**: Introduced the `--plugin <name>` option in the OpenAPI Qraft CLI to allow users to specify
  plugins such as `tanstack-query-react` for React service generation and `openapi-typescript` for TypeScript type
  generation. This enhancement provides greater flexibility and customization options in the API generation process. The
  CLI now supports using multiple plugins simultaneously, enhancing the tool's versatility for developers.

### Patch Changes

- Updated dependencies [943a9d3]
- Updated dependencies [3a75364]
  - @openapi-qraft/plugin@1.9.0
  - @openapi-qraft/openapi-typescript-plugin@1.0.1
  - @openapi-qraft/tanstack-query-react-plugin@1.9.0

## 1.8.0

### Patch Changes

- 878c002: Replaced string-based path handling with URL objects to ensure path normalization and enhance security.
- Updated dependencies [27d501a]
  - @openapi-qraft/tanstack-query-react-plugin@1.8.0

## 1.7.0

## 1.6.0

### Minor Changes

- 7a67dec: Added `--service-name-base <endpoint | tags>` option support
- 41e0c40: Added support for `--service-name-base <endpoint[<index>]>` option

## 1.5.0

### Minor Changes

- 8db4067: Added support for `QueryClient.getQueriesData(...)` method

### Patch Changes

- c761191: Added support for `QueryClient.setQueriesData(...)` method
- bf43192: feature: add support for `QueryClient.getQueryState(...)` method

## 1.4.0

### Minor Changes

- 6343a8d: Added support for `QueryClient.isMutating(...)` method
- 42a0b11: Added support for `QueryClient.removeQueries(...)` method

### Patch Changes

- e8fc151: Changed CLI options order

## 1.3.2

## 1.3.1

## 1.3.0

### Minor Changes

- 7c81509: Add support for `QueryClient.fetchInfiniteQuery(...)` and `QueryClient.prefetchInfiniteQuery(...)` methods
- 48e662d: Added support for `QueryClient.fetchQuery(...)` method

### Patch Changes

- 472ae32: Added support for `QueryClient.prefetchQuery(...)` method

## 1.2.0

## 1.1.5

### Patch Changes

- 1f7c029: Added support for `useIsFetching(...)` hook
- 8c833ec: Added support for `QueryClient.isFetching(...)` method
- 982bab5: Added support for `--filter-services` option to filter unneeded services
- e8861a3: Added support for `QueryClient.refetchQueries(...)` method

## 1.1.4

### Patch Changes

- 3268dd6: Added support for `QueryClient.resetQueries(...)` method

## 1.1.3

### Patch Changes

- be3c43e: fix(cli): add handling of empty invalid parameters

## 1.1.2

### Patch Changes

- 1f2f7ea: Fix release

## 1.1.1

### Patch Changes

- 2d92043: feature: add support for `cancelQueries` method

## 1.1.0

### Minor Changes

- 546b9c8: feature: Add support for `invalidateQueries(..)` method

## 1.0.4

### Patch Changes

- 9018be7: feature: Add support for `useQueries(..)` hook

## 1.0.3

### Patch Changes

- 128465a: refactor: Change npm "files"

## 1.0.2

### Patch Changes

- dbf1bdc: feature: Add support for `useQueries(..)` hook

## 1.0.1

### Major Changes

- c545cb2: chore: First release of the `@openapi-qraft/*` packages.

### Patch Changes

- 06d644a: feature: Print the Qraft version
- 269e464: feature: Add support for `useSuspenseQuery(..)` hook
- 0640daf: feature: Add support for `useMutationState(..)` hook
- 0534411: feature: Add @summary output for OpenAPI operations
- cc93fc3: feature: Add support for `useSuspenseInfiniteQuery(..)` hook

## 1.0.0-beta.4

### Patch Changes

- 75dbf6f: feature: add support of `useMutationState(..)` hook

## 1.0.0-beta.3

### Patch Changes

- cd66c2e: feature: add support of `useSuspenseQuery(..)` hook
- 1b93dc7: feature: add support of `useSuspenseInfiniteQuery(..)` hook

## 1.0.0-beta.2

### Patch Changes

- df466ef: Print Qraft version

## 1.0.0-beta.1

### Major Changes

- 2034eba: First release of the `@openapi-qraft/*` packages.

### Patch Changes

- dbe8ccc: Added @summary output for OpenAPI operations
