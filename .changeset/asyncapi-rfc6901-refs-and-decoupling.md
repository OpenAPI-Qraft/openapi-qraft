---
'@qraft/asyncapi-typescript-plugin': patch
---

Replace remaining `oapiRef` and `@redocly/openapi-core` usages with an RFC 6901-compliant `$ref` type builder and public `openapi-typescript` exports:

- Drop `@redocly/openapi-core` dependency and private `openapi-typescript/dist/lib/*` imports in favor of public `'openapi-typescript'` root exports.
- Replace `oapiRef` across channels, servers, messages, operations, and schemas with RFC 6901-compliant `buildLocalRefType` and `buildEnumValuesRefType` helpers (handling `%2F`, `%7E1`, raw `%`, literal `"properties"` keys, and `prefixItems`).
- Follow chained local `$ref`s with cycle protection in `resolveRef`, clear `enumCache` cleanly around runs, and unify `ctx.transform` handling.
