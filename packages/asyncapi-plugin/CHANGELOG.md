# @qraft/asyncapi-plugin

## 1.0.0-beta.14

### Minor Changes

- 717fcd3: Drop `@asyncapi/parser` and Rollup bundling in `@qraft/asyncapi-plugin`, unify the plugin API around `schema`, and add an AsyncAPI 3.x-aware external `$ref` bundler:
  - Remove `@asyncapi/parser` and Rollup `_vendor`/`_virtual` bundling from `@qraft/asyncapi-plugin` (compiling directly with `tsc`), reducing published output size from ~16 MB to ~35 KB and eliminating the broken `@asyncapi/parser` `.d.ts` type import.
  - Remove `document` (`AsyncAPIDocumentInterface`) and rename `rawSchema` to `schema` across `@qraft/asyncapi-plugin` (`readSchema`, `AsyncAPIQraftCommandActionOptions`) and `@qraft/asyncapi-typescript-plugin` (`asyncapiTS(schema, options)`, `generateSchemaTypes`, `AsyncAPIContext`).
  - Add explicit AsyncAPI `3.x` version enforcement, flow-style and indented YAML support, `redocly: true` support, and root plus per-API `resolve.http.headers` support via Redocly's `readFileFromUrl`.
  - Add `bundleAsyncAPIDocument` to resolve and hoist external local/HTTP `$ref`s into the appropriate AsyncAPI 3.0 `components/*` sections while preserving root `$ref` topology, `$refs` metadata, and circular references.
  - Fix the lowercase `/docs/codegen/cli/redocly-config` documentation links in `@qraft/plugin`.

### Patch Changes

- dc6a6bd: Replace placeholder README files with accurate package documentation and align package metadata (`description`, `keywords`, `homepage`, `bugs`, and `packageManager`) across `@qraft/asyncapi-plugin`, `@qraft/asyncapi-typescript-plugin`, `@qraft/plugin`, and `@qraft/cli`.
- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/plugin@1.0.0-beta.14

## 1.0.0-beta.13

### Patch Changes

- @qraft/plugin@1.0.0-beta.13

## 1.0.0-beta.12

### Minor Changes

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- 7e0b1dc: Update runtime dependencies (`@redocly/openapi-core`, `js-yaml`, `@typescript-eslint/utils`) to patched versions addressing Dependabot security advisories.
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @qraft/plugin@1.0.0-beta.12

## 1.0.0-beta.11

### Patch Changes

- Updated dependencies [daf7294]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @qraft/plugin@1.0.0-beta.11

## 1.0.0-beta.10

### Patch Changes

- @qraft/plugin@1.0.0-beta.10

## 1.0.0-beta.9

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
  - @qraft/plugin@1.0.0-beta.9

## 1.0.0-beta.8

### Patch Changes

- @qraft/plugin@1.0.0-beta.8

## 1.0.0-beta.7

### Patch Changes

- @qraft/plugin@1.0.0-beta.7

## 1.0.0-beta.6

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
- 55a23fd: Updated the openapi-typescript package to the current compatible version.

### Patch Changes

- 4f646ec: Refactored AsyncAPI enum-values ref resolution to match openapi-typescript@7.13.0 while keeping the main schema transform flow readable.
- Updated dependencies [6a2f1ed]
  - @qraft/plugin@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- 5041c44: Align release pipeline with the new publishable package set.
  - @qraft/plugin@1.0.0-beta.5

## 1.0.0-beta.4

### Patch Changes

- @qraft/plugin@1.0.0-beta.4

## 1.0.0-beta.3

### Patch Changes

- @qraft/plugin@1.0.0-beta.3

## 1.0.0-beta.2

### Patch Changes

- @qraft/plugin@1.0.0-beta.2

## 1.0.0-beta.1

### Patch Changes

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
  - @qraft/plugin@1.0.0-beta.0
