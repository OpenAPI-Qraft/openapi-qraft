---
'@qraft/asyncapi-typescript-plugin': minor
---

Finalize the v1.0 generated TypeScript contract for AsyncAPI 3.x documents:

- Restrict optional `payload?` and `headers?` generation to object schemas whose properties are all optional, fixing primitives, arrays, unions (`oneOf`/`anyOf`), `nullable`, `allOf`, empty `{}` schemas, boolean schemas, and adding cycle protection for recursive `$ref`s.
- Unify `components.parameters` and `channels[ch].parameters` to emit AsyncAPI 3.0 Parameter Object types (`{ location?, default?, enum?: [...] }` with `readonly` properties and `readonly [...]` tuples under `--immutable`, `{}` when empty, preserving `$ref` links `components["parameters"][key]` and clean TSDoc without `@enum {unknown}`), removing the invalid AsyncAPI 2.x `schema` field; align `components.serverVariables` to the same Server Variable Object shape (`{ default?, enum?: [...] }`).
- Move `operations[op].summary` from a literal type property to TSDoc comments alongside `title` and `description` on both `operations` and `channels`.
- Expand `interface components` to 13 structural sections by adding `channels`, `operations`, `replies`, and `serverVariables`, with `$ref` alias support and consistent `--alphabetize` / `--exclude-deprecated` handling across all 13 sections.
- Propagate root `defaultContentType` as fallback into `message.contentType`, and emit `readonly [...]` tuples under `--immutable` for channel servers and operation/reply messages.
