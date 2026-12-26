---
'@openapi-qraft/tanstack-query-react-types': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
---

Add `QraftServiceOperation` interface and widen `OperationSchema` `mediaType`/`security` to `readonly string[]` so generated `services/index.ts` emits compact `as const` exports without explicit `typeof` annotations, improving IDE Find Usages experience while preserving `declaration: true` compatibility.
