---
'@openapi-qraft/react': minor
---

Add the `migrate-to-options-and-filters` jscodeshift codemod and bundle its configuration JSON schema in `@openapi-qraft/react`:

- **Codemod (`@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.js`)**: Automatically migrates `@openapi-qraft/react` calls from legacy positional/filter signatures to the unified `options` and `filters` object API across hooks, imperative fetch methods, cache methods, `QueryClient` resolution, and context-based client factories.
- **Unified Strict JSON Config & Schema**: Supports `--config <path>` with strict JSON validation, per-client `importSpecifiers` / `outputDir` / `factory` / `queryClient` configuration, and bundles `migrate-to-options-and-filters.schema.json` in `dist/codemods/` for editor autocompletion and validation.
- **Legacy Codemods**: Bundles `migrate-to-v2-codemod.js` and `migrate-to-v2.6.0-codemod.js` in `dist/codemods/` via `@openapi-qraft/react-client-codemod`.
