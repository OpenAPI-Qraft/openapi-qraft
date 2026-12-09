---
'@openapi-qraft/tanstack-query-react-types': minor
'@openapi-qraft/react': minor
---

Move `service-operation` type exports out of the root `@openapi-qraft/tanstack-query-react-types` entrypoint to a dedicated `@openapi-qraft/tanstack-query-react-types/service-operation` subpath, and relocate `ServiceOperationImperativeQueryOptions.ts` and `ServiceOperationImperativeInfiniteQueryOptions.ts` into `src/shared/imperative-query/`:

- **`@openapi-qraft/tanstack-query-react-types`**:
  - Remove `export type * from './service-operation/index.js'` from `src/index.ts` so the root entrypoint only re-exports `shared/*` types.
  - Expose `./service-operation` via `package.json` `exports`, `typesVersions`, and `rollup.config.mjs`.
  - Move `ServiceOperationImperativeQueryOptions.ts` and `ServiceOperationImperativeInfiniteQueryOptions.ts` from `src/service-operation/imperative-query/` to `src/shared/imperative-query/` while keeping `@openapi-qraft/tanstack-query-react-types/imperative-query` as their sole export subpath (not re-exported from `src/shared/index.ts` or `src/index.ts`).
- **`@openapi-qraft/react`**:
  - Update `callbacks/*` and type tests to import `ServiceOperation*` interfaces from `@openapi-qraft/tanstack-query-react-types/service-operation`.

**Migration (type-level breaking change)**:

If your code directly imports `ServiceOperationQuery`, `ServiceOperationMutation`, or individual `ServiceOperation*` operation interfaces (such as `ServiceOperationUseQuery`, `ServiceOperationQueryOptions`, etc.) from `@openapi-qraft/tanstack-query-react-types`, update those imports to `@openapi-qraft/tanstack-query-react-types/service-operation`. Generated service files and `shared/*` type imports remain unchanged.
