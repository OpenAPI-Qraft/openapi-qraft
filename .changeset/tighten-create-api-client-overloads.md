---
'@openapi-qraft/tanstack-query-react-plugin': patch
---

Tighten generated non-branded `createAPIClient` basic overloads with mutually exclusive `?: never` properties (`CreateAPIBasicQueryClientOptions & { requestFn?: never; baseUrl?: never }` and `CreateAPIBasicClientOptions & { queryClient?: never }`) to prevent wider non-literal option objects with invalid or incomplete fields from silently falling back to a basic overload.

This is a soft breaking change at type-checking time for callers passing wider non-literal config objects (for example, an object containing both `queryClient` and `baseUrl` without `requestFn`, or an invalid `requestFn`) that previously matched a basic overload by accident.
