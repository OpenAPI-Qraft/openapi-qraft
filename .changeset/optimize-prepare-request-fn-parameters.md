---
'@openapi-qraft/react': patch
---

Improve infinite-query parameter/body merging and non-plain value handling:

- Avoid unnecessary cloning when preparing query parameters: reuse `parameters` (and untouched nested groups such as `path` or `header`) by reference when possible. Custom `requestFn` implementations should treat `requestInfo.parameters` as readonly.
- Treat only plain objects (`Object.prototype` or `null` prototype) as mergeable so `null`, arrays, `BodyInit` (`string`, `FormData`, `Blob`, `URLSearchParams`, `ArrayBuffer`, `ReadableStream`), and built-in instances are preserved instead of being coerced into `{}`.
- Ignore `undefined` overrides for `pageParam.body` and parameter groups (preserving base values), shallow-merge plain-object bodies, and let other `pageParam.body` values override cleanly.
- Preserve predefined headers in `qraftPredefinedParametersRequestFn` when callers pass `parameters.header` as a `Headers` instance or `[name, value]` tuple array, and support tuple-array `HeadersInit` entries in `mergeHeaders`.
