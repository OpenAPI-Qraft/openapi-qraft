---
'@qraft/plugin': patch
'@openapi-qraft/plugin': patch
---

Unify root and per-API `apis.<name>.resolve.http.headers` merging via `getMergedRedoclyConfig` in `@qraft/plugin` and apply it in `@openapi-qraft/plugin` so per-API HTTP authentication headers work consistently alongside root-level rules.
