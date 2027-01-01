# @openapi-qraft/plugin

## 2.15.0-beta.15

### Patch Changes

- 7e13dd7: Unify root and per-API `apis.<name>.resolve.http.headers` merging via `getMergedRedoclyConfig` in `@qraft/plugin` and apply it in `@openapi-qraft/plugin` so per-API HTTP authentication headers work consistently alongside root-level rules.
- Updated dependencies [717fcd3]
- Updated dependencies [dc6a6bd]
- Updated dependencies [927942f]
- Updated dependencies [7e13dd7]
  - @qraft/plugin@1.0.0-beta.14

## 2.15.0-beta.14

### Patch Changes

- @qraft/plugin@1.0.0-beta.13

## 2.15.0-beta.13

### Minor Changes

- 476bb07: Unify CLI error handling and terminal output presenter across Qraft commands and Redocly mode:
  - Replace `ora` dependency with a unified terminal output presenter for progress, warnings, and errors.
  - Classify user vs internal errors with `QraftCliError` and normalize exit codes.
  - Add `--debug` and `QRAFT_DEBUG=1` stack-trace support.

### Patch Changes

- 7e0b1dc: Update runtime dependencies (`@redocly/openapi-core`, `js-yaml`, `@typescript-eslint/utils`) to patched versions addressing Dependabot security advisories.
- Updated dependencies [794e392]
- Updated dependencies [aee7333]
- Updated dependencies [476bb07]
- Updated dependencies [60a1bf9]
- Updated dependencies [7e0b1dc]
  - @qraft/plugin@1.0.0-beta.12

## 2.15.0-beta.12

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
- Updated dependencies [16246f3]
- Updated dependencies [d4ea325]
  - @qraft/plugin@1.0.0-beta.11

## 2.15.0-beta.11

### Patch Changes

- @qraft/plugin@1.0.0-beta.10

## 2.15.0-beta.10

### Minor Changes

- d151af4: Fix operation naming collisions during code generation:
  - Apply operation name modifiers only to operations matching their method and path filters.
  - Reject empty or duplicate normalized operation names within a service before generating or writing files.
  - Generate safe operation variable names when names conflict with reserved words, imports, or service declarations, while preserving operation names on the service object.

### Patch Changes

- 3901553: Add MIT license metadata to package manifests.
- Updated dependencies [3901553]
  - @qraft/plugin@1.0.0-beta.9

## 2.15.0-beta.9

### Patch Changes

- @qraft/plugin@1.0.0-beta.8

## 2.15.0-beta.8

### Minor Changes

- 67008b3: Replaced `micromatch` with `picomatch`.

### Patch Changes

- @qraft/plugin@1.0.0-beta.7

## 2.15.0-beta.7

### Minor Changes

- 6a2f1ed: Updated repository dependencies to current compatible versions across the workspace.
- 55a23fd: Updated the openapi-typescript package to the current compatible version.

### Patch Changes

- Updated dependencies [6a2f1ed]
  - @qraft/plugin@1.0.0-beta.6

## 2.15.0-beta.6

### Patch Changes

- @qraft/plugin@1.0.0-beta.5

## 2.15.0-beta.5

### Patch Changes

- @qraft/plugin@1.0.0-beta.4

## 2.15.0-beta.4

### Patch Changes

- @qraft/plugin@1.0.0-beta.3

## 2.15.0-beta.3

### Patch Changes

- @qraft/plugin@1.0.0-beta.2

## 2.15.0-beta.2

### Patch Changes

- @qraft/plugin@1.0.0-beta.1

## 2.15.0-beta.1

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

- Updated dependencies [a282960]
  - @qraft/plugin@1.0.0-beta.0

## 2.15.0-beta.0

## 2.14.0

## 2.13.0

### Minor Changes

- 58cf835: Update `@redocly/openapi-core`, `openapi-typescript` and `ora`.

## 2.12.0

### Minor Changes

- cdc4bf3: Resolve unmet peerDependencies.

## 2.11.0

## 2.10.2

## 2.10.1

### Patch Changes

- 8f90621: Add support for responses with `$ref` specification.

## 2.10.0

## 2.9.0

## 2.8.0

## 2.7.2

## 2.7.1

## 2.7.0

## 2.6.4

## 2.6.3

## 2.6.2

## 2.6.2-beta.0

## 2.6.1

## 2.6.0

### Minor Changes

- c71e7f9: ### Multiple API Client Generation
  - Added support for generating multiple custom API client functions for a single OpenAPI specification with the new `--create-api-client-fn` option
  - Improved modularity by allowing the creation of API clients with specific sets of services and callbacks
  - Enhanced type inference by removing generic type parameters from `qraftAPIClient` function, making it more user-friendly

  #### Breaking Changes
  - Removed generic type parameters from `qraftAPIClient` function - types are now automatically inferred from arguments
  - Updated return type of `createAPIClient` which may require changes to code that references this type in contexts or variables
    - Added a migration guide and codemod script to help users update their code to the new API

## 2.5.0

## 2.5.0-beta.3

## 2.5.0-beta.2

### Patch Changes

- ece9c58: Generate types for empty responses

  Now, for both successful and error responses, we generate types for all possible response outcomes.
  For instance, if a 204 (No Content) response is possible, we now explicitly generate a type for it
  (represented as `undefined` in the generated code) instead of omitting it.

## 2.5.0-beta.1

## 2.5.0-beta.0

## 2.4.1

## 2.4.0

### Minor Changes

- cc314c3: Added support for Redocly configuration, allowing to generate multiple API clients in a single command.

## 2.3.2

## 2.3.1

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

  Special thanks to [GauBen](https://github.com/GauBen) for implementing provenance publishing support in Yarn — this work
  inspired this change.

## 2.3.1-provenance-test.0

### Patch Changes

- 37fbcd3: Enabled provenance support in GitHub Actions for npm publishing.

## 2.3.0

## 2.2.3

## 2.2.2

## 2.2.1

## 2.2.0

### Minor Changes

- 9cef242: Added support for `$ref` in `requestBody`.

## 2.1.2

## 2.1.1

## 2.1.0

## 2.1.0-beta.0

## 2.0.2

## 2.0.1

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.

## 2.0.1-beta.0

### Patch Changes

- def57df: Ensure external libraries are declared in `peerDependencies` to prevent conflicts and duplication.

## 2.0.0

### Major Changes

- 8c77eb2: Generate comprehensive operation names with consideration of the `--service-name-base` option. Operation names now
  include all path parts and parameters, and the structure can be customized based on the `--service-name-base` value.

  **Breaking Changes:**
  - Operation names now include all path parts and parameters by default.
  - `/api/v{api-version}` is no longer automatically removed from the path when generating operation names.
  - The `--service-name-base` option now influences the generated operation names with a new structure.

  **Examples:**
  - With `--service-name-base=endpoint[0]`:
    `POST /v1/users/{id}` → `api.v1.postUsersId`
  - With `--service-name-base=endpoint[1]`:
    `GET /v1/users/{id}` → `api.users.getId`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/suspend` → `api.users.postSuspend`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/{id}/{key}` → `api.postIdKey`
  - With `--service-name-base=tags`:
    `POST /v1/users/{id}/{key}` → `api.<tag>.postV1UsersIdKey`

  This change provides more flexibility in operation name generation and allows for better customization based on project
  requirements.

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

### Patch Changes

- 16b380f: Added validation for unused `--operation-name-modifier` options in the plugin. An explicit error is now thrown if a modifier is specified but does not match any paths or operations during code generation, ensuring all provided modifiers are purposeful and correctly configured.
- c111be6: Added support for operation parameters referencing `$ref` from OpenAPI `components/parameters`.
- 62ff8e0: Refactor `Service` and `ServiceOperation` types.

## 2.0.0-next.19

### Patch Changes

- 62ff8e0: Refactor `Service` and `ServiceOperation` types.

## 2.0.0-next.18

## 2.0.0-next.17

### Patch Changes

- 16b380f: Added validation for unused `--operation-name-modifier` options in the plugin. An explicit error is now thrown if a modifier is specified but does not match any paths or operations during code generation, ensuring all provided modifiers are purposeful and correctly configured.

## 2.0.0-next.16

## 2.0.0-next.15

## 2.0.0-next.14

## 2.0.0-next.13

### Patch Changes

- c111be6: Added support for operation parameters referencing `$ref` from OpenAPI `components/parameters`.

## 2.0.0-next.12

## 2.0.0-next.11

## 2.0.0-next.10

### Major Changes

- 8c77eb2: Generate comprehensive operation names with consideration of the `--service-name-base` option. Operation names now
  include all path parts and parameters, and the structure can be customized based on the `--service-name-base` value.

  **Breaking Changes:**
  - Operation names now include all path parts and parameters by default.
  - `/api/v{api-version}` is no longer automatically removed from the path when generating operation names.
  - The `--service-name-base` option now influences the generated operation names with a new structure.

  **Examples:**
  - With `--service-name-base=endpoint[0]`:
    `POST /v1/users/{id}` → `api.v1.postUsersId`
  - With `--service-name-base=endpoint[1]`:
    `GET /v1/users/{id}` → `api.users.getId`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/suspend` → `api.users.postSuspend`
  - With `--service-name-base=endpoint[1]`:
    `POST /v1/users/{id}/{key}` → `api.postIdKey`
  - With `--service-name-base=tags`:
    `POST /v1/users/{id}/{key}` → `api.<tag>.postV1UsersIdKey`

  This change provides more flexibility in operation name generation and allows for better customization based on project
  requirements.

## 2.0.0-next.9

## 2.0.0-next.8

## 2.0.0-next.7

## 2.0.0-next.6

## 2.0.0-next.5

## 2.0.0-next.4

## 2.0.0-next.3

## 2.0.0-next.2

## 2.0.0-next.1

### Minor Changes

- 2a53608: Updated TypeScript to version 5.5.4
- 76634bf: ### Changeset: `createPredefinedParametersRequestFn`

  Introduced `createPredefinedParametersRequestFn`, generated by the `@openapi-qraft/cli` using
  the `--operation-predefined-parameters` option.
  This function allows for the automatic application of predefined
  parameters to selected API operations by wrapping the base `requestFn`. It simplifies managing parameters, reducing
  boilerplate code, and supports both static and dynamic values, enhancing flexibility in API request handling.

## 2.0.0-next.0

## 1.14.0

### Minor Changes

- 77f0812: Added support for the `--operation-name-modifier` option to allow changing operation names.
- 346a408: Added multiple patterns support to `--filter-services <patterns...>` option.
- 787f568: Updated `openapi-typescript` to `^7.3.0`.

### Patch Changes

- 7430754: Added compatibility with Node.js v18.18.0

## 1.14.0-beta.5

## 1.14.0-beta.4

### Minor Changes

- 346a408: Added multiple patterns support to `--filter-services <patterns...>` option.

## 1.14.0-beta.3

### Patch Changes

- c5c4426: Corrected the generation of operation names modified by `--operation-name-modifier` to ensure they follow the CamelCase style.

## 1.14.0-beta.2

### Patch Changes

- 7430754: Added compatibility with Node.js v18.18.0

## 1.14.0-beta.0

### Minor Changes

- 77f0812: Added support for the `--operation-name-modifier` option to allow changing operation names.
- 787f568: Updated `openapi-typescript` to `^7.3.0`.

## 1.13.1

### Patch Changes

- 63ba3ff: Simplified the method for retrieving the package version by implementing a more straightforward approach. This change
  improves maintainability and ensures better compatibility across different Node.js versions (18, 20, and 22).

## 1.13.0

### Patch Changes

- 6eec6d9: Update import attributes syntax to use `with` instead of `assert`.

## 1.13.0-beta.2

### Patch Changes

- 6eec6d9: Update import attributes syntax to use `with` instead of `assert`.

## 1.13.0-beta.1

## 1.13.0-beta.0

## 1.12.1

## 1.12.1-beta.0

## 1.12.0

### Minor Changes

- d4bc3af: Added new CLI option `--operation-predefined-parameters` to allow setting default parameters across multiple endpoints.

## 1.12.0-beta.2

## 1.12.0-beta.1

## 1.12.0-beta.0

### Minor Changes

- d4bc3af: Added new CLI option `--operation-predefined-parameters` to allow setting default parameters across multiple endpoints.

### Patch Changes

- 3d2dd60: Added initial implementation of `--operation-predefined-parameter` option

## 1.11.0-beta.5

## 1.11.0-beta.4

## 1.11.0-beta.3

## 1.11.0-beta.2

## 1.11.0-beta.1

### Patch Changes

- 3d2dd60: Added initial implementation of `--operation-predefined-parameter` option

## 1.11.0-beta.0

## 1.10.1

## 1.10.1-beta.2

## 1.10.1-beta.1

## 1.10.1-beta.0

## 1.10.0

### Minor Changes

- b04f28d: Added `security` output for service operations.

## 1.9.0

### Minor Changes

- 3a75364: **Plugin Support in CLI**: Introduced the `--plugin <name>` option in the OpenAPI Qraft CLI to allow users to specify
  plugins such as `tanstack-query-react` for React service generation and `openapi-typescript` for TypeScript type
  generation. This enhancement provides greater flexibility and customization options in the API generation process. The
  CLI now supports using multiple plugins simultaneously, enhancing the tool's versatility for developers.

### Patch Changes

- 943a9d3: Fixed issue where async functions in the plugin were not awaited

## 1.8.0

### Minor Changes

- 788fa00: Removed `tslint:disable` and `eslint-disable` from `fileHeader` due to conflicts with the latest eslint version.
