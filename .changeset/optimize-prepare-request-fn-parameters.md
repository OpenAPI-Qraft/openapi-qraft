---
'@openapi-qraft/react': patch
---

Optimize `prepareRequestFnParameters` and guard non-plain merging in `shelfMerge`:

- Return `queryParams` or `pageParam` by reference when `body` is absent or the other side has no non-`body` own keys, remove the intermediate `omitBodyFromPageParam` copy, and keep untouched parameter groups by reference during infinite-query merging.
- Treat only plain objects (`Object.prototype` or `null` prototype) as mergeable in `shelfMerge` and `prepareRequestFnParameters`, preventing corruption of `null`, arrays, `BodyInit`, and built-in instances.
- Preserve base `body` when `pageParam.body` is `undefined`, merge plain-object bodies at depth 1, and override with `pageParam.body` otherwise.
- Preserve predefined headers in `qraftPredefinedParametersRequestFn` when callers pass `parameters.header` as a `Headers` instance.
