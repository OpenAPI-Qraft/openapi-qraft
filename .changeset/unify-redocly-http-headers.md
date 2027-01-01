---
'@qraft/plugin': patch
'@qraft/asyncapi-plugin': patch
'@openapi-qraft/plugin': patch
---

Use `@redocly/openapi-core`'s `readFileFromUrl` (wrapped via `@qraft/plugin/lib/readFileFromUrl`) for HTTP fetching and `resolve.http.headers` matching in `@qraft/asyncapi-plugin`, and unify root plus per-API `resolve.http.headers` merging via `getMergedRedoclyConfig` in `@qraft/plugin` for both OpenAPI and AsyncAPI plugins.
