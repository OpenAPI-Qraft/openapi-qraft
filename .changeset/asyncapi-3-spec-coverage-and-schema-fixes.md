---
'@qraft/asyncapi-typescript-plugin': minor
'@openapi-qraft/openapi-typescript-plugin': patch
---

Complete AsyncAPI 3.0 spec coverage, fix schema transformation bugs, and make `--default-non-nullable [bool]` configurable in both plugins:

- Implement RFC 7396 JSON Merge Patch for `message.traits` and `operation.traits` (fixing multi-trait and message+trait header merging, null deletion, and trait-inherited TSDoc and `deprecated` alignment under `--exclude-deprecated`).
- Add Multi-Format Schema Object (`{ schemaFormat, schema }`) support for AsyncAPI 3.0, JSON Schema (Draft-07 / 2019-09 / 2020-12), and OpenAPI 3.0 / 3.1 formats (preserving `ctx.transform` hook / `unknown` fallback for unsupported formats such as Avro).
- Support root `$ref` channels/operations/replies, `#/components/channels/*` and `#/components/servers/*` references, and inline channel/operation/reply message objects.
- Fix `schema-object.ts` edge cases: `const: null`, Draft-07 `definitions`, `$defs` `readOnly`, unique `anyOf`/`oneOf` enum paths, `type: [...]` composition deduplication, `items: false`, boolean/null property guards, `--additional-properties` with explicit `additionalProperties: false`, and `--enum-values` on inline operation messages.
- Update `--default-non-nullable [bool]` with `parseBooleanOption` (default `true`) in both `@qraft/asyncapi-typescript-plugin` and `@openapi-qraft/openapi-typescript-plugin` so `--default-non-nullable false` and `default-non-nullable: false` in `redocly.yaml` work as documented.
