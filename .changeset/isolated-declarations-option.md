---
'@openapi-qraft/tanstack-query-react-plugin': minor
---

Add opt-in `--isolated-declarations [bool]` CLI option (default `false`) to emit explicit `readonly` type annotations on `services/index.ts` and deprecated `<name>Service` exports for TypeScript `--isolatedDeclarations` compatibility while preserving compact `as const` output by default for IDE `Cmd+B` / Find Usages ergonomics.
