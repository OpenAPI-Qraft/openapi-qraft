---
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/cli': minor
---

Extend `--service-object-exports` to a 3-mode option (`deprecated | true | false`) and tighten `[bool]` CLI option validation:

- Change `--service-object-exports [mode]` to accept `'deprecated'` (default), `'true'`, or `'false'`:
  - `deprecated` _(default)_: emits `export const <name>Service` and `export type Services` with `@deprecated` JSDoc warnings.
  - `true`: emits `export const <name>Service` and `export type Services` without `@deprecated` JSDoc warnings.
  - `false` _(recommended)_: omits `export const <name>Service`, `export type Services`, and the `export type { Services }` re-export in the root `index.ts` (while keeping `export interface <Name>Service` and individual operation exports).
- Tighten validation of `[bool]` CLI options so `parseBooleanOption` rejects non-boolean values instead of silently treating them as `true`.
