---
'@qraft/asyncapi-typescript-plugin': patch
---

Inherit `name` from `message.traits` (both `$ref` and inline traits, and align `headers`, `contentType`, and `correlationId` trait resolution with inline traits) when generating AsyncAPI message types if not explicitly declared on the message itself, while continuing not to synthesize `name` from the message key when absent from both the message and its traits.
