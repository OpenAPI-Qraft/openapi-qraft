# @qraft/asyncapi-typescript-plugin

Plugin for [`@qraft/cli`](https://github.com/OpenAPI-Qraft/openapi-qraft/tree/main/packages/cli) that generates TypeScript schema types from AsyncAPI 3.x documents.

## Installation

Install the plugin alongside `@qraft/cli`:

```bash
npm install -D @qraft/cli @qraft/asyncapi-typescript-plugin
```

## CLI Usage

```bash
npx qraft asyncapi --plugin asyncapi-typescript ./asyncapi.yaml --output-dir src/events
```

You can also configure generation in `redocly.yaml` under `x-asyncapi-qraft` and run `npx qraft asyncapi --redocly` (or `npx qraft redocly` for both OpenAPI and AsyncAPI entries).

### Options

- **`--asyncapi-types-file-name <path>`**: AsyncAPI schema types file name, e.g. `schema.d.ts` (default: `schema.ts`). Must end with `.ts` or `.d.ts`, must not include path separators (`/` or `\`), and must not start with `.`.
- **`--enum`**: Export true TypeScript enums instead of union types.
- **`--enum-values`**: Export enum values as arrays.
- **`--dedupe-enums`**: Deduplicate enum types when `--enum` is set.
- **`-t, --export-type`**: Export top-level `type` aliases instead of `interface` declarations.
- **`--immutable`**: Generate `readonly` properties and `readonly` arrays.
- **`--additional-properties`**: Treat schema objects as if `additionalProperties: true` is set.
- **`--empty-objects-unknown`**: Generate `Record<string, unknown>` instead of `Record<string, never>` for empty objects.
- **`--default-non-nullable [bool]`**: Ignore default values when determining non-nullable types if set to `false` (default: `true`). Disable with `--default-non-nullable false`, `--default-non-nullable=false`, or `default-non-nullable: false` in `redocly.yaml`.
- **`--properties-required-by-default`**: Treat schema objects as if all properties are required by default.
- **`--alphabetize`**: Sort object keys alphabetically.
- **`--exclude-deprecated`**: Exclude deprecated entries and fields from generated types.
- **`--ref-metadata [bool]`**: Emit optional `readonly $refs` metadata on `operations` and `channels` to preserve original channel, message, and server keys from `$ref` pointers (default: `true`). Disable with `--ref-metadata false`, `--ref-metadata=false`, or `ref-metadata: false` in `redocly.yaml`.

## Programmatic API

The package root exports the CLI `plugin` object as its default export. For direct AST and code generation, import from `@qraft/asyncapi-typescript-plugin/asyncapi`:

```ts
import { readSchema } from '@qraft/asyncapi-plugin';
import asyncapiTS, {
  astToString,
} from '@qraft/asyncapi-typescript-plugin/asyncapi';

const schema = await readSchema('./asyncapi.yaml');
const ast = asyncapiTS(schema, {
  defaultNonNullable: true,
  refMetadata: true,
});
const code = astToString(ast);
```

- `asyncapiTS(schema, options?)` — Transforms a bundled AsyncAPI 3.x schema object into TypeScript AST nodes.
- `astToString(ast, options?)` — Prints TypeScript AST nodes to formatted source code.
- `resolveRef(schema, $ref)` — Resolves a local RFC 6901 JSON Pointer against `schema`, following chained local `$ref` pointers.

## AsyncAPI 3.x Features

- **External `$ref` bundling**: Handled automatically via `@qraft/asyncapi-plugin` for local files, `file://`, and HTTP(S) YAML/JSON documents, including `resolve.http.headers` support from `redocly.yaml`.
- **Multi-Format Schema Objects**: Unwraps `{ schemaFormat, schema }` objects for AsyncAPI 3.0, JSON Schema (Draft-07, 2019-09, and 2020-12), and OpenAPI 3.0/3.1 media types. Unsupported formats (such as Avro or XML) fall back to `unknown` unless handled by a custom `transform` hook.
- **RFC 7396 trait merging**: Applies `message.traits` and `operation.traits` using JSON Merge Patch semantics, including header merging, `null` deletion, and inherited TSDoc/`deprecated` metadata.
- **`defaultContentType` propagation**: Applies the document-level `defaultContentType` to messages that do not declare an explicit `contentType`.
- **All 13 `components` sections**: Generates types for `schemas`, `messages`, `parameters`, `securitySchemes`, `servers`, `channels`, `operations`, `replies`, `serverVariables`, `messageTraits`, `operationTraits`, `replyAddresses`, and `correlationIds`.

## Documentation

For full examples and configuration details, see the [AsyncAPI mode documentation](https://openapi-qraft.github.io/openapi-qraft/docs/codegen/asyncapi).
