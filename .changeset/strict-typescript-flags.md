---
'@openapi-qraft/react': patch
'@openapi-qraft/tanstack-query-react-plugin': patch
'@openapi-qraft/tanstack-query-react-types': patch
---

Support stricter TypeScript compiler flags (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations`) for published packages and generated OpenAPI clients:

- Emit TypeScript 5.4+-compatible explicit type annotations for generated context exports, `AllCallbacks`/`DefaultCallbacks` type aliases, `services` index exports, and deprecated `<name>Service` objects so generated clients pass `isolatedDeclarations: true` and `verbatimModuleSyntax: true`.
- Fix `exactOptionalPropertyTypes` incompatibilities in `@openapi-qraft/tanstack-query-react-types` for `initialData: undefined` in `UnusedSkipToken` options, `initialPageParam: undefined` when all parameters are optional, `requestFn: undefined`, and `queryFn: undefined` / `mutationFn: undefined` (preserving mutual exclusion with `requestFn`/`baseUrl`), and reuse the exported `QueryFnOptions` type in `ServiceOperationMutation` to avoid duplicate types.
- Omit own properties with `undefined` values when constructing internal request, query, and mutation option objects in `@openapi-qraft/react` (without weakening `RequestFnInfo` or `OperationSchema`), fix `noUncheckedIndexedAccess` checks, and add explicit return types for `isolatedDeclarations`.
- Enable `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `isolatedDeclarations` in `tsconfig.build.json` for `@openapi-qraft/react` and `@openapi-qraft/tanstack-query-react-types`.
