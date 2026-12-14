---
'@openapi-qraft/react': patch
---

Remove `Buffer` dependency from internal JWT decoding (`jwtDecode`), using `atob` with `TextDecoder` / `decodeURIComponent` UTF-8 decoding and Latin-1 fallback for browser and edge runtime compatibility.
