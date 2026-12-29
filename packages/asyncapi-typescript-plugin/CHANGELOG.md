# @qraft/asyncapi-typescript-plugin

## 1.0.0-beta.13

### Patch Changes

- f06dd10: Replace the direct `astToString` re-export from `openapi-typescript/dist/lib/ts.js` with a typed wrapper function and exported `AstToStringOptions` interface so consumers with `skipLibCheck: false` no longer hit `TS7016` in `dist/asyncapi.d.ts`.
  - @qraft/cli-utils@1.0.0-beta.13
  - @qraft/asyncapi-plugin@1.0.0-beta.13
  - @qraft/plugin@1.0.0-beta.13

## 1.0.0-beta.12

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
  - @qraft/cli-utils@1.0.0-beta.12
  - @qraft/asyncapi-plugin@1.0.0-beta.12

## 1.0.0-beta.11

### Patch Changes

- Updated dependencies [daf7294]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @qraft/plugin@1.0.0-beta.11
  - @qraft/asyncapi-plugin@1.0.0-beta.11
  - @qraft/cli-utils@1.0.0-beta.11

## 1.0.0-beta.10

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.10
- @qraft/asyncapi-plugin@1.0.0-beta.10
- @qraft/plugin@1.0.0-beta.10

## 1.0.0-beta.9

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
  - @qraft/asyncapi-plugin@1.0.0-beta.9
  - @qraft/cli-utils@1.0.0-beta.9
  - @qraft/plugin@1.0.0-beta.9

## 1.0.0-beta.8

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.8
- @qraft/asyncapi-plugin@1.0.0-beta.8
- @qraft/plugin@1.0.0-beta.8

## 1.0.0-beta.7

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.7
- @qraft/asyncapi-plugin@1.0.0-beta.7
- @qraft/plugin@1.0.0-beta.7

## 1.0.0-beta.6

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
- 55a23fd: Updated the openapi-typescript package to the current compatible version.

### Patch Changes

- Updated dependencies [6a2f1ed]
- Updated dependencies [4f646ec]
- Updated dependencies [55a23fd]
  - @qraft/asyncapi-plugin@1.0.0-beta.6
  - @qraft/cli-utils@1.0.0-beta.6
  - @qraft/plugin@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- 5041c44: Align release pipeline with the new publishable package set.
- Updated dependencies [5041c44]
  - @qraft/asyncapi-plugin@1.0.0-beta.5
  - @qraft/cli-utils@1.0.0-beta.5
  - @qraft/plugin@1.0.0-beta.5

## 1.0.0-beta.4

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.4
- @qraft/asyncapi-plugin@1.0.0-beta.4
- @qraft/plugin@1.0.0-beta.4

## 1.0.0-beta.3

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.3
- @qraft/asyncapi-plugin@1.0.0-beta.3
- @qraft/plugin@1.0.0-beta.3

## 1.0.0-beta.2

### Patch Changes

- 5b080ee: Added AsyncAPI `Parameter Object` support for channel parameters: we now type channel params as `string` by default and
  as literal unions when `enum` is provided, and we generate `location`/`enum`/`default` in `components.parameters`.
- 9eb4506: Generate AsyncAPI descriptions as TSDoc comments consistently instead of `description` type properties in generated output. Updated snapshots accordingly.
  - @qraft/cli-utils@1.0.0-beta.2
  - @qraft/asyncapi-plugin@1.0.0-beta.2
  - @qraft/plugin@1.0.0-beta.2

## 1.0.0-beta.1

### Patch Changes

- @qraft/cli-utils@1.0.0-beta.1
- @qraft/asyncapi-plugin@1.0.0-beta.1
- @qraft/plugin@1.0.0-beta.1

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

### Patch Changes

- Updated dependencies [a282960]
  - @qraft/asyncapi-plugin@1.0.0-beta.0
  - @qraft/cli-utils@1.0.0-beta.0
  - @qraft/plugin@1.0.0-beta.0
