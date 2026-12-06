---
'@openapi-qraft/react': patch
---

Ignore explicit `queryKey: undefined` and `mutationKey: undefined` in query and mutation filter composers so filters fall back to the operation's base key instead of passing `undefined` keys to TanStack Query.
