# @openapi-qraft/openapi-typescript

## 2.15.0-beta.15

### Patch Changes

- 100c47c: Complete AsyncAPI 3.0 spec coverage, fix schema transformation bugs, and make `--default-non-nullable [bool]` configurable in both plugins:
  - Implement RFC 7396 JSON Merge Patch for `message.traits` and `operation.traits` (fixing multi-trait and message+trait header merging, null deletion, and trait-inherited TSDoc and `deprecated` alignment under `--exclude-deprecated`).
  - Add Multi-Format Schema Object (`{ schemaFormat, schema }`) support for AsyncAPI 3.0, JSON Schema (Draft-07 / 2019-09 / 2020-12), and OpenAPI 3.0 / 3.1 formats (preserving `ctx.transform` hook / `unknown` fallback for unsupported formats such as Avro).
  - Support root `$ref` channels/operations/replies, `#/components/channels/*` and `#/components/servers/*` references, and inline channel/operation/reply message objects.
  - Fix `schema-object.ts` edge cases: `const: null`, Draft-07 `definitions`, `$defs` `readOnly`, unique `anyOf`/`oneOf` enum paths, `type: [...]` composition deduplication, `items: false`, boolean/null property guards, `--additional-properties` with explicit `additionalProperties: false`, and `--enum-values` on inline operation messages.
  - Update `--default-non-nullable [bool]` with `parseBooleanOption` (default `true`) in both `@qraft/asyncapi-typescript-plugin` and `@openapi-qraft/openapi-typescript-plugin` so `--default-non-nullable false` and `default-non-nullable: false` in `redocly.yaml` work as documented.

- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/plugin@1.0.0-beta.14
  - @openapi-qraft/plugin@2.15.0-beta.15
  - @qraft/cli-utils@1.0.0-beta.14

## 2.15.0-beta.14

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.14
- @qraft/cli-utils@1.0.0-beta.13
- @qraft/plugin@1.0.0-beta.13

## 2.15.0-beta.13

### Minor Changes

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- 60a1bf9: Unify generated filename validation primitives in `@qraft/plugin`, detect cross-plugin `.ts`/`.d.ts` TypeScript module stem collisions in `validateUniqueGeneratorFilePaths`, and remove cross-plugin `openapiTypesFileName` coupling from `@openapi-qraft/tanstack-query-react-plugin`.
- 7e0b1dc: Update runtime dependencies (`@redocly/openapi-core`, `js-yaml`, `@typescript-eslint/utils`) to patched versions addressing Dependabot security advisories.
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @qraft/plugin@1.0.0-beta.12
  - @openapi-qraft/plugin@2.15.0-beta.13
  - @qraft/cli-utils@1.0.0-beta.12

## 2.15.0-beta.12

### Patch Changes

- Updated dependencies [daf7294]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @qraft/plugin@1.0.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.12
  - @qraft/cli-utils@1.0.0-beta.11

## 2.15.0-beta.11

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.11
- @qraft/cli-utils@1.0.0-beta.10
- @qraft/plugin@1.0.0-beta.10

## 2.15.0-beta.10

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
- Updated dependencies [d151af4]
  - @openapi-qraft/plugin@2.15.0-beta.10
  - @qraft/cli-utils@1.0.0-beta.9
  - @qraft/plugin@1.0.0-beta.9

## 2.15.0-beta.9

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.9
- @qraft/cli-utils@1.0.0-beta.8
- @qraft/plugin@1.0.0-beta.8

## 2.15.0-beta.8

### Patch Changes

- Updated dependencies [67008b3]
  - @openapi-qraft/plugin@2.15.0-beta.8
  - @qraft/cli-utils@1.0.0-beta.7
  - @qraft/plugin@1.0.0-beta.7

## 2.15.0-beta.7

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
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

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.5
- @qraft/cli-utils@1.0.0-beta.4
- @qraft/plugin@1.0.0-beta.4

## 2.15.0-beta.4

### Patch Changes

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

- Updated dependencies [a282960]
  - @openapi-qraft/plugin@2.15.0-beta.1
  - @qraft/cli-utils@1.0.0-beta.0
  - @qraft/plugin@1.0.0-beta.0

## 2.15.0-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.0

## 2.14.0

### Patch Changes

- @openapi-qraft/plugin@2.14.0

## 2.13.0

### Minor Changes

- 58cf835: Update `@redocly/openapi-core`, `openapi-typescript` and `ora`.

### Patch Changes

- Updated dependencies [58cf835]
  - @openapi-qraft/plugin@2.13.0

## 2.12.0

### Minor Changes

- cdc4bf3: Resolve unmet peerDependencies.

### Patch Changes

- Updated dependencies [cdc4bf3]
  - @openapi-qraft/plugin@2.12.0

## 1.2.29

### Patch Changes

- @openapi-qraft/plugin@2.11.0

## 1.2.28

### Patch Changes

- @openapi-qraft/plugin@2.10.2

## 1.2.27

### Patch Changes

- Updated dependencies [8f90621]
  - @openapi-qraft/plugin@2.10.1

## 1.2.26

### Patch Changes

- @openapi-qraft/plugin@2.10.0

## 1.2.25

### Patch Changes

- @openapi-qraft/plugin@2.9.0

## 1.2.24

### Patch Changes

- @openapi-qraft/plugin@2.8.0

## 1.2.23

### Patch Changes

- @openapi-qraft/plugin@2.7.2

## 1.2.22

### Patch Changes

- @openapi-qraft/plugin@2.7.1

## 1.2.21

### Patch Changes

- @openapi-qraft/plugin@2.7.0

## 1.2.20

### Patch Changes

- @openapi-qraft/plugin@2.6.4

## 1.2.19

### Patch Changes

- 697bb28: Fixed support for `--enum-values` and `--dedupe-enums` options to improve enum handling and reduce duplication.
  - @openapi-qraft/plugin@2.6.3

## 1.2.18

### Patch Changes

- @openapi-qraft/plugin@2.6.2

## 1.2.18-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.6.2-beta.0

## 1.2.17

### Patch Changes

- @openapi-qraft/plugin@2.6.1

## 1.2.16

### Patch Changes

- Updated dependencies [c71e7f9]
  - @openapi-qraft/plugin@2.6.0

## 1.2.15

### Patch Changes

- @openapi-qraft/plugin@2.5.0

## 1.2.15-beta.3

### Patch Changes

- @openapi-qraft/plugin@2.5.0-beta.3

## 1.2.15-beta.2

### Patch Changes

- Updated dependencies [ece9c58]
  - @openapi-qraft/plugin@2.5.0-beta.2

## 1.2.15-beta.1

### Patch Changes

- @openapi-qraft/plugin@2.5.0-beta.1

## 1.2.15-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.5.0-beta.0

## 1.2.14

### Patch Changes

- @openapi-qraft/plugin@2.4.1

## 1.2.13

### Patch Changes

- Updated dependencies [cc314c3]
  - @openapi-qraft/plugin@2.4.0

## 1.2.12

### Patch Changes

- @openapi-qraft/plugin@2.3.2

## 1.2.11

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

- Updated dependencies [37fbcd3]
  - @openapi-qraft/plugin@2.3.1

## 1.2.11-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.
- Updated dependencies [37fbcd3]
  - @openapi-qraft/plugin@2.3.1-provenance-test.0

## 1.2.10

### Patch Changes

- @openapi-qraft/plugin@2.3.0

## 1.2.9

### Patch Changes

- 83c9d49: Add missing `peerDependencies`.
  - @openapi-qraft/plugin@2.2.3

## 1.2.8

### Patch Changes

- @openapi-qraft/plugin@2.2.2

## 1.2.7

### Patch Changes

- @openapi-qraft/plugin@2.2.1

## 1.2.6

### Patch Changes

- Updated dependencies [9cef242]
  - @openapi-qraft/plugin@2.2.0

## 1.2.5

### Patch Changes

- @openapi-qraft/plugin@2.1.2

## 1.2.4

### Patch Changes

- @openapi-qraft/plugin@2.1.1

## 1.2.3

### Patch Changes

- @openapi-qraft/plugin@2.1.0

## 1.2.3-beta.0

### Patch Changes

- @openapi-qraft/plugin@2.1.0-beta.0

## 1.2.2

### Patch Changes

- @openapi-qraft/plugin@2.0.2

## 1.2.1

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.
- Updated dependencies [def57df]
  - @openapi-qraft/plugin@2.0.1

## 1.2.1-beta.0

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.
- Updated dependencies [def57df]
  - @openapi-qraft/plugin@2.0.1-beta.0

## 1.2.0

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4

### Patch Changes

- 9dc1918: Simplified `TParams` type for conditional expressions.
- cd8a856: Resolved conflict between explicit exports and generated enum exports by aligning export strategy.
- 34ff132: Added support for `void` and `undefined` arguments in mutation operations and `setQueryData`.
- Updated dependencies [16b380f]
- Updated dependencies [8c77eb2]
- Updated dependencies [2a53608]
- Updated dependencies [76634bf]
- Updated dependencies [c111be6]
- Updated dependencies [62ff8e0]
  - @openapi-qraft/plugin@2.0.0

## 1.2.0-next.19

### Patch Changes

- Updated dependencies [62ff8e0]
  - @openapi-qraft/plugin@2.0.0-next.19

## 1.2.0-next.18

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.18

## 1.2.0-next.17

### Patch Changes

- Updated dependencies [16b380f]
  - @openapi-qraft/plugin@2.0.0-next.17

## 1.2.0-next.16

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.16

## 1.2.0-next.15

### Patch Changes

- 4b1c13f: Fixed support for the `--explicit-import-extensions .ts` option when using the `openapi-typescript-plugin`.
  - @openapi-qraft/plugin@2.0.0-next.15

## 1.2.0-next.14

### Patch Changes

- 34ff132: Added support for `void` and `undefined` arguments in mutation operations and `setQueryData`.
  - @openapi-qraft/plugin@2.0.0-next.14

## 1.2.0-next.13

### Patch Changes

- Updated dependencies [c111be6]
  - @openapi-qraft/plugin@2.0.0-next.13

## 1.2.0-next.12

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.12

## 1.2.0-next.11

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.11

## 1.2.0-next.10

### Patch Changes

- Updated dependencies [8c77eb2]
  - @openapi-qraft/plugin@2.0.0-next.10

## 1.2.0-next.9

### Patch Changes

- 9dc1918: Simplified `TParams` type for conditional expressions.
  - @openapi-qraft/plugin@2.0.0-next.9

## 1.2.0-next.8

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.8

## 1.2.0-next.7

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.7

## 1.2.0-next.6

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.6

## 1.2.0-next.5

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.5

## 1.2.0-next.4

### Patch Changes

- cd8a856: Resolved conflict between explicit exports and generated enum exports by aligning export strategy.
  - @openapi-qraft/plugin@2.0.0-next.4

## 1.2.0-next.3

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.3

## 1.2.0-next.2

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.2

## 1.2.0-next.1

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4

### Patch Changes

- Updated dependencies [2a53608]
- Updated dependencies [76634bf]
  - @openapi-qraft/plugin@2.0.0-next.1

## 1.1.1-next.0

### Patch Changes

- @openapi-qraft/plugin@2.0.0-next.0

## 1.1.0

### Minor Changes

- 0df334b: Added `--explicit-component-exports` option to export API components as separate type aliases alongside `components` interface by [@EcksDy](https://github.com/EcksDy)
- 787f568: Updated `openapi-typescript` to `^7.3.0`.

### Patch Changes

- Updated dependencies [77f0812]
- Updated dependencies [7430754]
- Updated dependencies [346a408]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0

## 1.1.0-beta.5

### Minor Changes

- 0df334b: Added `--explicit-component-exports` option to export API components as separate type aliases alongside `components` interface by [@EcksDy](https://github.com/EcksDy)

### Patch Changes

- @openapi-qraft/plugin@1.14.0-beta.5

## 1.1.0-beta.4

### Patch Changes

- Updated dependencies [346a408]
  - @openapi-qraft/plugin@1.14.0-beta.4

## 1.1.0-beta.3

### Patch Changes

- Updated dependencies [c5c4426]
  - @openapi-qraft/plugin@1.14.0-beta.3

## 1.1.0-beta.2

### Patch Changes

- Updated dependencies [7430754]
  - @openapi-qraft/plugin@1.14.0-beta.2

## 1.1.0-beta.0

### Minor Changes

- 787f568: Updated `openapi-typescript` to `^7.3.0`.

### Patch Changes

- Updated dependencies [77f0812]
- Updated dependencies [787f568]
  - @openapi-qraft/plugin@1.14.0-beta.0

## 1.0.8

### Patch Changes

- Updated dependencies [63ba3ff]
  - @openapi-qraft/plugin@1.13.1

## 1.0.7

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0

## 1.0.7-beta.2

### Patch Changes

- Updated dependencies [6eec6d9]
  - @openapi-qraft/plugin@1.13.0-beta.2

## 1.0.7-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.1

## 1.0.7-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.13.0-beta.0

## 1.0.6

### Patch Changes

- @openapi-qraft/plugin@1.12.1

## 1.0.6-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.12.1-beta.0

## 1.0.5

### Patch Changes

- Updated dependencies [d4bc3af]
  - @openapi-qraft/plugin@1.12.0

## 1.0.5-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.2

## 1.0.5-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.12.0-beta.1

## 1.0.5-beta.0

### Patch Changes

- Updated dependencies [d4bc3af]
- Updated dependencies [3d2dd60]
  - @openapi-qraft/plugin@1.12.0-beta.0

## 1.0.4-beta.5

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.5

## 1.0.4-beta.4

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.4

## 1.0.4-beta.3

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.3

## 1.0.4-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.2

## 1.0.4-beta.1

### Patch Changes

- Updated dependencies [3d2dd60]
  - @openapi-qraft/plugin@1.11.0-beta.1

## 1.0.4-beta.0

### Patch Changes

- @openapi-qraft/plugin@1.11.0-beta.0

## 1.0.3

### Patch Changes

- 1ed521e: Default behavior now removes `.ts` extension from import paths. This behavior can be overridden for the `@openapi-qraft/tanstack-query-react-plugin` using the `--openapi-types-import-path <path>` option, which allows specifying the full import path, including the `.ts` extension.
  - @openapi-qraft/plugin@1.10.1

## 1.0.3-beta.2

### Patch Changes

- @openapi-qraft/plugin@1.10.1-beta.2

## 1.0.3-beta.1

### Patch Changes

- @openapi-qraft/plugin@1.10.1-beta.1

## 1.0.3-beta.0

### Patch Changes

- 1ed521e: Default behavior now removes `.ts` extension from import paths. This behavior can be overridden for the `@openapi-qraft/tanstack-query-react-plugin` using the `--openapi-types-import-path <path>` option, which allows specifying the full import path, including the `.ts` extension.
  - @openapi-qraft/plugin@1.10.1-beta.0

## 1.0.2

### Patch Changes

- Updated dependencies [b04f28d]
  - @openapi-qraft/plugin@1.10.0

## 1.0.1

### Patch Changes

- Updated dependencies [943a9d3]
- Updated dependencies [3a75364]
  - @openapi-qraft/plugin@1.9.0

## 1.0.0

### Major Changes

- c545cb2: chore: First release of the `@openapi-qraft/*` packages.

## 1.0.0-beta.1

### Major Changes

- 2034eba: First release of the `@openapi-qraft/*` packages.
