# @qraft/cli

## 1.0.0-beta.14

### Patch Changes

- dc6a6bd: Replace placeholder README files with accurate package documentation and align package metadata (`description`, `keywords`, `homepage`, `bugs`, and `packageManager`) across `@qraft/asyncapi-plugin`, `@qraft/asyncapi-typescript-plugin`, `@qraft/plugin`, and `@qraft/cli`.
- Updated dependencies [100c47c]
- Updated dependencies [717fcd3]
- Updated dependencies [9aeae6a]
- Updated dependencies [822cd16]
- Updated dependencies [960b397]
- Updated dependencies [dc6a6bd]
- Updated dependencies [316a824]
- Updated dependencies [5818b0c]
- Updated dependencies [d97d5c9]
- Updated dependencies [a63b49a]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.14
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.15
  - @qraft/asyncapi-plugin@1.0.0-beta.14
  - @qraft/plugin@1.0.0-beta.14
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.15
  - @openapi-qraft/plugin@2.15.0-beta.15
  - @qraft/cli-utils@1.0.0-beta.14

## 1.0.0-beta.13

### Patch Changes

- Updated dependencies [f06dd10]
- Updated dependencies [f643e92]
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.13
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.14
  - @openapi-qraft/plugin@2.15.0-beta.14
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.14
  - @qraft/cli-utils@1.0.0-beta.13
  - @qraft/asyncapi-plugin@1.0.0-beta.13
  - @qraft/plugin@1.0.0-beta.13

## 1.0.0-beta.12

### Minor Changes

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- Updated dependencies [d3cb715]
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [43bbe62]
- Updated dependencies [8da9eab]
- Updated dependencies [3458c7f]
- Updated dependencies [b2f59be]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.13
  - @qraft/plugin@1.0.0-beta.12
  - @openapi-qraft/plugin@2.15.0-beta.13
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.13
  - @qraft/cli-utils@1.0.0-beta.12
  - @qraft/asyncapi-plugin@1.0.0-beta.12
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.12

## 1.0.0-beta.11

### Minor Changes

- d4ea325: Unify `=>` as the primary separator for path-based CLI options and improve glob/method parsing:
  - **`@openapi-qraft/plugin` / `@openapi-qraft/tanstack-query-react-plugin` / `@openapi-qraft/cli` / `@qraft/cli`**:
    - Support `=>` (with surrounding spaces) as the primary separator for `--filter-callbacks` (`<operationPattern> => <callbacks>`), `--operation-predefined-parameters` (`<operationPattern> => <params>`), and `--operation-name-modifier` (`<operationPattern> => <regex> => <replacement>`), cleanly supporting OpenAPI paths containing `:` (e.g., `post /v1/items:query => useQuery`).
    - Keep full backward compatibility with legacy `:` (and `==>`) syntax; emit a warning suggesting `=>` when legacy `:` syntax contains multiple colons.
    - Make `splitCommaSeparatedGlobs` brace-aware so brace globs like `/{a,b}/**` and `use{Query,Mutation}` are not split on inner commas.
    - Export `supportedOperationMethods` and `isSupportedOperationMethod` from `parseOperationGlobs`, validate unknown HTTP methods strictly, and support negated path starts (`!/internal/**`, `post !/internal/**`).
  - **`@qraft/plugin`**:
    - Serialize `redocly.yaml` mappings for `filter-callbacks`, `operation-predefined-parameters`, and `operation-name-modifier` with `=>` so colon-containing paths (e.g., `'/v1/items:query': useQuery`) work without ambiguity.

### Patch Changes

- Updated dependencies [daf7294]
- Updated dependencies [d4ea325]
- Updated dependencies [4276d3a]
- Updated dependencies [e64aa31]
- Updated dependencies [2cb22fe]
- Updated dependencies [acd81e0]
- Updated dependencies [c554ea1]
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.12
  - @qraft/plugin@1.0.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.12
  - @qraft/asyncapi-plugin@1.0.0-beta.11
  - @qraft/cli-utils@1.0.0-beta.11
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.11
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.12

## 1.0.0-beta.10

### Patch Changes

- Updated dependencies [2440e9a]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.11
  - @openapi-qraft/plugin@2.15.0-beta.11
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.11
  - @qraft/cli-utils@1.0.0-beta.10
  - @qraft/asyncapi-plugin@1.0.0-beta.10
  - @qraft/plugin@1.0.0-beta.10
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.10

## 1.0.0-beta.9

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
- Updated dependencies [d151af4]
  - @openapi-qraft/plugin@2.15.0-beta.10
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.10
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.10
  - @qraft/asyncapi-plugin@1.0.0-beta.9
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.9
  - @qraft/cli-utils@1.0.0-beta.9
  - @qraft/plugin@1.0.0-beta.9

## 1.0.0-beta.8

### Patch Changes

- Updated dependencies [d1af027]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.9
  - @openapi-qraft/plugin@2.15.0-beta.9
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.9
  - @qraft/cli-utils@1.0.0-beta.8
  - @qraft/asyncapi-plugin@1.0.0-beta.8
  - @qraft/plugin@1.0.0-beta.8
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.8

## 1.0.0-beta.7

### Patch Changes

- Updated dependencies [67008b3]
- Updated dependencies [c993e89]
  - @openapi-qraft/plugin@2.15.0-beta.8
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.8
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.8
  - @qraft/cli-utils@1.0.0-beta.7
  - @qraft/asyncapi-plugin@1.0.0-beta.7
  - @qraft/plugin@1.0.0-beta.7
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.7

## 1.0.0-beta.6

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.

### Patch Changes

- Updated dependencies [f43bc5c]
- Updated dependencies [6a2f1ed]
- Updated dependencies [a2327db]
- Updated dependencies [4f646ec]
- Updated dependencies [55a23fd]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.7
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.6
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.7
  - @qraft/asyncapi-plugin@1.0.0-beta.6
  - @openapi-qraft/plugin@2.15.0-beta.7
  - @qraft/cli-utils@1.0.0-beta.6
  - @qraft/plugin@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- 5041c44: Align release pipeline with the new publishable package set.
- Updated dependencies [5041c44]
  - @qraft/asyncapi-plugin@1.0.0-beta.5
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.5
  - @qraft/cli-utils@1.0.0-beta.5
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.6
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.6
  - @openapi-qraft/plugin@2.15.0-beta.6
  - @qraft/plugin@1.0.0-beta.5

## 1.0.0-beta.4

### Patch Changes

- Updated dependencies [37eaa3c]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.5
  - @openapi-qraft/plugin@2.15.0-beta.5
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.5
  - @qraft/cli-utils@1.0.0-beta.4
  - @qraft/asyncapi-plugin@1.0.0-beta.4
  - @qraft/plugin@1.0.0-beta.4
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.4

## 1.0.0-beta.3

### Patch Changes

- Updated dependencies [04fb1bd]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.4
  - @openapi-qraft/plugin@2.15.0-beta.4
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.4
  - @qraft/cli-utils@1.0.0-beta.3
  - @qraft/asyncapi-plugin@1.0.0-beta.3
  - @qraft/plugin@1.0.0-beta.3
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.3

## 1.0.0-beta.2

### Patch Changes

- Updated dependencies [5b080ee]
- Updated dependencies [9eb4506]
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.2
  - @openapi-qraft/plugin@2.15.0-beta.3
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.3
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.3
  - @qraft/cli-utils@1.0.0-beta.2
  - @qraft/asyncapi-plugin@1.0.0-beta.2
  - @qraft/plugin@1.0.0-beta.2

## 1.0.0-beta.1

### Patch Changes

- @openapi-qraft/plugin@2.15.0-beta.2
- @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.2
- @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.2
- @qraft/cli-utils@1.0.0-beta.1
- @qraft/asyncapi-plugin@1.0.0-beta.1
- @qraft/plugin@1.0.0-beta.1
- @qraft/asyncapi-typescript-plugin@1.0.0-beta.1

## 1.0.0-beta.0

### Minor Changes

- a282960: Introduce unified CLI tool `@qraft/cli` that extends code generation capabilities beyond OpenAPI to support AsyncAPI
  specifications. The new CLI provides three main commands:
  - `qraft openapi` - Generate type-safe code from OpenAPI documents (React Query hooks and TypeScript types)
  - `qraft asyncapi` - Generate TypeScript types from AsyncAPI documents
  - `qraft redocly` - Generate code from Redocly configuration files supporting both OpenAPI and AsyncAPI APIs

  The CLI uses a plugin-based architecture where plugins are installed as peer dependencies, allowing users to install
  only the plugins they need. It maintains full backward compatibility with existing OpenAPI workflows while adding
  seamless support for event-driven API specifications.

### Patch Changes

- Updated dependencies [7074f50]
- Updated dependencies [a282960]
  - @openapi-qraft/tanstack-query-react-plugin@2.15.0-beta.1
  - @qraft/asyncapi-typescript-plugin@1.0.0-beta.0
  - @openapi-qraft/openapi-typescript-plugin@2.15.0-beta.1
  - @qraft/asyncapi-plugin@1.0.0-beta.0
  - @openapi-qraft/plugin@2.15.0-beta.1
  - @qraft/cli-utils@1.0.0-beta.0
  - @qraft/plugin@1.0.0-beta.0
