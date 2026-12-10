---
'@openapi-qraft/plugin': minor
'@qraft/plugin': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/cli': minor
'@qraft/cli': minor
---

Unify `=>` as the primary separator for path-based CLI options and improve glob/method parsing:

- **`@openapi-qraft/plugin` / `@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli` / `@qraft/cli`**:
  - Support `=>` (with surrounding spaces) as the primary separator for `--filter-callbacks` (`<operationPattern> => <callbacks>`), `--operation-predefined-parameters` (`<operationPattern> => <params>`), and `--operation-name-modifier` (`<operationPattern> => <regex> => <replacement>`), cleanly supporting OpenAPI paths containing `:` (e.g., `post /v1/items:query => useQuery`).
  - Keep full backward compatibility with legacy `:` (and `==>`) syntax; emit a warning suggesting `=>` when legacy `:` is used with paths containing `:`.
  - Make `splitCommaSeparatedGlobs` brace-aware so brace globs like `/{a,b}/**` and `use{Query,Mutation}` are not split on inner commas.
  - Export `supportedOperationMethods` and `isSupportedOperationMethod` from `parseOperationGlobs`, validate unknown HTTP methods strictly, and support negated path starts (`!/internal/**`, `post !/internal/**`).
- **`@qraft/plugin`**:
  - Serialize `redocly.yaml` mappings for `filter-callbacks`, `operation-predefined-parameters`, and `operation-name-modifier` with `=>` so colon-containing paths (e.g., `'/v1/items:query': useQuery`) work without ambiguity.
