---
'@openapi-qraft/react': minor
---

Export `InvalidJwtError` from `@openapi-qraft/react/Unstable_QraftSecureRequestFn` and simplify internal JWT decoding:

- Export `InvalidJwtError` with `Symbol.for('@qraft/InvalidJwtError')`-backed `[Symbol.hasInstance]` support so `error instanceof InvalidJwtError` works reliably across duplicate bundles and realms.
- Preserve a leading UTF-8 BOM (`ignoreBOM: true`) in `TextDecoder` so BOM-prefixed JSON payloads are rejected consistently with `InvalidJwtError`.
- Simplify internal `jwtDecode` by removing the `decodeURIComponent` fallback, falling back to default `new TextDecoder()` when `{ fatal: true, ignoreBOM: true }` is unsupported, and relying on `atob` and `Uint8Array.from` directly.
