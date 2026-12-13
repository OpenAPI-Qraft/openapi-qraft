---
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/cli': minor
'@openapi-qraft/react': patch
---

Add the `--filter-callbacks <patterns...>` option to filter callback method types generated in service interfaces (`services/*.ts`) and prune unused imports:

- **`@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli`**:
  - Support global modes: `all` (default), `none` (keeps only `schema` and `types`), `used` (union of callbacks across all `--create-api-client-fn` definitions), and explicit callback names or `micromatch` glob patterns with exclusions (e.g., `*Options`, `*,!use*`, `operationInvokeFn`).
  - Support per-operation rules by HTTP method and OpenAPI path via CLI (`'/files/** => queryOptions,infiniteQueryOptions'`, `'patch,delete /approval_policies/** => mutationOptions'`) and `redocly.yaml` (`x-openapi-qraft.filter-callbacks`), with optional global fallback and last-match-wins precedence.
  - Validate conflicts with `--create-api-client-fn`, failing with a clear error when an explicitly requested callback is excluded across all compatible operations, while respecting `--queryable-write-operations` and target `@tanstack/react-query` version capabilities.
- **`@openapi-qraft/react`**:
  - Relax `OperationDeclaration` so generated service operations remain type-compatible with `qraftAPIClient` when `operationInvokeFn` is filtered out.
