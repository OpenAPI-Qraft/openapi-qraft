---
'@openapi-qraft/tanstack-query-react-plugin': patch
---

Emit explicit named callback imports from `@openapi-qraft/react/callbacks/index` and a `const allCallbacks = { ... } as const` object instead of `import * as allCallbacks` when generating `create-api-client.ts` with `callbacks:all`, filtering out `query` and `infiniteQuery` when targeting `@tanstack/react-query` `< 5.108.1`.
