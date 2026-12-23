---
'@openapi-qraft/tanstack-query-react-plugin': patch
'@qraft/plugin': patch
---

Reject generated filename collisions and invalid helper/client filenames:

- Validate `--create-api-client-options-fn` and `--create-api-client-fn` filenames as flat path segments, rejecting path separators and `.`/`..`.
- Apply reserved generated filename checks consistently to API client and context filenames.
- Detect duplicate generated output paths in `writeGeneratorFiles` before writing files so cross-plugin collisions fail instead of silently overwriting each other.
