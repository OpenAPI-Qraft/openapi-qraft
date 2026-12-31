---
'@qraft/asyncapi-typescript-plugin': minor
---

Emit optional `readonly $refs?: ...` key metadata on generated AsyncAPI `operations` and `channels` by default, add the `--ref-metadata [bool]` option to disable it, and fix RFC 6901 JSON Pointer decoding:

- Emit `readonly $refs?: ...` on `operations[op]` (`channel`, `messages`, `reply.channel`, `reply.messages`) and `channels[ch]` (`servers`) with `readonly` string literal keys and tuples matching the raw local `$ref` pointers in the source AsyncAPI document (omitting empty `$refs` blocks).
- Add the `--ref-metadata [bool]` CLI option (Redocly YAML: `ref-metadata: false`) and programmatic `refMetadata?: boolean` option (default `true`) to disable `$refs` generation when desired.
- Fix RFC 6901 JSON Pointer decoding (`~1` and `~0` escapes, plus safe percent-decoding) when extracting `$ref` keys across `operations`, `channels`, `components` (`messageTraits`, `replyAddresses`, `correlationIds`, `schemas`, `servers`), and internal `$ref` resolution.
