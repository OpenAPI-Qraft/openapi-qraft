---
'@qraft/asyncapi-typescript-plugin': patch
---

Inherit `name` from `message.traits` when generating AsyncAPI message types if `name` is not explicitly declared on the message itself, while continuing not to synthesize `name` from the message key when absent from both the message and its traits.
