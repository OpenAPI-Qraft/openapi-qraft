# @qraft/asyncapi-plugin

Shared AsyncAPI 3.x plugin base for `@qraft/cli`. It handles reading, validating, and bundling AsyncAPI 3.x documents from local files, `file://` URLs, HTTP(S) URLs, and standard input before passing the bundled schema to AsyncAPI generator plugins.

## Features

- **AsyncAPI 3.x support**: Validates the `asyncapi` version field and rejects non-3.x documents (including AsyncAPI 2.x).
- **Flexible input sources**: Loads documents from local file paths, `file://` URLs, HTTP(S) URLs, or readable streams such as `stdin`.
- **YAML and JSON parsing**: Parses JSON and YAML documents, including flow-style YAML fallback.
- **Redocly authentication headers**: Fetches HTTP(S) documents and external `$ref` targets through Redocly's `readFileFromUrl`, applying root and per-API `resolve.http.headers` rules from `redocly.yaml` to matching URLs and resolving relative `$ref`s against the final URL after redirects. Redirect handling matches standard Fetch and Redocly OpenAPI behavior: `Authorization` is stripped by `fetch` on cross-origin redirects, whereas custom headers (such as `X-API-KEY`) matched on the initial URL are forwarded across redirects; prefer `Authorization` or avoid cross-origin redirects when restricting credentials to specific hosts.
- **Built-in AsyncAPI 3-aware `$ref` bundling**: Resolves external `$ref` targets (local files, `file://`, `http(s)://`, YAML/JSON) into local `components/*` sections while preserving root internal `#/...` pointers, handling circular and chained references, assigning collision-free component keys, and preventing remote documents from referencing local `file://` files.

## Installation

`@qraft/asyncapi-plugin` is normally used as a dependency of AsyncAPI plugins such as `@qraft/asyncapi-typescript-plugin`. Install it directly only when building a custom AsyncAPI plugin for `@qraft/cli`:

```bash
npm install @qraft/asyncapi-plugin
```

## Programmatic API

```ts
import {
  QraftCommand,
  readSchema,
  type AsyncAPIQraftCommandActionOptions,
  type AsyncAPISchemaObject,
  type QraftCommandPlugin,
  type ReadSchemaOptions,
} from '@qraft/asyncapi-plugin';

const schema: AsyncAPISchemaObject = await readSchema('./asyncapi.yaml', {
  httpHeaders: [
    {
      matches: 'https://api.example.com/**',
      name: 'Authorization',
      envVariable: 'AUTH_TOKEN',
    },
  ],
});
```

### Exports

- `QraftCommand` — Base Commander command class for AsyncAPI plugins, integrating `[input]`, `--redocly`, schema loading, and `resolve.http.headers`.
- `readSchema(source, options?)` — Reads, validates the AsyncAPI 3.x version of, and bundles external `$ref`s in a document from a file path, `URL`, or `Readable` stream.
- `AsyncAPISchemaObject` — Type representing a parsed AsyncAPI schema object record.
- `ReadSchemaOptions` — Options accepted by `readSchema` (including optional `httpHeaders` rules).
- `AsyncAPIQraftCommandActionOptions` — Action callback options passed to AsyncAPI plugin handlers, including the bundled `schema`.
- `QraftCommandPlugin` — Plugin interface typed for the AsyncAPI `QraftCommand`.

## Documentation

For CLI usage and configuration examples, see the [AsyncAPI mode documentation](https://openapi-qraft.github.io/openapi-qraft/docs/codegen/asyncapi).
