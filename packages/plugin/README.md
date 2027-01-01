# @qraft/plugin

Shared plugin runtime and CLI primitives used by OpenAPI and AsyncAPI Qraft plugins and `@qraft/cli`.

## Overview

`@qraft/plugin` provides the common command execution, input handling, error reporting, terminal output, and Redocly configuration utilities shared across Qraft code generation plugins.

## Installation

Install `@qraft/plugin` directly when authoring a custom Qraft CLI plugin:

```bash
npm install @qraft/plugin
```

## Public Exports

The package entry point (`@qraft/plugin`) exports:

- **Command runtime**: `QraftCommand`, `runQraftCli`, `normalizeOutputDirPath`, `splitOptionFlags`, and types `QraftCommandPlugin`, `QraftCommandOptions`, `QraftCommandActionCallback`, `QraftCommandActionOptions`, `RunQraftCliContext`, `RunQraftCliOptions`.
- **Schema input**: `handleSchemaInput` for validating single file/URL arguments and reading from `stdin`.
- **Error handling**: `QraftCliError`, `configureQraftCommand`, `isDebugEnabled`, `isExpectedCliError`.
- **Reporting and presentation**: `createNoopTaskReporter`, `createTerminalPresenter`, and types `CliPresenter`, `GenerationResult`, `PluginReporter`, `TaskReporter`.

Additional internal/shared helpers are exposed via `@qraft/plugin/lib/*` subpath exports (for example, `loadRedoclyConfig`, `parseBooleanOption`, `formatFileHeader`, and `generatedFilename`).

## Related Packages

- [`@qraft/cli`](https://github.com/OpenAPI-Qraft/openapi-qraft/tree/main/packages/cli) — Unified CLI for OpenAPI and AsyncAPI generation.
- [`@qraft/asyncapi-plugin`](https://github.com/OpenAPI-Qraft/openapi-qraft/tree/main/packages/asyncapi-plugin) — AsyncAPI 3.x document loading and `$ref` bundling built on `@qraft/plugin`.
- [`@qraft/asyncapi-typescript-plugin`](https://github.com/OpenAPI-Qraft/openapi-qraft/tree/main/packages/asyncapi-typescript-plugin) — TypeScript schema generator plugin for AsyncAPI 3.x.
