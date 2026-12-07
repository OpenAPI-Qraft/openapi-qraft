---
'@openapi-qraft/tanstack-query-react-plugin': patch
'@openapi-qraft/tanstack-query-react-types': patch
---

Remove redundant `NoInfer` wrappers from `setQueryData` and `setInfiniteQueryData` updater types so TypeScript's built-in `NoInfer` no longer rejects valid object literals for nullable (`T | null`) and object union (`A | B`) operation responses.
