---
'@openapi-qraft/tanstack-query-react-plugin': minor
---

Add opt-in `--isolated-declarations [bool]` CLI option (default `false`) to emit explicit TypeScript `--isolatedDeclarations`-compatible type annotations across all 4 affected generated surfaces while keeping default generated output completely unchanged:

- `services/index.ts` (`export const services: { readonly ... }`)
- deprecated `export const <name>Service: { readonly ... }`
- client factory `DefaultCallbacks` and `AllCallbacks` explicit `{ readonly <cb>: typeof <cb>; ... }` type literals
- generated React context exports (`import type { Context } from 'react'` with `Context as ReactContext` aliasing on collision, plus explicit `: Context<...>` annotation)
