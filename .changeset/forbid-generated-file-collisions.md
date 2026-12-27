---
'@openapi-qraft/tanstack-query-react-plugin': patch
'@qraft/plugin': patch
---

Reject generated filename collisions and invalid helper/client filenames:

- Validate `--create-api-client-options-fn` and `--create-api-client-fn` filenames as flat path segments, rejecting path separators, `.`/`..`, and extra colons across sub-options.
- Apply reserved generated filename checks and case-insensitive uniqueness checks consistently across options, client, and context filenames, including early collision checks against `create-predefined-parameters-request-fn` and `--openapi-types-file-name`.
- Detect case-insensitive duplicate generated output paths across plugins in `QraftCommand` and `writeGeneratorFiles` before any directory cleanup or file writes (throwing `QraftCliError` with `ERR_DUPLICATE_GENERATED_FILE`).
- Note: Because collision detection is now always case-insensitive across all platforms, configurations with case-only colliding filenames that previously appeared to work on case-sensitive filesystems (e.g. Linux) will now fail with an error.
