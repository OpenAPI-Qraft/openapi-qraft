---
'@openapi-qraft/react': patch
---

Remove the `Buffer` fallback from JWT decoding, so bundlers no longer pull in a `Buffer` polyfill for browser builds. Base64 is now decoded with `atob` and `TextDecoder`.
