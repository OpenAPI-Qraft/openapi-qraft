---
'@qraft/asyncapi-plugin': minor
'@qraft/asyncapi-typescript-plugin': minor
'@qraft/plugin': patch
---

Drop `@asyncapi/parser` and Rollup vendoring in `@qraft/asyncapi-plugin`, unify the plugin API around `schema`, and add an AsyncAPI 3.x-aware external `$ref` bundler:

- Remove `@asyncapi/parser` and Rollup `_vendor`/`_virtual` bundling from `@qraft/asyncapi-plugin` (compiling directly with `tsc`), reducing published output size from ~16 MB to ~35 KB and eliminating the broken `@asyncapi/parser` `.d.ts` type import.
- Remove `document` (`AsyncAPIDocumentInterface`) and rename `rawSchema` to `schema` across `@qraft/asyncapi-plugin` (`readSchema`, `AsyncAPIQraftCommandActionOptions`) and `@qraft/asyncapi-typescript-plugin` (`asyncapiTS(schema, options)`, `generateSchemaTypes`, `AsyncAPIContext`).
- Add explicit AsyncAPI `3.x` version enforcement, flow-style and indented YAML support, `redocly: true` support, and `resolve.http.headers` forwarding (root and API-level) with redirect-safe header matching.
- Add `bundleAsyncAPIDocument` to resolve and hoist external local/HTTP `$ref`s into the appropriate AsyncAPI 3.0 `components/*` sections while preserving root `$ref` topology, `$refs` metadata, and circular references.
- Fix the lowercase `/docs/codegen/cli/redocly-config` documentation links in `@qraft/plugin`.
