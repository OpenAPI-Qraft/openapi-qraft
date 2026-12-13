# Design Specification: Codemod for Migrating to `queryOptions`, `queryFilter`, and `DataTag`

> **Status:** Implemented  
> **Base branch:** `feat/query-options-datatag`  
> **Motivation:** Proxy hook calls such as `api.pet.getPetById.useQuery(...)` are not recognized by React Compiler as static hook calls unless the client is wrapped in React Context. Migrating to native `@tanstack/react-query` hooks and methods paired with pure `queryOptions` / `infiniteQueryOptions` / `mutationOptions` / `queryFilter` / `infiniteQueryFilter` / `mutationFilter` factories and `DataTag` keys makes user code compatible with React Compiler, React Server Components, and tree-shaking.

---

## 1. Goals and Core Constraints

### Goals

1. Automate migrating user projects from legacy Proxy hooks and `QueryClient` wrapper methods to the native `@tanstack/react-query` API + option/filter factories and `DataTag` keys introduced in `feat/query-options-datatag`.
2. Provide **full coverage in a single pass** (`hooks`, `fetch`, `filters`, `cache`) with support for running individual transform groups selectively via `--transforms`.
3. Preserve strict TypeScript typing at every stage (including temporary migration shims with `@deprecated` TSDoc and incremental type narrowing for follow-up cleanup).
4. Make ambiguous or context-dependent sites easy to locate via regex for both developers and AI agents (optional marker comments).

### Hard Constraints

- **No TypeScript Compiler API (`ts.createProgram`)** — syntactic parsing and AST transformation only, powered by `jscodeshift` + strict declarative JSON configuration (`--config`) and minimal execution flags (`--transforms`, `--cwd`, `--dry`).
- **No separate published `npx` package and no new runtime dependencies on `@openapi-qraft/react`** — the codemod lives in an internal private workspace package and is bundled with Rollup into `packages/react-client/dist/codemods/`.
- **No new `exports` entries in `@openapi-qraft/react`** — following the existing v2 / v2.6.0 codemods, users run the bundle directly from `node_modules/@openapi-qraft/react/dist/codemods/...` via `npx jscodeshift@latest`.

---

## 2. Monorepo Packaging, Bundling, and Legacy Codemods

### 2.1. Package Layout

```text
packages/
├── react-client-codemod/                     # "private": true, not published to npm
│   ├── package.json                          # No runtime "dependencies"
│   │                                         # devDependencies: jscodeshift, @types/jscodeshift, vitest, typescript, eslint, ...
│   ├── turbo.json                            # Package-local Turbo codegen task (inputs/outputs + test dependsOn codegen)
│   ├── docs/specs/                           # Design specification
│   ├── schemas/                              # Published JSON Schema for qraft-codemod.json
│   │   └── migrate-to-options-and-filters.schema.json
│   ├── scripts/
│   │   └── generate-shim-ast.mjs             # Parses qraftMigrationShims.ts via jscodeshift into pre-generated AST builders
│   └── src/
│       ├── index.ts                          # Package entry point
│       ├── banners.ts                        # Bundle license banners (TRPC_UPGRADE_MIT_BANNER, exported via ./banners)
│       ├── ast/                              # Adapted layer from @trpc/upgrade (MIT)
│       │   ├── codemod.ts                    # ensureNamedImport, printSource, findHookScope, isShadowed, addTodo, ...
│       │   ├── clientDetector.ts             # AST client detection via config, aliases, and factories
│       │   └── expressions.ts                # Expression unwrapping and AST helpers
│       ├── config/
│       │   ├── loadConfig.ts                 # Minimal CLI flag parsing & strict JSON config validation
│       │   └── types.ts
│       ├── shims/
│       │   ├── qraftMigrationShims.ts            # Real TS source of truth for generated qraft-migration-shims.ts
│       │   ├── qraftMigrationShims.generated.ts  # Gitignored pre-generated jscodeshift AST builders & dep graph (via Turbo codegen)
│       │   ├── shimTemplate.ts                   # Subset dependency resolution, AST rendering, and incremental AST merge
│       │   └── writeShimFile.ts                  # Lazy cross-process safe create/merge (lockfile + atomic rename, skipped on --dry)
│       ├── transforms/
│       │   ├── migrate-to-options-and-filters/
│       │   │   ├── index.ts                  # jscodeshift entry point (+ export const parser = 'tsx')
│       │   │   ├── callTarget.ts
│       │   │   ├── contextClient.ts
│       │   │   ├── hooks.ts
│       │   │   ├── fetchMethods.ts
│       │   │   ├── filters.ts
│       │   │   ├── cacheMethods.ts
│       │   │   ├── methodRegistry.ts
│       │   │   ├── optionsObject.ts
│       │   │   ├── queryClientResolver.ts
│       │   │   └── transformContext.ts
│       │   ├── migrate-to-v2-codemod.ts      # Migrated v1 -> v2 codemod
│       │   └── migrate-to-v2.6.0-codemod.ts  # Migrated v2.6.0 codemod
│       └── __tests__/                        # Unit & integration .test.ts suites, testUtils.ts, legacy v2/v2.6.0 fixtures
├── react-client-codemod-tests/               # "private": true, typed snapshot, RTL/MSW equivalence, and tsc checks (bundler & nodenext)
│   └── src/
│       ├── bundler/                          # Generated Bundler client, fixtures, snapshots, static shims.types-test.ts
│       ├── nodenext/                         # Generated NodeNext client, fixtures, snapshots
│       ├── migrate-to-options-and-filters.snapshots.test.ts
│       └── migrate-to-options-and-filters.equivalence.test.tsx
└── react-client/
    ├── package.json                          # devDependencies: { "@openapi-qraft/react-client-codemod": "workspace:*" }
    │                                         # No changes to "dependencies" or "exports"
    └── rollup.config.mjs                     # Bundles all 3 codemods into dist/codemods/*.cjs + copies config JSON Schema
```

### 2.2. Build and Publishing

Following the bundling pattern in [`packages/asyncapi-plugin/rollup.config.mjs`](../../../../packages/asyncapi-plugin/rollup.config.mjs), without `rollup-plugin-rename-node-modules` or a `_vendor` directory:

- [`packages/react-client/rollup.config.mjs`](../../../../packages/react-client/rollup.config.mjs) adds a configuration to build three self-contained CommonJS single-file bundles (`format: 'commonjs'`, `external: [/^node:/]`) and copy the JSON Schema:
  - `dist/codemods/migrate-to-options-and-filters.cjs` (`exports: 'named'`, prepended with `TRPC_UPGRADE_MIT_BANNER` imported from `@openapi-qraft/react-client-codemod/banners`)
  - `dist/codemods/migrate-to-options-and-filters.schema.json` (copied from `packages/react-client-codemod/schemas/migrate-to-options-and-filters.schema.json` for editor autocomplete & validation)
  - `dist/codemods/migrate-to-v2-codemod.cjs` (`exports: 'auto'`)
  - `dist/codemods/migrate-to-v2.6.0-codemod.cjs` (`exports: 'auto'`)
- `jscodeshift` itself is not bundled — the runner passes it as the first/second arguments to `transformer(file, api, options)`.
- `packages/react-client/tsconfig.build.json` uses `"include": ["src/**/*"]` and excludes `src/tests/**/*`, so nothing from `packages/react-client-codemod` leaks into published `.d.ts` files.
- `dist` is already listed in `"files"` in `packages/react-client/package.json`, so all `.cjs` bundles and the `.schema.json` file are automatically included in the `@openapi-qraft/react` npm package.
- **No** new entries are added to `"exports"` in `packages/react-client/package.json` (matching the legacy v2 / v2.6.0 codemods).
- In the documentation (`website/docs/migrating-to-openapi-qraft-v2.mdx`, `website/docs/migrating-to-v2.6.0.mdx`, and `website/docs/options-and-filters/codemod.mdx`), run commands use the local bundle path inside `node_modules`:

```bash
# New codemod (options, filters, DataTag)
npx jscodeshift@latest --extensions=tsx,ts --parser=tsx \
  -t ./node_modules/@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.cjs \
  --config=./qraft-codemod.json \
  ./src/

# Migrated legacy codemods (unified invocation format)
npx jscodeshift@latest --extensions=tsx,ts --parser=tsx \
  -t ./node_modules/@openapi-qraft/react/dist/codemods/migrate-to-v2-codemod.cjs \
  ./src/

npx jscodeshift@latest --extensions=tsx,ts --parser=tsx \
  -t ./node_modules/@openapi-qraft/react/dist/codemods/migrate-to-v2.6.0-codemod.cjs \
  ./src/
```

---

## 3. Configuration, CLI Options, and AST Client Detection

### 3.1. Configuration Sources and CLI Flags

All migration settings live in a required JSON configuration file passed via `--config` (no implicit `["api", "qraft"]` fallback, no zero-config mode, and no `redocly.yaml` parsing). Only four execution flags are accepted on the CLI:

- `--config` (**required**): path to the JSON config file (e.g. `./qraft-codemod.json`), resolved relative to `--cwd` / `process.cwd()`.
- `--transforms` (optional): comma-separated transform groups (`hooks`, `fetch`, `filters`, `cache`); overrides `config.transforms` for incremental rollouts.
- `--cwd` (optional): overrides `process.cwd()` for resolving `--config` and the default `shim.filePath` (`./src/qraft-migration-shims.ts`).
- `--dry` (optional): built-in `jscodeshift` flag; previews transforms without writing source files or `qraft-migration-shims.ts`.

Relative paths inside the JSON config (`clients[].outputDir`, `clients[].modules[].filePath`, and explicit `shim.filePath`) resolve relative to the **directory containing the JSON config file**.

> **Important note on `clean: true`:** in [`packages/tanstack-query-react-plugin/src/generateCode.ts`](../../../../packages/tanstack-query-react-plugin/src/generateCode.ts), `clean: true` cleans **only the `services/` subdirectory**, leaving the root of `output-dir` intact. Placing the generated shim file at `<output-dir>/qraft-migration-shims.ts` via `shim.filePath` (or keeping the default `./src/qraft-migration-shims.ts`) is therefore safe across subsequent codegen runs.

### 3.2. Strict JSON Configuration Schema (`qraft-codemod.json`)

The JSON config is strictly validated (`additionalProperties: false`, `minItems: 1`, `minLength: 1`, `uniqueItems: true` on `transforms`) in parity with [`schemas/migrate-to-options-and-filters.schema.json`](../../schemas/migrate-to-options-and-filters.schema.json). `ResolvedCodemodConfig` records `configDir` (the directory containing the JSON config file), which is used to resolve config-relative paths as well as relative `clients[].queryClient.importFrom` specifiers in `moduleSpecifiersMatch`. Only 5 top-level keys plus `$schema` are allowed:

```jsonc
{
  // Optional JSON Schema path or URL for editor autocomplete & validation (ignored by loader)
  "$schema": "./node_modules/@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.schema.json",

  // Required, non-empty array of self-contained API client definitions.
  // Each entry must configure at least one detector: `modules`, `factory`, or `names`.
  "clients": [
    {
      // Pre-created client module selector(s) exporting an instance of this client
      "modules": [
        {
          // Module file path resolved relative to the JSON config directory
          "filePath": "./src/api/client.ts",
          // Path aliases / package specifiers matching imports of this module
          "importSpecifiers": ["@/api/client"],
          // Export selector: "default" | "*" (default) | "<namedExport>"
          "export": "default",
        },
      ],
      // Per-client QueryClient resolution (discriminated union on `source`):
      // - source?: "useQueryClient" (default) — passToHooks?, importFrom?, importName?, isDefault?, comment?
      // - source: "import"                    — importFrom (required), importName?, isDefault?, passToHooks?, comment?
      // - source: "context"                   — requires `context`, disallows `passToHooks`; optional non-React fallback importFrom?
      "queryClient": {
        "source": "import",
        "passToHooks": true,
        "importFrom": "@/lib/queryClient",
        "importName": "queryClient",
        "isDefault": false,
        "comment": "TODO(qraft-migration): verify QueryClient instance",
      },
    },
    {
      // Exported factory function name
      "factory": "createAPIClient",
      // React Context identifier for zero-argument Context calls
      "context": "APIClientContext",
      // Optional marker comment placed above generated `useContext(...)` (only valid when `context` is set)
      "contextComment": "TODO(qraft-migration): replace with custom API options hook",
      // Module specifier for matching alias imports of `factory` and importing `factory`/`context`
      "importFrom": "@/api",
      // Additional path aliases/package specifiers matching imports of `factory` (requires `factory`)
      "importSpecifiers": ["@/api/create-api-client"],
      // Optional directory path (resolved relative to configDir) to disambiguate relative factory imports
      "outputDir": "./src/api",
      // Optional imported or ambient variable names bound to this client
      "names": ["api"],
      "queryClient": {
        "source": "context",
      },
    },
  ],

  // Active transform groups (overridable via --transforms=hooks,fetch,filters,cache)
  "transforms": ["hooks", "fetch", "filters", "cache"],

  // Mode for filter methods called with no arguments / undefined (e.g. `api.op.invalidateQueries()`):
  // - "schema"           (default): `{ queryKey: [api.op.schema] }` (matches both regular & infinite 1-to-1)
  // - "schema-todo"      : `{ queryKey: [api.op.schema] }` + TODO comment
  // - "queryFilter-todo" : `api.op.queryFilter()` + TODO comment explaining infinite scope split
  // - "queryFilter"      : `api.op.queryFilter()` without comment
  "unscopedFilterMode": "schema",

  // Where to write generated temporary migration shims
  "shim": {
    // Resolved relative to configDir when set (default: `./src/qraft-migration-shims.ts` relative to --cwd)
    "filePath": "./src/api/qraft-migration-shims.ts",
    // Optional explicit module specifier (path alias) instead of a computed relative path
    "importFrom": "@/api/qraft-migration-shims",
    // Explicit extension appended to generated relative shim imports: ".js" | ".ts" | "" (default: "")
    "importExtension": ".js",
    // Optional custom header prepended to generated qraft-migration-shims.ts ("" omits the header)
    "fileHeader": "/* eslint-disable */",
  },

  // Whether to add TODO comments above intentionally unmigrated methods
  // (`getQueriesData`, `setQueriesData`, `getMutationCache`) when `cache` is enabled
  "markUnmigratedTodo": false,
}
```

### 3.3. Per-File AST Client Detector

Unlike the legacy [`migrate-to-v2-codemod.ts`](../../src/transforms/migrate-to-v2-codemod.ts), which required an exact 4-identifier chain `a.b.c.d()`, the new detector operates on the file's local AST and binds each detected client to its `ResolvedClientConfig` (carrying per-client `queryClient` and optional `context` + `contextComment` metadata):

1. **Module selectors** (`clients[].modules`):
   - Relative specifiers (`./client`, `../../api/client`, `./client.js`) are resolved via `node:path` (`path.resolve(dirname(fileInfo.path), specifier)` stripping `.js` / `.jsx` / `.mjs` / `.cjs` / `.ts` / `.tsx` / `.mts` / `.cts` extensions and `/index`) and compared against `filePath`.
   - Non-relative path aliases (`@/api/client`) are matched against `importSpecifiers`.
   - Both default imports (`ImportDefaultSpecifier` and `import { default as petClient }`) and named imports (`ImportSpecifier`, including aliases like `import { api as petApi }`) are supported according to `export` (`"default"`, `"*"`, or a specific named export); under `"*"`, excluded non-client exports (`queryClient`, configured `queryClient.importName`, known Context names, factory names) are skipped.
   - If the owning `clients[]` entry sets `context`, the binding is tagged with `context: { factoryName, contextName, importFrom, comment }` metadata; `contextClient.ts` lazily imports `factoryName` and `contextName` from `importFrom` only in scopes that require `*Options` or `apiOptions!.queryClient`.
2. **Context-configured names** (`clients[].names` on entries with `context`): matches named or default imports matching any configured name, plus unshadowed ambient references when `importFrom` is set.
3. **Factory calls, aliases, and destructuring**: tracks local variables initialized by configured `clients[].factory` entries as well as built-in `qraftAPIClient` and `qraftReactAPIClient` (including namespace-imported `ns.createAPIClient()`, `useMemo` / `React.useMemo`-wrapped calls, chained segments, and destructuring):
   - When multiple `clients[]` entries share the same `factory` name, `selectClientForFactoryImport` scores candidates by `importFrom` / `importSpecifiers` match (`score = 3`), `outputDir` match on resolved relative/absolute imports (`score = 2`), and wildcard candidates with no `importFrom`, `importSpecifiers`, or `outputDir` (`score = 1`). When none match (`bestScore === 0`), it returns `undefined` instead of falling back to `candidates[0]` (while single-candidate factories with `candidates.length === 1` still match barrel re-exports); matching via `clients[].importSpecifiers` preserves `clients[].importFrom` for generated Context imports.
   - `const client = createAPIClient(opts)` → regular client;
   - `const api = createAPIClient()` (0 arguments or 1-arg `undefined` / `void 0` when the client has `context`, or `qraftReactAPIClient(services, callbacks, Context)`) → Context-hooks client.
   - For configured `clients[].queryClient.importFrom` matching against existing file imports, `moduleSpecifiersMatch` resolves relative `importFrom` values against `configDir` (rather than `cwd`).
4. **Plain variable names** (`clients[].names` on non-Context entries): matches imported or ambient identifiers explicitly listed in `clients[].names`, excluding unrelated imports and top-level non-client declarations.
5. Recognizes inline factory calls in chains: `createAPIClient(apiOptions!).pet.getPetById.setQueryData(...)`.
6. Tracks local aliases and subtree destructuring within the same file:
   - `const { pet } = api; pet.getPetById.useQuery(...)`
   - `const getPet = api.pet.getPetById; getPet.useQuery(...)`
7. Supports all **3 Proxy depth levels** ([`qraftAPIClient.ts`](../../../../packages/react-client/src/qraftAPIClient.ts)):
   - `api.<service>.<operation>.<method>(...)`
   - `serviceClient.<operation>.<method>(...)`
   - `operationClient.<method>(...)`
8. Unwraps `TSNonNullExpression` (`!`), `ParenthesizedExpression` `(...)`, `OptionalMemberExpression` (`?.`), and `OptionalCallExpression` (`?.()`), and applies `isShadowed` (from `@trpc/upgrade`) so locally shadowed variables/parameters are not transformed.

---

## 4. Per-Client `QueryClient` Resolution Strategy

Native `@tanstack/react-query` hooks and methods (unlike legacy `api.op.*`) do not embed a reference to `QueryClient`. Resolution is configured independently per client via `clients[].queryClient` (defaulting to `{ source: "useQueryClient" }`), and injected `useQueryClient()` declarations and `QueryClient` imports are tracked per client so multiple clients with different strategies in the same file do not cross-contaminate.

### 4.1. Inside a React Component or Custom Hook (`findHookScope`)

1. If `queryClient.source === "context"` and the client is a Context-hooks client → use `apiOptions!.queryClient` (as the 2nd argument to hooks and receiver for imperative methods).
2. Otherwise, if `queryClient.source === "import"` → import `queryClient` from `importFrom` (required for `source: "import"`, aliasing if shadowed by an in-scope variable such as `useQueryClient()`) and insert `queryClient.comment` above each call site if configured.
3. Otherwise, if a `queryClient` (or `client.queryClient.importName`) variable/parameter, a non-configured `QueryClient` import, or an existing `useQueryClient()` declarator (bound to any variable name) is already in `scope` → reuse it.
4. Otherwise (`queryClient.source === "useQueryClient"`, default) → for imperative methods, inject `const queryClient = useQueryClient();` at the top of the component/hook body (+ import `useQueryClient` from `@tanstack/react-query`), placing `queryClient.comment` once above the injected declaration if configured.
5. When **`queryClient.passToHooks: true`** (valid for `source: "useQueryClient"` and `source: "import"`, disallowed for `source: "context"`) is enabled, the resolved `queryClient` is also passed **as the 2nd argument to all native `@tanstack/react-query` hooks** (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`).

### 4.2. Outside React (Loaders, Service Functions, Stores, Handlers)

1. If `queryClient.source === "import"` → import `queryClient` from `importFrom` via `ensureNamedImport` (or `ensureDefaultImport`), aliasing if shadowed by an in-scope `queryClient`, and insert `queryClient.comment` above the statement if configured.
2. Otherwise, if a `queryClient` (or `client.queryClient.importName`) variable/parameter or non-configured import already exists in the current lexical `scope` → reuse it.
3. Otherwise, if `client.queryClient.importFrom` is set → import `queryClient` from the configured module via `ensureNamedImport` (or `ensureDefaultImport`); if `queryClient.comment` is set, insert that comment above the statement.
4. Otherwise → the call is **left untransformed** (stays working), and `// TODO(@openapi-qraft/codemod): configure clients[].queryClient.importFrom to migrate <method>` is inserted above it.

### Example 1: SPA with Pre-Created `export default` Client and `queryClient.passToHooks: true`

**Before (`src/features/pets/PetCard.tsx`):**

```tsx
import petClient from '../../api/client';

export function PetCard({ petId }: { petId: number }) {
  const { data } = petClient.pet.getPetById.useQuery({ path: { petId } });
  return <div>{data?.name}</div>;
}
```

**After** _(with `clients[0].modules: [{ filePath: "./src/api/client.ts", export: "default" }]`, `clients[0].queryClient: { source: "import", passToHooks: true, importFrom: "@/lib/queryClient" }`):_

```tsx
import { queryClient } from '@/lib/queryClient';
import { useQuery } from '@tanstack/react-query';
import petClient from '../../api/client';

export function PetCard({ petId }: { petId: number }) {
  const { data } = useQuery(
    petClient.pet.getPetById.queryOptions({ path: { petId } }),
    queryClient
  );
  return <div>{data?.name}</div>;
}
```

### Example 2: SPA with `queryClient.source: "import"` and `queryClient.comment` for Imperative Calls

**Before:**

```tsx
// Both inside a component and in a standalone service function
export async function refreshPet(petId: number) {
  await api.pet.getPetById.invalidateQueries({
    parameters: { path: { petId } },
  });
}

export function PetActions({ petId }: { petId: number }) {
  const onClick = () => {
    void api.pet.getPetById.invalidateQueries({
      parameters: { path: { petId } },
    });
  };
  return <button onClick={onClick}>Refresh</button>;
}
```

**After** _(with `clients[0].queryClient: { source: "import", importFrom: "@/lib/queryClient", importName: "queryClient", comment: "TODO(qraft): check queryClient" }`)_:

```tsx
import { queryClient } from '@/lib/queryClient';

export async function refreshPet(petId: number) {
  // TODO(qraft): check queryClient
  await queryClient.invalidateQueries(
    api.pet.getPetById.queryFilter({ parameters: { path: { petId } } })
  );
}

export function PetActions({ petId }: { petId: number }) {
  const onClick = () => {
    // TODO(qraft): check queryClient
    void queryClient.invalidateQueries(
      api.pet.getPetById.queryFilter({ parameters: { path: { petId } } })
    );
  };
  return <button onClick={onClick}>Refresh</button>;
}
```

---

## 5. Transformation Rules by Method Group

### 5.1. React Hooks (`transforms: ["hooks"]`)

#### Direct 1-to-1 Wrapping

| Legacy Method                               | Native Hook (`@tanstack/react-query`)                             | Options/Filter Factory |
| ------------------------------------------- | ----------------------------------------------------------------- | ---------------------- |
| `op.useQuery(params, opts)`                 | `useQuery(op.queryOptions(params, opts))`                         | `queryOptions`         |
| `op.useSuspenseQuery(params, opts)`         | `useSuspenseQuery(op.queryOptions(params, opts))`                 | `queryOptions`         |
| `op.useInfiniteQuery(params, opts)`         | `useInfiniteQuery(op.infiniteQueryOptions(params, opts))`         | `infiniteQueryOptions` |
| `op.useSuspenseInfiniteQuery(params, opts)` | `useSuspenseInfiniteQuery(op.infiniteQueryOptions(params, opts))` | `infiniteQueryOptions` |
| `op.useMutation(params, opts)`              | `useMutation(op.mutationOptions(params, opts))`                   | `mutationOptions`      |
| `op.useIsMutating(filters)`                 | `useIsMutating(op.mutationFilter(filters))`                       | `mutationFilter`       |

When `clients[].queryClient.passToHooks: true` (or `clients[].queryClient.source: "context"` for a Context client) is active, the resolved `queryClient` (from the client's `queryClient` strategy or `apiOptions!.queryClient`, respectively) is passed as the 2nd argument to all native hooks (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`).

For `useInfiniteQuery` / `useSuspenseInfiniteQuery` with explicit type arguments, the 2nd type argument (`TQueryFnData`) is dropped when moving type args to `infiniteQueryOptions` (3 type args → `<T0, T2>`; 2 type args → `<T0>` with `// TODO(@openapi-qraft/codemod): dropped 2nd type argument (TQueryFnData) when migrating <methodName> to infiniteQueryOptions; infiniteQueryOptions accepts <TPageParam, TData>`).

**Before:**

```tsx
function PetDetails({ petId }: { petId: number }) {
  const { data } = api.pet.getPetById.useQuery(
    { path: { petId } },
    { staleTime: 30_000 }
  );

  const feed = api.posts.getPosts.useInfiniteQuery(
    { query: { limit: 10 } },
    {
      initialPageParam: { query: { page: 1 } },
      getNextPageParam: (last) =>
        last.nextPage ? { query: { page: last.nextPage } } : undefined,
    }
  );

  const updatePet = api.pet.updatePet.useMutation(
    { path: { petId } },
    { onSuccess }
  );
  const isSaving = api.pet.updatePet.useIsMutating({
    parameters: { path: { petId } },
  });

  return <div>{data?.name}</div>;
}
```

**After:**

```tsx
import {
  useInfiniteQuery,
  useIsMutating,
  useMutation,
  useQuery,
} from '@tanstack/react-query';

function PetDetails({ petId }: { petId: number }) {
  const { data } = useQuery(
    api.pet.getPetById.queryOptions({ path: { petId } }, { staleTime: 30_000 })
  );

  const feed = useInfiniteQuery(
    api.posts.getPosts.infiniteQueryOptions(
      { query: { limit: 10 } },
      {
        initialPageParam: { query: { page: 1 } },
        getNextPageParam: (last) =>
          last.nextPage ? { query: { page: last.nextPage } } : undefined,
      }
    )
  );

  const updatePet = useMutation(
    api.pet.updatePet.mutationOptions({ path: { petId } }, { onSuccess })
  );
  const isSaving = useIsMutating(
    api.pet.updatePet.mutationFilter({ parameters: { path: { petId } } })
  );

  return <div>{data?.name}</div>;
}
```

#### `useMutationState`

- `op.useMutationState()` → `useMutationState({ filters: op.mutationFilter() })`
- `op.useMutationState({ select })` → `useMutationState({ filters: op.mutationFilter(), select })`
- `op.useMutationState({ filters, select })` → `useMutationState({ filters: op.mutationFilter(filters), select })`
- `op.useMutationState(optsVar)` → `useMutationState({ ...optsVar, filters: op.mutationFilter(optsVar?.filters) })` (non-reusable expressions such as `getMutationOpts()` are wrapped in a single-evaluation arrow IIFE; spread call args `useMutationState(...args)` are left untransformed with a `TODO` comment). Explicit type arguments are split between `op.mutationFilter<T0>(...)` and `useMutationState<T1>(...)`.

#### `useQueries` and `useSuspenseQueries`

Handles 3 cases for the `queries` field (calls with 0 args or spread args `useQueries(...args)` are left untransformed with a `TODO` comment):

1. **Array of object literals without `...spread`** → directly unpacked into `op.queryOptions(paramsOrKey, rest)` (no shims).
2. **Object element with `...spread` or variable** → `op.queryOptions(...qraftShimSplitQueryOptions(item))`; **array spread element** (`[...shared]`) → `...shared.map((item) => op.queryOptions(...qraftShimSplitQueryOptions(item)))`.
3. **Dynamic expression** (`queries: items.map(...)` or `queries: configsVar`):
   - If it is `.map((x) => ({ parameters: ..., staleTime }))` returning an object literal (expression or block body with `return`) and the callback does not shadow the client root — transforms the `.map` body without a shim;
   - Otherwise → `queries: expr.map((item) => op.queryOptions(...qraftShimSplitQueryOptions(item)))`.

**Before:**

```tsx
// 1. Literal array
const results = api.pet.getPetById.useQueries({
  queries: [
    { parameters: { path: { petId: 1 } }, staleTime: 5_000 },
    { queryKey: existingPetKey, select: (pet) => pet.name },
  ],
  combine: (res) => res.map((r) => r.data),
});

// 2. Element with spread
const withSpread = api.pet.getPetById.useSuspenseQueries({
  queries: [{ ...sharedOptions, parameters: { path: { petId: 1 } } }],
});

// 3. Dynamic array variable
const fromVar = api.pet.getPetById.useQueries({
  queries: dynamicQueryConfigs,
});
```

**After:**

```tsx
import { useQueries, useSuspenseQueries } from '@tanstack/react-query';
import { qraftShimSplitQueryOptions } from './api/qraft-migration-shims';

// 1. Literal array -> clean, no shim
const results = useQueries({
  queries: [
    api.pet.getPetById.queryOptions(
      { path: { petId: 1 } },
      { staleTime: 5_000 }
    ),
    api.pet.getPetById.queryOptions(existingPetKey, {
      select: (pet) => pet.name,
    }),
  ],
  combine: (res) => res.map((r) => r.data),
});

// 2. Spread -> tuple-spread shim preserves UnusedSkipTokenOptions and select inference
const withSpread = useSuspenseQueries({
  queries: [
    api.pet.getPetById.queryOptions(
      ...qraftShimSplitQueryOptions({
        ...sharedOptions,
        parameters: { path: { petId: 1 } },
      })
    ),
  ],
});

// 3. Dynamic array -> .map + tuple-spread shim
const fromVar = useQueries({
  queries: dynamicQueryConfigs.map((item) =>
    api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
  ),
});
```

> **Why `...qraftShimSplitQueryOptions(item)`?**  
> `op.queryOptions` has 3 overloads (see [`ServiceOperationQueryOptions.ts`](../../../../packages/tanstack-query-react-types/src/service-operation/ServiceOperationQueryOptions.ts)), the last of which accepts `SkipToken` and returns `UndefinedInitialDataOptions` (which `useSuspenseQueries` rejects). Passing `op.queryOptions` as a callback into a wrapper function would lock onto the last overload and break `select` inference and `useSuspenseQueries`. Calling `op.queryOptions(...qraftShimSplitQueryOptions(item))` directly lets TypeScript pick the right overload at the call site.

---

### 5.2. Context-Based API Client (`clients[].queryClient.source`: `'useQueryClient'` | `'import'` | `'context'`)

A Context-hooks client (`const api = createAPIClient()`, created via `qraftReactAPIClient` with `Context`) does **not** expose `queryOptions`, `infiniteQueryOptions`, or `mutationOptions` (see [`qraftReactAPIClient.ts`](../../../../packages/react-client/src/qraftReactAPIClient.ts)), though it already exposes all filters and key helpers (`queryFilter`, `infiniteQueryFilter`, `mutationFilter`, `getQueryKey`, `getInfiniteQueryKey`).

Migration rules for a Context client inside a component/hook:

1. For calls that require `*Options` (the 7 hooks `useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useMutation`, `useQueries`, `useSuspenseQueries`, and the 8 `fetch*` methods), the following are injected at the top of the function body:
   - optional marker comment (`clients[].contextComment`), if configured;
   - `const apiOptions = useContext(APIClientContext);`
   - `const apiClient = createAPIClient(apiOptions!);` (or `qraftReactAPIClient(services, callbacks, apiOptions!)` for inline `qraftReactAPIClient` clients; collision-free names are picked via `uniqueName`, and existing unshadowed `useContext(APIClientContext)` / `createAPIClient(apiOptions!)` bindings are reused).
2. Filters and cache key calls (`useIsFetching`, `useIsMutating`, `useMutationState`, `getQueryData`, etc.) do not need `apiOptions` to call `queryFilter`/`mutationFilter`/`getQueryKey` — they can remain on `api` (or switch to `apiClient` if `apiClient` is already created in the component).
3. If the static `const api = createAPIClient()` binding is neither exported nor referenced anywhere in the file after migration, it is removed.
4. `QueryClient` behavior is controlled by `clients[].queryClient`:
   - **`source: 'useQueryClient'` (default) / `'import'`:** native hooks get `QueryClient` from `<QueryClientProvider>` (or pass it as the 2nd arg when `passToHooks: true`), while imperative methods resolve `queryClient` per Section 4 (`useQueryClient()` or `importFrom`).
   - **`source: 'context'`:** `useContext(APIClientContext)` is injected even in filter/cache-only components so `apiOptions!.queryClient` can be passed as the 2nd argument to all native hooks (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`) and used as the receiver for all imperative methods (without adding a `useQueryClient` import).
5. Calls outside React or with missing Context metadata are left untransformed with a `TODO(@openapi-qraft/codemod)` comment (`cannot resolve Context client metadata for <method>; configure clients with factory, context, and importFrom`).

**Before:**

```tsx
import { createAPIClient } from './api';

const api = createAPIClient();

export function PetEditor({ petId }: { petId: number }) {
  const { data } = api.pet.getPetById.useQuery({ path: { petId } });
  const update = api.pet.updatePet.useMutation(
    { path: { petId } },
    {
      onSuccess() {
        void api.pet.findPetsByStatus.invalidateQueries();
      },
    }
  );
  return <div>{data?.name}</div>;
}
```

**After with `queryClient: { source: 'useQueryClient' }` + `contextComment`:**

```tsx
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext } from 'react';
import { APIClientContext, createAPIClient } from './api';

export function PetEditor({ petId }: { petId: number }) {
  const queryClient = useQueryClient();
  // TODO(qraft-migration): replace with custom API options hook
  const apiOptions = useContext(APIClientContext);
  const apiClient = createAPIClient(apiOptions!);
  const { data } = useQuery(
    apiClient.pet.getPetById.queryOptions({ path: { petId } })
  );
  const update = useMutation(
    apiClient.pet.updatePet.mutationOptions(
      { path: { petId } },
      {
        onSuccess() {
          void queryClient.invalidateQueries({
            queryKey: [apiClient.pet.findPetsByStatus.schema],
          });
        },
      }
    )
  );
  return <div>{data?.name}</div>;
}
```

**After with `queryClient: { source: 'context' }` + `contextComment`:**

```tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { APIClientContext, createAPIClient } from './api';

export function PetEditor({ petId }: { petId: number }) {
  // TODO(qraft-migration): replace with custom API options hook
  const apiOptions = useContext(APIClientContext);
  const apiClient = createAPIClient(apiOptions!);
  const { data } = useQuery(
    apiClient.pet.getPetById.queryOptions({ path: { petId } }),
    apiOptions!.queryClient
  );
  const update = useMutation(
    apiClient.pet.updatePet.mutationOptions(
      { path: { petId } },
      {
        onSuccess() {
          void apiOptions!.queryClient.invalidateQueries({
            queryKey: [apiClient.pet.findPetsByStatus.schema],
          });
        },
      }
    ),
    apiOptions!.queryClient
  );
  return <div>{data?.name}</div>;
}
```

---

### 5.3. Imperative Fetch Methods (`transforms: ["fetch"]`)

Methods:

- **Regular (`queryOptions`):** `query`, `fetchQuery`, `prefetchQuery`, `ensureQueryData`
- **Infinite (`infiniteQueryOptions`):** `infiniteQuery`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, `ensureInfiniteQueryData`

Outer-only `QueryClient` fetch options hoisted out of `op.[infinite]QueryOptions(...)` into `{ ...op.[infinite]QueryOptions(...), <outerProps> }` (with last-occurrence-wins semantics for duplicate keys and explicit `undefined` values omitted):

- `pages` on `infiniteQuery`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`, `ensureInfiniteQueryData`
- `revalidateIfStale` on `ensureQueryData`, `ensureInfiniteQueryData`

Argument transformation rules (see [`callQueryClientFetchMethod.ts`](../../../../packages/react-client/src/lib/callQueryClientFetchMethod.ts)):

1. **0 arguments / `undefined`:**
   - Regular → `queryClient.<method>(op.queryOptions())`
   - Infinite → `queryClient.<method>(op.infiniteQueryOptions())`
2. **Object literal without `...spread` or computed keys:**
   - Extracts `parameters` / `queryKey` as the 1st factory argument, hoists defined outer-only properties (`pages` for infinite fetch methods; `revalidateIfStale` for `ensureQueryData` / `ensureInfiniteQueryData`; explicit `undefined` is omitted) to the outer object, and passes remaining properties as the 2nd argument (omitting the 2nd argument and `undefined` placeholder when no inner options remain):
     - Without hoisted outer properties: `queryClient.<method>(op.[infinite]QueryOptions(paramsOrKey, rest))`.
     - With hoisted outer properties (e.g. `pages`, `revalidateIfStale`): `queryClient.<method>({ ...op.[infinite]QueryOptions(paramsOrKey, innerRest), ...outerProps })`.
3. **Variable, complex expression, dual-key object (`{ queryKey, parameters }`), or object with `...spread` / computed keys:**
   - Regular → `queryClient.<method>(op.queryOptions(...qraftShimSplitQueryOptions(arg)))`. For `ensureQueryData`, explicit trailing `revalidateIfStale` after all spreads and computed keys (or in dual-key object literals) is hoisted into `{ ...op.queryOptions(...qraftShimSplitQueryOptions(rest)), revalidateIfStale }` (omitted when `revalidateIfStale: undefined` has no preceding spread or computed key, and preserved as `revalidateIfStale: undefined` when a spread or computed key precedes it so any runtime override is not lost); pure variables such as `ensureQueryData(opts)` stay on `qraftShimSplitQueryOptions(opts)` without extra runtime shims.
   - Infinite variable / reusable expression → `queryClient.<method>(qraftShimWithInfinitePages(op.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(arg)), arg))`.
   - Infinite non-reusable call expression (e.g. `getOpts()`) → wrapped in a bind-once arrow IIFE `((options) => qraftShimWithInfinitePages(op.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)), options))(expr)` so `expr` is evaluated once.
   - Infinite object with `...spread` without explicit trailing `pages`: passes the spread target (`base` in `{ ...base, staleTime: 1_000 }`) to `qraftShimWithInfinitePages`, or omits `qraftShimWithInfinitePages` when a plain object literal without `pages`, spreads, or computed keys falls back to shims. On `ensureInfiniteQueryData`, an explicit trailing `revalidateIfStale` without trailing `pages` is hoisted outside the `qraftShimWithInfinitePages` (or bind-once IIFE / plain object) result (preserving `revalidateIfStale: undefined` when a spread or computed key precedes it, and omitting it otherwise).
   - Infinite with explicit trailing `pages` (and optional trailing `revalidateIfStale` on `ensureInfiniteQueryData`) in `{ ...base, pages: 2 }` → `queryClient.<method>({ ...op.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({ ...base })), pages: 2 })` (omitting `qraftShimWithInfinitePages`, omitting `pages` when set to `undefined`, and preserving trailing `revalidateIfStale: undefined` when a spread or computed key precedes it).
   - Spread call args `fetchMethod(...args)` are left untransformed with a `TODO` comment.

**Before:**

```ts
export async function prefetchFeed(
  queryClient: QueryClient,
  customOpts: FetchOpts
) {
  const pet = await api.pet.getPetById.fetchQuery({
    parameters: { path: { petId: 1 } },
    staleTime: 60_000,
  });

  await api.pet.getPetById.prefetchQuery(customOpts);

  await api.posts.getPosts.infiniteQuery({
    parameters: { query: { limit: 10 } },
    initialPageParam: { query: { page: 1 } },
    getNextPageParam: () => undefined,
    pages: 2,
  });

  return pet;
}
```

**After:**

```ts
import { qraftShimSplitQueryOptions } from './api/qraft-migration-shims';

export async function prefetchFeed(
  queryClient: QueryClient,
  customOpts: FetchOpts
) {
  const pet = await queryClient.fetchQuery(
    api.pet.getPetById.queryOptions(
      { path: { petId: 1 } },
      { staleTime: 60_000 }
    )
  );

  await queryClient.prefetchQuery(
    api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(customOpts))
  );

  await queryClient.infiniteQuery({
    ...api.posts.getPosts.infiniteQueryOptions(
      { query: { limit: 10 } },
      {
        initialPageParam: { query: { page: 1 } },
        getNextPageParam: () => undefined,
      }
    ),
    pages: 2,
  });

  return pet;
}
```

---

### 5.4. Filters and `unscopedFilterMode` (`transforms: ["filters"]`)

Methods:

- On `QueryClient`: `invalidateQueries`, `cancelQueries`, `removeQueries`, `resetQueries`, `refetchQueries`, `isFetching`, `isMutating`
- Hook: `useIsFetching` _(shares query-filter logic with the methods above)_

#### Why `unscopedFilterMode: "schema"` is the Default Instead of `{ queryKey: op.getQueryKey(), exact: false }`

Per [`composeQueryFilters.ts`](../../../../packages/react-client/src/lib/composeQueryFilters.ts) and [`composeBaseQueryKey.ts`](../../../../packages/react-client/src/lib/composeBaseQueryKey.ts):

1. `op.getQueryKey()` returns `[{ ...schema, infinite: false }, {}]`. In TanStack Query, `partialMatchKey` checks every field in `queryKey[0]`, so `infinite: false` **will not match** infinite queries (`infinite: true`) even with `exact: false`.
2. By contrast, `{ queryKey: [op.schema] }` (where `schema` **omits** `infinite`, and `exact` defaults to `false`) replicates legacy `composeQueryFilters(schema, undefined)` 1-to-1 — matching **both regular and infinite queries** and available on all client tiers via `op.schema`.
3. Meanwhile, in legacy code, passing an **object** `{ parameters: ..., type: 'active' }` without `infinite` already called `composeQueryKey` (`infinite: false`). Therefore, migrating an object literal without `infinite` to `op.queryFilter({ parameters: ..., type: 'active' })` preserves existing behavior and needs no `TODO`.

#### Query-Filter Rule Matrix (`invalidateQueries`, `cancelQueries`, `removeQueries`, `resetQueries`, `refetchQueries`, `isFetching`, `useIsFetching`)

| Input First Argument (`filters`)                                                                                                                                                                  | Transformation Result                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No arguments or `undefined`                                                                                                                                                                       | By `unscopedFilterMode`:<br>• **`schema` (default):** `{ queryKey: [op.schema] }`<br>• `schema-todo`: `{ queryKey: [op.schema] }` + `TODO`<br>• `queryFilter-todo`: `op.queryFilter()` + `TODO`<br>• `queryFilter`: `op.queryFilter()`  |
| Object literal with `infinite: false`                                                                                                                                                             | `op.queryFilter(rest)` _(the `infinite` property is removed)_                                                                                                                                                                           |
| Object literal with `infinite: true`                                                                                                                                                              | `op.infiniteQueryFilter(rest)` _(the `infinite` property is removed)_                                                                                                                                                                   |
| Object literal **without** `infinite` and **without** `queryKey` (or `queryKey: undefined`)                                                                                                       | `op.queryFilter({ parameters, ...rest })` _(matches legacy `infinite: false` 1-to-1)_                                                                                                                                                   |
| Object literal with `queryKey`:<br>• `op.getQueryKey(...)` / `op.queryOptions(...).queryKey`<br>• `op.getInfiniteQueryKey(...)` / `op.infiniteQueryOptions(...).queryKey`<br>• arbitrary `keyVar` | <br>• `op.queryFilter({ queryKey, ...rest })`<br>• `op.infiniteQueryFilter({ queryKey, ...rest })`<br>• `op.queryFilter`/`op.infiniteQueryFilter` if `infinite` is explicit, otherwise `qraftShimQueryFilter(op.schema, filters)`       |
| Variable `filtersVar` or literal with `...spread`                                                                                                                                                 | `qraftShimQueryFilter(op.schema, filtersVar)` (returns `{ queryKey: [schema, {}] }` when falsy, or `{ ...rest, queryKey: [{ ...schema, infinite: Boolean(infinite) }, parameters ?? {}] }`; spread call args `fn(...args)` emit `TODO`) |

For `isMutating(filters)`, the rule is direct: `queryClient.isMutating(op.mutationFilter(filters))` (or `op.mutationFilter()` when called with no arguments).

**Before:**

```tsx
function PetActions({ petId }: { petId: number }) {
  const isFetching = api.pet.getPetById.useIsFetching({
    infinite: false,
    parameters: { path: { petId } },
  });

  async function onRefresh() {
    await api.pet.getPetById.invalidateQueries({
      parameters: { path: { petId } },
    });
    await api.posts.getPosts.invalidateQueries({
      infinite: true,
      refetchType: 'active',
    });
    await api.posts.getPosts.invalidateQueries();
  }
}
```

**After (default `unscopedFilterMode: 'schema'`):**

```tsx
import { useIsFetching, useQueryClient } from '@tanstack/react-query';

function PetActions({ petId }: { petId: number }) {
  const queryClient = useQueryClient();
  const isFetching = useIsFetching(
    api.pet.getPetById.queryFilter({
      parameters: { path: { petId } },
    })
  );

  async function onRefresh() {
    await queryClient.invalidateQueries(
      api.pet.getPetById.queryFilter({
        parameters: { path: { petId } },
      })
    );
    await queryClient.invalidateQueries(
      api.posts.getPosts.infiniteQueryFilter({ refetchType: 'active' })
    );
    await queryClient.invalidateQueries({
      queryKey: [api.posts.getPosts.schema],
    });
  }
}
```

---

### 5.5. Cache Methods (`transforms: ["cache"]`)

#### Migrated Methods (Preserving Type Inference via `DataTag` on Keys)

- **Regular (`getQueryKey` + `qraftShimQueryParams`):** `getQueryData`, `setQueryData`, `getQueryState`
- **Infinite (`getInfiniteQueryKey` + `qraftShimInfiniteQueryParams`):** `getInfiniteQueryData`, `setInfiniteQueryData`, `getInfiniteQueryState`

Rule for the first argument (`parameters | queryKey`):

1. **0 arguments / `undefined`** → `queryClient.<method>(op.get[Infinite]QueryKey(), ...rest)`
2. **Object expression `{ path: ... }`** → `queryClient.<method>(op.get[Infinite]QueryKey({ path: ... }), ...rest)`
3. **Array literal `[...]` or explicit `op.get[Infinite]QueryKey(...)` / `.queryKey`** → `queryClient.<method>(arg, ...rest)` _(no redundant wrapper)_
4. **Variable / expression `arg`** → `queryClient.<method>(op.get[Infinite]QueryKey(qraftShim[Infinite]QueryParams(arg)), ...rest)`

> **Note:** For `setQueryData(arg, updater, options)` and `setInfiniteQueryData(arg, updater, options)`, native `queryClient.setQueryData` accepts `(queryKey, updater, options)`. All trailing arguments (`updater`, `options`) are forwarded 1-to-1, and thanks to `DataTag` on `getQueryKey(...)` / `getInfiniteQueryKey(...)`, the `prev` parameter type inside `updater` is inferred automatically.

**Before:**

```tsx
function usePetCache(petId: number, existingArg: PetParamsOrKey) {
  const cached = api.pet.getPetById.getQueryData({ path: { petId } });
  const fromVar = api.pet.getPetById.getQueryData(existingArg);
  const feed = api.posts.getPosts.getInfiniteQueryData(feedKeyOrParams);

  api.pet.getPetById.setQueryData({ path: { petId } }, (prev) =>
    prev ? { ...prev, name: 'Rex' } : prev
  );
  api.posts.getPosts.setInfiniteQueryData(feedKeyOrParams, (prev) => prev);
  const state = api.pet.getPetById.getQueryState({ path: { petId } });
}
```

**After:**

```tsx
import { useQueryClient } from '@tanstack/react-query';
import {
  qraftShimInfiniteQueryParams,
  qraftShimQueryParams,
} from './api/qraft-migration-shims';

function usePetCache(petId: number, existingArg: PetParamsOrKey) {
  const queryClient = useQueryClient();
  const cached = queryClient.getQueryData(
    api.pet.getPetById.getQueryKey({ path: { petId } })
  );
  const fromVar = queryClient.getQueryData(
    api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingArg))
  );
  const feed = queryClient.getQueryData(
    api.posts.getPosts.getInfiniteQueryKey(
      qraftShimInfiniteQueryParams(feedKeyOrParams)
    )
  );

  queryClient.setQueryData(
    api.pet.getPetById.getQueryKey({ path: { petId } }),
    (prev) => (prev ? { ...prev, name: 'Rex' } : prev)
  );
  queryClient.setQueryData(
    api.posts.getPosts.getInfiniteQueryKey(
      qraftShimInfiniteQueryParams(feedKeyOrParams)
    ),
    (prev) => prev
  );
  const state = queryClient.getQueryState(
    api.pet.getPetById.getQueryKey({ path: { petId } })
  );
}
```

#### Intentionally Unmigrated Methods

- `getQueriesData`, `setQueriesData` (native `queryClient.getQueriesData(filter)` does not infer `TData` from `queryFilter`).
- `getMutationCache` (native `queryClient.getMutationCache().findAll(mutationFilter)` returns untyped `Mutation[]`, see [`mutationFilter.mdx`](../../../../website/docs/options-and-filters/mutationFilter.mdx)).

By default, these calls are left untouched. When `markUnmigratedTodo: true` is set in `qraft-codemod.json` (with `cache` enabled in `transforms`), the following comment is inserted above them:
`// TODO(@openapi-qraft/codemod): <method> was kept intentionally to preserve Qraft type inference`.

---

## 6. Generated Temporary Shims (`qraft-migration-shims.ts`)

### 6.1. Generation and Lifecycle

- **Build-time AST codegen**: [`qraftMigrationShims.ts`](../../src/shims/qraftMigrationShims.ts) is the real, typechecked, unit-tested TypeScript source of truth. Before `build`, `test`, `typecheck`, and `lint`, Turbo runs the package `codegen` task (`node ./scripts/generate-shim-ast.mjs`), which parses `qraftMigrationShims.ts` with `jscodeshift` and writes the gitignored `src/shims/qraftMigrationShims.generated.ts` module exporting canonical symbol order (`GENERATED_SHIM_NAMES`, `SHIM_HELPER_TYPE_NAMES`), dependency maps (`SHIM_DIRECT_SHIM_DEPENDENCIES`, `SHIM_DIRECT_HELPER_TYPE_DEPENDENCIES`, `SHIM_HELPER_TYPE_DEPENDENCIES`), and per-symbol `jscodeshift` AST builder functions (`SHIM_HELPER_TYPE_BUILDERS`, `SHIM_DECLARATION_BUILDERS`) with JSDoc and overload signatures preserved. Rollup bundles this generated module directly into `dist/codemods/migrate-to-options-and-filters.cjs` without any custom file-inlining Rollup plugin.
- **Lazy minimal subset emission**: `transformContext` records only the shims actually inserted (`ctx.usedShims`). `writeShimFile(...)` skips all filesystem I/O when `--dry` is passed or `ctx.usedShims` is empty. `resolveShimDependencies(...)` computes the transitive closure of requested shims and required helper types in canonical order, and `renderShimFileSource(j, { shims, fileHeader })` constructs and prints only that subset via `jscodeshift` AST nodes (so unused shims and unrelated helper types are omitted).
- **Safe cross-process incremental merge**: When `qraft-migration-shims.ts` already exists (across parallel `jscodeshift` workers or multi-pass runs), `writeShimFile` first runs a lock-free monotonic fast-path (`mergeShimFileSource`) and returns `'exists'` immediately if every requested shim is already declared at top level. Otherwise, it acquires a sibling exclusive lockfile (`.<filename>.lock` via `flag: 'wx'` with `{ pid, createdAt, nonce }`, backoff, 15s timeout, and stale-lock recovery for dead PIDs or >10s locks), re-reads the file under the lock, and uses `mergeShimFileSource` to insert only missing helper types (after the last existing top-level type alias, or appended if none) and missing shim declarations while preserving existing user edits, narrowed signatures, header, and line endings (`\n` / `\r\n`), writing via a sibling temp file (`flag: 'wx'`) + atomic `fs.renameSync` (with Windows retry on `EPERM`/`EACCES`/`EBUSY`).
- By default, `DEFAULT_SHIM_FILE_HEADER` prepends a neutral JSDoc banner (configurable or suppressible via `shim.fileHeader`), and relative shim import extensions are controlled via `shim.importExtension` (`".js"` | `".ts"` | `""`).
- All shims carry a **`@deprecated`** JSDoc tag, `@returns`, and step-by-step removal instructions.

### 6.2. Design and Typing of the Shims

#### 1) `qraftShimQueryParams` and `qraftShimInfiniteQueryParams`

Use **structural tuple matching without coupling to `AnyDataTag`**, so they work for **any compatible `QueryKey`** (both `DataTag`-tagged keys and manual/legacy untagged `ServiceOperationQueryKey` values):

```ts
/**
 * Temporary migration shims generated by `@openapi-qraft/react` codemod.
 * Narrow and remove these helpers gradually, then delete this file once unused.
 */

type RegularOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: false },
  TParams,
];

type InfiniteOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: true },
  TParams,
];

export function qraftShimQueryParams<TInput>(
  input: TInput
): TInput extends RegularOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}

export function qraftShimInfiniteQueryParams<TInput>(
  input: TInput
): TInput extends InfiniteOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}
```

Why this is reliable:

- `regular` and `infinite` keys cannot be mixed up — a tuple with `infinite: true` does not match `RegularOperationQueryKeyTuple`, stays an array, and triggers a type error at `api.op.getQueryKey(...)`.
- `DataTag` on the output is fully preserved by the `api.op.getQueryKey(...)` / `getInfiniteQueryKey(...)` call itself.
- Union types (`Params | QueryKey | undefined`) work via conditional-type distribution.
- Incremental removal works by narrowing `input` (`TInput extends RegularOperationQueryKeyTuple ? never : TInput` or `? TInput : never`).

#### 2) `qraftShimSplitQueryOptions`, `qraftShimSplitInfiniteQueryOptions`, `qraftShimWithInfinitePages`, and `qraftShimQueryFilter`

Each of these 4 shims is defined in [`qraftMigrationShims.ts`](../../src/shims/qraftMigrationShims.ts) (compiled into AST builders in `qraftMigrationShims.generated.ts` and assembled/merged on demand with a configurable header by [`shimTemplate.ts`](../../src/shims/shimTemplate.ts)) with internal helper types (`DistributiveOmit`, `SplitOptionsRest`, `ExtractLegacyQueryOptionsParams`, `ExtractInfinitePagesValue`, `ExtractInfinitePages`), **two overload signatures** (0-arg / 1-arg or 2-arg) plus an implementation signature, and strict-mode compatibility (`isolatedDeclarations`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`):

- `qraftShimSplitQueryOptions(legacyOptions?)` → `[parametersOrKey, restOptions]` for `op.queryOptions(...args)`.
- `qraftShimSplitInfiniteQueryOptions(legacyOptions?)` → `[parametersOrKey, restOptionsWithoutPages]` for `op.infiniteQueryOptions(...args)`.
- `qraftShimWithInfinitePages(options, legacyOptions)` → merges `pages` from `legacyOptions` back onto `op.infiniteQueryOptions(...)`.
- `qraftShimQueryFilter(schema, filters?)` → returns `{ queryKey: [schema, {}] }` when `!filters`, `{ ...rest, queryKey }` when `queryKey !== undefined`, or `{ ...rest, queryKey: [{ ...schema, infinite: Boolean(infinite) }, parameters ?? {}] }`.

> The generated `qraft-migration-shims.ts` file is completely self-contained with zero external imports, so it works regardless of how `@openapi-qraft/react` is imported or aliased.

---

## 7. What Is Reused from `@trpc/upgrade`

From [`trpc/trpc/packages/upgrade/src/lib/ast/codemod.ts`](https://github.com/trpc/trpc/blob/main/packages/upgrade/src/lib/ast/codemod.ts) (MIT license, preserving the copyright notice), an AST utility layer (~1,230 lines in [`codemod.ts`](../../src/ast/codemod.ts)) is ported and adapted for Qraft:

- `ensureNamedImport` / `ensureDefaultImport` — adds and reuses named/default imports (`@tanstack/react-query`, `react`, shim file, context module, `queryClient` module) with shadowing checks, `import type`, `import * as`, aliases, and collision-free local name selection.
- `printSource` + `quoteOf` — preserves quote style and cleans up `recast` artifacts (`'use client';;` and blank lines between existing and newly inserted imports).
- `findHookScope`, `ensureDeclaredAtTop`, `declaresAtTop`, `bodyStatements`, `insertAfterDeclarator` — locates the enclosing React component or hook (`Component`, `use*`, `memo`, `forwardRef`, `observer`) and safely injects `useQueryClient()` / `useContext(...)` (including expanding concise arrow functions `() => <JSX />` into `{ ...; return <JSX />; }`).
- `isShadowed`, `paramBindings`, `isValueReference`, `uniqueName`, `staticKeyName`, `addTodo`, `addLeadingComment`, `isInside`, `rootIdentifierName`, `unwrapExpression`, `getImportedName` — protects against variable shadowing, unwraps expressions, and inserts comments cleanly without duplication.

Not ported from `@trpc/upgrade`: `scanners.ts` (TypeScript Compiler API), `pkgmgr.ts` (package installation/removal), `provider.ts`, and tRPC-specific logic in `hooksToOptions.ts` (`useTRPC`, `useUtils`, `utils.client`, `[data, query]` tuple from `useSuspenseQuery`, `result.trpc`).

---

## 8. Testing Strategy

Testing follows a multi-layered approach combining `@trpc/upgrade`'s methodology with Qraft's infrastructure (`Vitest` + `@testing-library/react` + `msw` + `tsc`):

1. **Unit & Integration AST Tests (`packages/react-client-codemod`):**
   - `src/__tests__/` contains fast direct-invocation unit, inline-snapshot, and runtime tests (no `tsc`, no `ts.createProgram`, and no `jscodeshift/src/Runner`) for `hooks`, `fetch`, `filters`, `cache`, `clientDetector`, `loadConfig`, `queryClientResolver`, `codemod`, `shimAstGenerator`, `shims.runtime`, `writeShimFile`, and `migrate-to-options-and-filters.integration` (including **idempotency**, lazy subset creation and incremental merging of `qraft-migration-shims.ts` for `dry: true` / `dry: false`, 3 Proxy depth levels, destructuring, `?.` / `!`, shadowing, `markUnmigratedTodo`, and multi-client `queryClient` isolation).
   - Dedicated direct-invocation test suites and fixtures for the migrated `migrate-to-v2-codemod` and `migrate-to-v2.6.0-codemod`.
2. **Typed Snapshot, Equivalence, and Static Typecheck Tests (`packages/react-client-codemod-tests`):**
   - **Typed Snapshots (`src/migrate-to-options-and-filters.snapshots.test.ts`):** tests `src/bundler/` and `src/nodenext/` fixtures against generated clients using `--config` JSON files (`shim.importExtension: '.js'` for NodeNext).
   - **Runtime Equivalence (`src/migrate-to-options-and-filters.equivalence.test.tsx`):** runs the same `@testing-library/react` + `msw` scenarios on both original fixture components and post-transform snapshots (queries, `skipToken`, `initialPageParam`, invalidations, optimistic updates via shims, `Context`).
   - **Static Typecheck Tests (`tsc --noEmit` + `src/bundler/shims.types-test.ts`):** `yarn typecheck` runs `tsc --noEmit` across `Bundler` and `NodeNext` fixtures/snapshots/shims (without spawning `tsc` inside Vitest or adding strict-flag test suites), while `src/bundler/shims.types-test.ts` statically verifies structural key matching, `DataTag` preservation, overload/narrowing behavior, and the 2-step shim-removal `input` narrowing workflow via `expectTypeOf` and `@ts-expect-error`.
3. **E2E Verification of Published `.cjs` Bundles & Schema (`e2e/projects/codemods-migration`):**
   - Runs as part of the `e2e/` Verdaccio test suite (`e2e:pre-build` → `build` → `e2e:post-build`) against the published `@openapi-qraft/react` and `@openapi-qraft/cli` packages in an isolated directory outside the monorepo: executes the real `jscodeshift` CLI against copied `dist/codemods/migrate-to-options-and-filters.cjs`, `dist/codemods/migrate-to-v2-codemod.cjs`, and `dist/codemods/migrate-to-v2.6.0-codemod.cjs` bundles from a temporary directory without `node_modules` (verifying runtime self-containment), checks `--dry`, lazy minimal subset generation of `qraft-migration-shims.ts`, idempotency, strict `tsc --noEmit` against a generated OpenAPI client, `@trpc/upgrade` MIT banner, bundled `dist/codemods/migrate-to-options-and-filters.schema.json` structure, and Prettier-formatted output parity against `expected/`.

---

## 9. Finalized Architectural Decisions

1. **Package and distribution:** private `packages/react-client-codemod`, bundled by Rollup into `packages/react-client/dist/codemods/*.cjs` alongside `dist/codemods/migrate-to-options-and-filters.schema.json`; no new `dependencies` and no new `exports` entries on `@openapi-qraft/react`.
2. **Legacy v2 / v2.6.0 codemods:** moved into `packages/react-client-codemod`, bundled into the same `dist/codemods/` directory directly from `@openapi-qraft/react-client-codemod/transforms/*` (legacy source re-exports in `packages/react-client/src/` removed), with documentation updated from raw GitHub URLs to `./node_modules/@openapi-qraft/react/dist/codemods/...`.
3. **Analysis without TypeScript Compiler API:** entry points are resolved strictly from the required `--config` JSON file (validated 1-to-1 against `migrate-to-options-and-filters.schema.json`, with only `--config`, `--transforms`, `--cwd`, and `--dry` on the CLI), self-contained `clients[]` descriptors (`modules`, `factory`, `names`, `outputDir`, `importFrom`, `importSpecifiers`), and the per-file AST client detector.
4. **Per-client `queryClient` + Context configuration:** each entry in `clients[]` configures its own `queryClient` discriminated union (`source: 'useQueryClient' | 'import' | 'context'`, `passToHooks`, `importFrom`, `importName`, `isDefault`, `comment`) and optional `context` / `contextComment`, with multi-client isolation in shared files and components.
5. **Unscoped filters:** `unscopedFilterMode` defaults to `'schema'` (`{ queryKey: [op.schema] }`), preserving the exact scope for both regular and infinite queries 1-to-1.
6. **Typed `@deprecated` shims:** structural tuple matching without depending on `AnyDataTag`, preserving `DataTag` and overloads (`...qraftShimSplitQueryOptions`), supporting `input` narrowing for controlled manual or agent-assisted shim removal, and configurable file header / import extension via `shim.fileHeader` and `shim.importExtension`.
7. **Scope:** all 4 groups (`hooks`, `fetch`, `filters`, `cache`) are implemented in a single initiative; `getQueriesData`, `setQueriesData`, and `getMutationCache` are left unmigrated by default (optionally annotated with `TODO` via `markUnmigratedTodo: true`). Typed snapshot, equivalence, and static `tsc` checks live in `packages/react-client-codemod-tests`.
