---
'@openapi-qraft/react': patch
---

Simplify internal `OperationDeclaration` type constraint by removing the redundant `Partial<Record<..., any>>` intersection from `OperationDeclaration[QraftServiceOperationsToken]` and narrowing `types: any` to `types: unknown`, reducing type-checking overhead on `UnionServiceOperationsDeclaration`.
