# @qraft/asyncapi-typescript-plugin

## 1.0.0-beta.14

### Minor Changes

- 100c47c: Complete AsyncAPI 3.0 spec coverage, fix schema transformation bugs, and make `--default-non-nullable [bool]` configurable in both plugins:
  - Implement RFC 7396 JSON Merge Patch for `message.traits` and `operation.traits` (fixing multi-trait and message+trait header merging, null deletion, and trait-inherited TSDoc and `deprecated` alignment under `--exclude-deprecated`).
  - Add Multi-Format Schema Object (`{ schemaFormat, schema }`) support for AsyncAPI 3.0, JSON Schema (Draft-07 / 2019-09 / 2020-12), and OpenAPI 3.0 / 3.1 formats (preserving `ctx.transform` hook / `unknown` fallback for unsupported formats such as Avro).
  - Support root `$ref` channels/operations/replies, `#/components/channels/*` and `#/components/servers/*` references, and inline channel/operation/reply message objects.
  - Fix `schema-object.ts` edge cases: `const: null`, Draft-07 `definitions`, `$defs` `readOnly`, unique `anyOf`/`oneOf` enum paths, `type: [...]` composition deduplication, `items: false`, boolean/null property guards, `--additional-properties` with explicit `additionalProperties: false`, and `--enum-values` on inline operation messages.
  - Update `--default-non-nullable [bool]` with `parseBooleanOption` (default `true`) in both `@qraft/asyncapi-typescript-plugin` and `@openapi-qraft/openapi-typescript-plugin` so `--default-non-nullable false` and `default-non-nullable: false` in `redocly.yaml` work as documented.

- 717fcd3: Drop `@asyncapi/parser` and Rollup bundling in `@qraft/asyncapi-plugin`, unify the plugin API around `schema`, and add an AsyncAPI 3.x-aware external `$ref` bundler:
  - Remove `@asyncapi/parser` and Rollup `_vendor`/`_virtual` bundling from `@qraft/asyncapi-plugin` (compiling directly with `tsc`), reducing published output size from ~16 MB to ~35 KB and eliminating the broken `@asyncapi/parser` `.d.ts` type import.
  - Remove `document` (`AsyncAPIDocumentInterface`) and rename `rawSchema` to `schema` across `@qraft/asyncapi-plugin` (`readSchema`, `AsyncAPIQraftCommandActionOptions`) and `@qraft/asyncapi-typescript-plugin` (`asyncapiTS(schema, options)`, `generateSchemaTypes`, `AsyncAPIContext`).
  - Add explicit AsyncAPI `3.x` version enforcement, flow-style and indented YAML support, `redocly: true` support, and root plus per-API `resolve.http.headers` support via Redocly's `readFileFromUrl`.
  - Add `bundleAsyncAPIDocument` to resolve and hoist external local/HTTP `$ref`s into the appropriate AsyncAPI 3.0 `components/*` sections while preserving root `$ref` topology, `$refs` metadata, and circular references.
  - Fix the lowercase `/docs/codegen/cli/redocly-config` documentation links in `@qraft/plugin`.

- 822cd16: Emit optional `readonly $refs?: ...` key metadata on generated AsyncAPI `operations` and `channels` by default, add the `--ref-metadata [bool]` option to disable it, and fix RFC 6901 JSON Pointer decoding:
  - Emit `readonly $refs?: ...` on `operations[op]` (`channel`, `messages`, `reply.channel`, `reply.messages`) and `channels[ch]` (`servers`) with `readonly` string literal keys and tuples matching the raw local `$ref` pointers in the source AsyncAPI document (omitting empty `$refs` blocks).
  - Add the `--ref-metadata [bool]` CLI option (Redocly YAML: `ref-metadata: false`) and programmatic `refMetadata?: boolean` option (default `true`) to disable `$refs` generation when desired.
  - Fix RFC 6901 JSON Pointer decoding (`~1` and `~0` escapes, plus safe percent-decoding) when extracting `$ref` keys across `operations`, `channels`, `components` (`messageTraits`, `replyAddresses`, `correlationIds`, `schemas`, `servers`), and internal `$ref` resolution.

- 316a824: Finalize the v1.0 generated TypeScript contract for AsyncAPI 3.x documents:
  - Restrict optional `payload?` and `headers?` generation to object schemas whose properties are all optional, fixing primitives, arrays, unions (`oneOf`/`anyOf`), `nullable`, `allOf`, empty `{}` schemas, boolean schemas, and adding cycle protection for recursive `$ref`s.
  - Unify `components.parameters` and `channels[ch].parameters` to emit AsyncAPI 3.0 Parameter Object types (`{ location?, default?, enum?: [...] }` with `readonly` properties and `readonly [...]` tuples under `--immutable`, `{}` when empty, preserving `$ref` links `components["parameters"][key]` and clean TSDoc without `@enum {unknown}`), removing the invalid AsyncAPI 2.x `schema` field; align `components.serverVariables` to the same Server Variable Object shape (`{ default?, enum?: [...] }`).
  - Move `operations[op].summary` from a literal type property to TSDoc comments alongside `title` and `description` on both `operations` and `channels`.
  - Expand `interface components` to 13 structural sections by adding `channels`, `operations`, `replies`, and `serverVariables`, with `$ref` alias support and consistent `--alphabetize` / `--exclude-deprecated` handling across all 13 sections.
  - Propagate root `defaultContentType` as fallback into `message.contentType`, and emit `readonly [...]` tuples under `--immutable` for channel servers and operation/reply messages.

### Patch Changes

- 9aeae6a: Inherit `name` from `message.traits` (both `$ref` and inline traits, and align `headers`, `contentType`, and `correlationId` trait resolution with inline traits) when generating AsyncAPI message types if not explicitly declared on the message itself, while continuing not to synthesize `name` from the message key when absent from both the message and its traits.
- 960b397: Replace remaining `oapiRef` and `@redocly/openapi-core` usages with an RFC 6901-compliant `$ref` type builder and public `openapi-typescript` exports:
  - Drop `@redocly/openapi-core` dependency and private `openapi-typescript/dist/lib/*` imports in favor of public `'openapi-typescript'` root exports.
  - Replace `oapiRef` across channels, servers, messages, operations, and schemas with RFC 6901-compliant `buildLocalRefType` and `buildEnumValuesRefType` helpers (handling `%2F`, `%7E1`, raw `%`, literal `"properties"` keys, and `prefixItems`).
  - Follow chained local `$ref`s with cycle protection in `resolveRef`, clear `enumCache` cleanly around runs, and unify `ctx.transform` handling.

- dc6a6bd: Replace placeholder README files with accurate package documentation and align package metadata (`description`, `keywords`, `homepage`, `bugs`, and `packageManager`) across `@qraft/asyncapi-plugin`, `@qraft/asyncapi-typescript-plugin`, `@qraft/plugin`, and `@qraft/cli`.
- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/asyncapi-plugin@1.0.0-beta.14
  - @qraft/plugin@1.0.0-beta.14
  - @qraft/cli-utils@1.0.0-beta.14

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
