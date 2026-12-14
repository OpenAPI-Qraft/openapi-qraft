---
'@openapi-qraft/tanstack-query-react-plugin': patch
---

Emit explicit named callback imports from `@openapi-qraft/react/callbacks/index` instead of namespace barrel imports (`import * as allCallbacks` / `import type * as allCallbacks`) when generating `create-api-client.ts`, defining `const allCallbacks = { ... } as const` (for `callbacks:all`) and `type AllCallbacks = { ... }` (for `callbacks:none` and subset callbacks) without `query` and `infiniteQuery` when targeting `@tanstack/react-query` `< 5.108.1`.
