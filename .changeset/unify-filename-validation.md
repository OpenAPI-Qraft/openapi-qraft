---
'@qraft/plugin': patch
'@openapi-qraft/openapi-typescript-plugin': patch
'@qraft/asyncapi-typescript-plugin': patch
'@openapi-qraft/tanstack-query-react-plugin': patch
---

Unify generated filename validation primitives in `@qraft/plugin`, detect cross-plugin `.ts`/`.d.ts` TypeScript module stem collisions in `validateUniqueGeneratorFilePaths`, and remove cross-plugin `openapiTypesFileName` coupling from `@openapi-qraft/tanstack-query-react-plugin`.
