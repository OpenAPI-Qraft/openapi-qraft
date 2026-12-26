---
'@openapi-qraft/tanstack-query-react-plugin': patch
'@openapi-qraft/react': patch
---

Emit explicit named callback imports from `@openapi-qraft/react/callbacks/index` instead of namespace barrel imports (`import * as allCallbacks` / `import type * as allCallbacks`) when generating `create-api-client.ts`:

- Define `const allCallbacks = { ... } as const` (for `callbacks:all`) and `type AllCallbacks = { ... }` / `Record<never, never>` (for `callbacks:none` and subset callbacks).
- Scope generated callback imports and `AllCallbacks` strictly to callbacks emitted across the generated service operations (respecting `--filter-callbacks`, operation types, and `@tanstack/react-query` `< 5.108.1` capability filtering).
- Widen `APIUtilityClientServices` and the 2-argument `qraftAPIClient` overload constraint from `Pick<PartialServiceMethods, UtilityOperationCallbacks>` to `PartialServiceMethods` so clients with filtered callback subsets that exclude utility callbacks compile cleanly.
