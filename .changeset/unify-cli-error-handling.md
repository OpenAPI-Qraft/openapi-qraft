---
'@openapi-qraft/cli': minor
'@openapi-qraft/plugin': minor
'@openapi-qraft/openapi-typescript-plugin': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
'@qraft/cli': minor
'@qraft/cli-utils': minor
'@qraft/plugin': minor
'@qraft/asyncapi-plugin': minor
'@qraft/asyncapi-typescript-plugin': minor
---

Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:

- Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
- Classify user vs internal errors with `QraftCliError` and normalize exit codes.
- Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.
