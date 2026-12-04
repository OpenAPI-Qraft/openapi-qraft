# Design Specification: Codemod for Migrating to `queryOptions`, `queryFilter`, and `DataTag`

> **Status:** Finalized for implementation  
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

- **No TypeScript Compiler API (`ts.createProgram`)** — syntactic parsing and AST transformation only, powered by `jscodeshift` + declarative configuration (CLI flags / JSON config / `redocly.yaml`).
- **No separate published `npx` package and no new runtime dependencies on `@openapi-qraft/react`** — the codemod lives in an internal private workspace package and is bundled with Rollup into `packages/react-client/dist/codemods/`.
- **No new `exports` entries in `@openapi-qraft/react`** — following the existing v2 / v2.6.0 codemods, users run the bundle directly from `node_modules/@openapi-qraft/react/dist/codemods/...` via `npx jscodeshift@latest`.

---

## 2. Monorepo Packaging, Bundling, and Legacy Codemods

### 2.1. Package Layout

```text
packages/
├── react-client-codemod/                     # "private": true, not published to npm
│   ├── package.json                          # dependencies: {} (or internal parser only for bundling)
│   │                                         # devDependencies: jscodeshift, @types/jscodeshift, js-yaml, vitest
│   └── src/
│       ├── ast/                              # Adapted layer from @trpc/upgrade (MIT)
│       │   ├── codemod.ts                    # ensureNamedImport, printSource, findHookScope, isShadowed, addTodo, ...
│       │   └── clientDetector.ts             # AST client detection via config, aliases, and factories
│       ├── config/
│       │   ├── loadConfig.ts                 # CLI flag, JSON config, and redocly.yaml parsing
│       │   └── types.ts
│       ├── shims/
│       │   ├── shimTemplate.ts               # Template for generated qraft-migration-shims.ts
│       │   └── writeShimFile.ts              # Lazy atomic write (flag: 'wx', skipped on --dry)
│       ├── transforms/
│       │   ├── migrate-to-options-and-filters/
│       │   │   ├── index.ts                  # jscodeshift entry point (+ export const parser = 'tsx')
│       │   │   ├── hooks.ts
│       │   │   ├── fetchMethods.ts
│       │   │   ├── filters.ts
│       │   │   ├── cacheMethods.ts
│       │   │   └── contextClient.ts
│       │   ├── migrate-to-v2-codemod.ts      # Migrated v1 -> v2 codemod
│       │   └── migrate-to-v2.6.0-codemod.ts  # Migrated v2.6.0 codemod
│       └── __tests__/
│           ├── fixtures/                     # Input .tsx, .snap.tsx snapshots, runtime .spec.tsx
│           └── ...
└── react-client/
    ├── package.json                          # devDependencies: { "@openapi-qraft/react-client-codemod": "workspace:*" }
    │                                         # No changes to "dependencies" or "exports"
    └── rollup.config.mjs                     # Bundles all 3 codemods into dist/codemods/*.cjs
```

### 2.2. Build and Publishing

Following the bundling pattern in [`packages/asyncapi-plugin/rollup.config.mjs`](../../../../packages/asyncapi-plugin/rollup.config.mjs), without `rollup-plugin-rename-node-modules` or a `_vendor` directory:

- [`packages/react-client/rollup.config.mjs`](../../../../packages/react-client/rollup.config.mjs) adds a configuration to build three self-contained CommonJS bundles (`preserveModules: false`, `format: 'commonjs'`, `exports: 'auto'`, `external: [/^node:/]`):
  - `dist/codemods/migrate-to-options-and-filters.cjs`
  - `dist/codemods/migrate-to-v2-codemod.cjs`
  - `dist/codemods/migrate-to-v2.6.0-codemod.cjs`
- `jscodeshift` itself is not bundled — the runner passes it as the first/second arguments to `transformer(file, api, options)`.
- `packages/react-client/tsconfig.build.json` excludes files from `packages/react-client-codemod`, so nothing from the private package leaks into published `.d.ts` files.
- `dist` is already listed in `"files"` in `packages/react-client/package.json`, so all `.cjs` bundles are automatically included in the `@openapi-qraft/react` npm package.
- **No** new entries are added to `"exports"` in `packages/react-client/package.json` (matching the legacy v2 / v2.6.0 codemods).
- In the documentation (`website/docs/migrating-to-openapi-qraft-v2.mdx`, `website/docs/migrating-to-v2.6.0.mdx`, and the new migration page), run commands are updated from `raw.githubusercontent.com/...` to the local bundle path inside `node_modules`:

```bash
# New codemod (options, filters, DataTag)
npx jscodeshift@latest --extensions=tsx,ts --parser=tsx \
  -t ./node_modules/@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.cjs \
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

### 3.1. Configuration Sources

Merge precedence: **`jscodeshift` CLI flags > JSON config (`--config`) > `redocly.yaml` (`--redocly`) > defaults**.

Extracted from `redocly.yaml` (supports both global `x-openapi-qraft` and per-API `apis.<name>.x-openapi-qraft`):

- `output-dir` — directory of the generated client (used for the default shim file path and import matching).
- `create-api-client-fn` — generated factory names (default `createAPIClient`) and `context: <ContextName>` bindings for Context clients.
- `explicit-import-extensions` — import extension style (`.js` / `.ts` / none) when generating relative paths to shims and context modules.

> **Important note on `clean: true`:** in [`packages/tanstack-query-react-plugin/src/generateCode.ts`](../../../../packages/tanstack-query-react-plugin/src/generateCode.ts), `clean: true` cleans **only the `services/` subdirectory**, leaving the root of `output-dir` intact. Placing the generated shim file at `<output-dir>/qraft-migration-shims.ts` by default (or `./src/qraft-migration-shims.ts` when `redocly.yaml` is absent) is therefore safe: subsequent codegen runs will not overwrite it.

### 3.2. Configuration Schema (`qraft-codemod.json` and CLI Options)

```jsonc
{
  // Path to redocly.yaml (CLI: --redocly=./redocly.yaml)
  "redocly": "./redocly.yaml",

  // Groups to run (CLI: --transforms=hooks,fetch,filters,cache)
  "transforms": ["hooks", "fetch", "filters", "cache"],

  // Client variable names to match across files (CLI: --client-names=api,qraft)
  "clientNames": ["api", "qraft"],

  // Client factories (merged with entries from redocly.yaml)
  "clientFactories": [
    {
      "name": "createAPIClient",
      // When specified, zero-argument call `createAPIClient()` is treated as a Context hooks client
      "contextName": "APIClientContext",
      "importFrom": "@/api",
    },
  ],

  // Explicit list of imported variables that are Context hooks clients
  "contextClients": [
    {
      "clientName": "api",
      "factoryName": "createAPIClient",
      "contextName": "APIClientContext",
      // Optional; defaults to the same module specifier from which `api` was imported
      "importFrom": "@/api",
    },
  ],

  // Pre-created SPA clients exported from a module (e.g. `src/api/client.ts`)
  // (CLI shorthand: --client-modules="./src/api/client.ts#default" or "./src/api/client.ts:@/api/client")
  "clientModules": [
    {
      // Target file path; relative imports from any file (`./client`, `../../api/client`) are resolved to it
      "filePath": "./src/api/client.ts",
      // Optional non-relative path aliases / package specifiers pointing to the same module
      "importSpecifiers": ["@/api/client"],
      // "default" | "named" | "both" (default: "both")
      "exportKind": "default",
      // Used when exportKind is "named" or "both" (optional; if omitted, matches all named exports or clientNames)
      "exportName": "api",
      // Optional: when the pre-created client is a Context hooks client (`export default createAPIClient()`),
      // specifies where to import the factory & React Context from
      "context": {
        "factoryName": "createAPIClient",
        "contextName": "APIClientContext",
        "importFrom": "@/api",
      },
    },
  ],

  // Optional marker comment inserted above generated `useContext(...)` statements
  // (CLI: --context-comment="TODO(qraft): ...")
  "contextComment": "TODO(qraft-migration): replace with custom API options hook",

  // Where Context-migrated hooks and methods get their QueryClient
  // - "provider"   (default): hooks use <QueryClientProvider>, imperative methods follow `queryClient` config
  // - "apiOptions": pass `apiOptions!.queryClient` as the 2nd arg to native hooks and call `apiOptions!.queryClient.<method>(...)`
  // (CLI: --context-query-client=provider|apiOptions)
  "contextQueryClient": "provider",

  // Unified QueryClient resolution strategy (both inside React and outside React)
  "queryClient": {
    // Inside React components/hooks:
    // - "hook"   (default): reuse `queryClient` in scope or inject `const queryClient = useQueryClient()`
    // - "import": import shared `queryClient` from `importFrom` (useful for SPA)
    // (CLI: --react-query-client=hook|import)
    "inReact": "hook",

    // Pass resolved `queryClient` as the 2nd argument to native React Query hooks
    // (`useQuery(op.queryOptions(...), queryClient)`, etc.) — useful for SPAs without <QueryClientProvider>
    // or with multiple QueryClient instances
    // (CLI: --pass-query-client-to-hooks)
    "passToHooks": false,

    // Optional module specifier to import shared QueryClient from
    // (CLI: --query-client-import="@/lib/queryClient:queryClient" or "default:@/lib/queryClient")
    "importFrom": "@/lib/queryClient",
    "importName": "queryClient",
    "isDefault": false,

    // Optional marker comment placed above imperative calls / injected QueryClient usage
    // (CLI: --query-client-comment="TODO(qraft): check QueryClient instance")
    "comment": "TODO(qraft-migration): verify QueryClient instance",
  },

  // Mode for filter methods called with no arguments / undefined (e.g. `api.op.invalidateQueries()`):
  // - "schema"           (default): `{ queryKey: [api.op.schema] }` (matches both regular & infinite 1-to-1)
  // - "schema-todo"      : `{ queryKey: [api.op.schema] }` + TODO comment
  // - "queryFilter-todo" : `api.op.queryFilter()` + TODO comment explaining infinite scope split
  // - "queryFilter"      : `api.op.queryFilter()` without comment
  // (CLI: --unscoped-filter-mode=schema|schema-todo|queryFilter-todo|queryFilter)
  "unscopedFilterMode": "schema",

  // Where to write generated temporary migration shims
  "shim": {
    // CLI: --shim-path=./src/api/qraft-migration-shims.ts
    "filePath": "./src/api/qraft-migration-shims.ts",
    // CLI: --shim-import=@/api/qraft-migration-shims (optional; relative path used if omitted)
    "importFrom": "@/api/qraft-migration-shims",
  },

  // Whether to add TODO comments above intentionally unmigrated methods
  // (`getQueriesData`, `setQueriesData`, `getMutationCache`)
  // (CLI: --mark-unmigrated-todo)
  "markUnmigratedTodo": false,
}
```

### 3.3. Per-File AST Client Detector

Unlike the legacy [`migrate-to-v2-codemod.ts`](../../src/transforms/migrate-to-v2-codemod.ts), which required an exact 4-identifier chain `a.b.c.d()`, the new detector operates on the file's local AST and binds to source modules:

1. Matches imports against `clientModules` (and `--client-modules`):
   - Relative specifiers (`./client`, `../../api/client`, `./client.js`) are resolved via `node:path` (`path.resolve(dirname(fileInfo.path), specifier)` accounting for `.ts` / `.tsx` / `.js` / `.mjs` extensions and `/index`) and compared against `filePath`.
   - Non-relative path aliases (`@/api/client`) are matched against `importSpecifiers`.
   - Both `ImportDefaultSpecifier` (any local name, e.g. `import petClient from '../../api/client'`) and `ImportSpecifier` (named imports and aliases like `import { api as petApi }`) are supported according to `exportKind` and `exportName` — module binding prevents false positives on identically named variables from third-party libraries.
   - If a `clientModules` entry defines a `context` block, the imported variable is immediately marked as a Context-hooks client, and `createAPIClient` / `APIClientContext` are imported from `context.importFrom`.
2. Adds root names from `clientNames` (fallback when running without module configuration, including import aliases like `import { api as petApi } from ...`).
3. Tracks local variables initialized by factory calls (`clientFactories`, `qraftAPIClient`, `qraftReactAPIClient`):
   - `const client = createAPIClient(opts)` → regular client;
   - `const api = createAPIClient()` (0 arguments when the factory has `contextName`) → Context-hooks client.
4. Recognizes inline factory calls in chains: `createAPIClient(apiOptions!).pet.getPetById.setQueryData(...)`.
5. Tracks local aliases and subtree destructuring within the same file:
   - `const { pet } = api; pet.getPetById.useQuery(...)`
   - `const getPet = api.pet.getPetById; getPet.useQuery(...)`
6. Supports all **3 Proxy depth levels** ([`qraftAPIClient.ts`](../../../../packages/react-client/src/qraftAPIClient.ts)):
   - `api.<service>.<operation>.<method>(...)`
   - `serviceClient.<operation>.<method>(...)`
   - `operationClient.<method>(...)`
7. Unwraps `TSNonNullExpression` (`!`) and `OptionalMemberExpression` (`?.`) in chains and applies `isShadowed` (from `@trpc/upgrade`) so locally shadowed variables/parameters are not transformed.

---

## 4. Unified `QueryClient` Resolution Strategy

Native `@tanstack/react-query` hooks and methods (unlike legacy `api.op.*`) do not embed a reference to `QueryClient`.

### 4.1. Inside a React Component or Custom Hook (`findHookScope`)

1. If a `queryClient` variable/parameter is already declared in the current `scope` → reuse it.
2. Otherwise, if `contextQueryClient: "apiOptions"` (and the client is a Context-hooks client) → use `apiOptions!.queryClient` (as the 2nd argument to hooks and receiver for imperative methods).
3. Otherwise, if `queryClient.inReact === "import"` and `queryClient.importFrom` is set → import `queryClient` from the configured module (useful for SPAs with a single global `QueryClient`) and insert `queryClient.comment` if configured.
4. Otherwise (`queryClient.inReact === "hook"`, default) → for imperative methods, inject `const queryClient = useQueryClient();` at the top of the component/hook body (+ import `useQueryClient` from `@tanstack/react-query`) and optional `queryClient.comment` if configured.
5. When **`queryClient.passToHooks: true`** (CLI: `--pass-query-client-to-hooks`) is enabled, the `queryClient` resolved via the same rules (from `scope`, from `importFrom` when `inReact: "import"`, or via injected `useQueryClient()` when `inReact: "hook"`) is also passed **as the 2nd argument to all native `@tanstack/react-query` hooks** (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`). This enables migrating SPAs that omit `<QueryClientProvider>` or use multiple `QueryClient` instances.

### 4.2. Outside React (Loaders, Service Functions, Stores, Handlers)

1. If a `queryClient` variable/parameter already exists in the current lexical `scope` → reuse it.
2. Otherwise, if `queryClient.importFrom` is set → import `queryClient` from the configured module via `ensureNamedImport`; if `queryClient.comment` is set, insert that comment above the statement (so developers or agents can later find all sites with regex and pass an explicit argument if needed).
3. Otherwise → the call is **left untransformed** (stays working), and `// TODO(@openapi-qraft/codemod): provide QueryClient via --query-client-import to migrate <method>` is inserted above it.

### Example 1: SPA with Pre-Created `export default` Client and `queryClient.passToHooks: true`

**Before (`src/features/pets/PetCard.tsx`):**

```tsx
import petClient from '../../api/client';

export function PetCard({ petId }: { petId: number }) {
  const { data } = petClient.pet.getPetById.useQuery({ path: { petId } });
  return <div>{data?.name}</div>;
}
```

**After** _(with `clientModules` / `--client-modules="./src/api/client.ts#default"`, `queryClient.inReact: "import"`, `queryClient.passToHooks: true`, `queryClient.importFrom: "@/lib/queryClient"`):_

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

### Example 2: SPA with `queryClient.inReact: "import"` and `--query-client-comment` for Imperative Calls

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

**After** _(with `--react-query-client=import --query-client-import="@/lib/queryClient:queryClient" --query-client-comment="TODO(qraft): check queryClient"`)_:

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

When `queryClient.passToHooks: true` (or `contextQueryClient: "apiOptions"` for a Context client) is active, the resolved `queryClient` (from the `queryClient` strategy or `apiOptions!.queryClient`, respectively) is passed as the 2nd argument to all native hooks (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`).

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
- `op.useMutationState(optsVar)` → `useMutationState({ ...optsVar, filters: op.mutationFilter(optsVar?.filters) })`

#### `useQueries` and `useSuspenseQueries`

Handles 3 cases for the `queries` field:

1. **Array of object literals without `...spread`** → directly unpacked into `op.queryOptions(paramsOrKey, rest)` (no shims).
2. **Array element with `...spread` or variable** → `op.queryOptions(...qraftShimSplitQueryOptions(item))`.
3. **Dynamic expression** (`queries: items.map(...)` or `queries: configsVar`):
   - If it is `.map((x) => ({ parameters: ..., staleTime }))` returning an object literal — transforms the `.map` body without a shim;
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

### 5.2. Context-Based API Client (`contextQueryClient`: `'provider'` | `'apiOptions'`)

A Context-hooks client (`const api = createAPIClient()`, created via `qraftReactAPIClient` with `Context`) does **not** expose `queryOptions`, `infiniteQueryOptions`, or `mutationOptions` (see [`qraftReactAPIClient.ts`](../../../../packages/react-client/src/qraftReactAPIClient.ts)), though it already exposes all filters and key helpers (`queryFilter`, `infiniteQueryFilter`, `mutationFilter`, `getQueryKey`, `getInfiniteQueryKey`).

Migration rules for a Context client inside a component/hook:

1. For calls that require `*Options` (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useMutation`, `useQueries`, `useSuspenseQueries`, as well as `fetch*`/`getQueryData` in the same component), the following are injected at the top of the function body:
   - optional marker comment (`contextComment`), if configured;
   - `const apiOptions = useContext(APIClientContext);`
   - `const apiClient = createAPIClient(apiOptions!);` (for options calls; collision-free names are picked via `uniqueName`, and existing `useContext(APIClientContext)` / `createAPIClient(apiOptions!)` bindings are reused).
2. Filters and keys (`useIsFetching`, `useIsMutating`, `useMutationState`) do not need `apiOptions` to call `queryFilter`/`mutationFilter` — they can remain on `api` (or use `apiClient` if already created in the component).
3. If the static `const api = createAPIClient()` binding is no longer referenced anywhere in the file, it is removed.
4. `QueryClient` behavior is controlled by `contextQueryClient`:
   - **`'provider'` (default):** native hooks get `QueryClient` from `<QueryClientProvider>`, while imperative methods get `queryClient` per Section 4 (`useQueryClient()` or `queryClient.importFrom`).
   - **`'apiOptions'`:** `apiOptions!.queryClient` is passed as the 2nd argument to all native hooks (`useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useQueries`, `useSuspenseQueries`, `useMutation`, `useIsFetching`, `useIsMutating`, `useMutationState`), and all imperative methods are called on `apiOptions!.queryClient` (without adding a `useQueryClient` import).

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

**After with `contextQueryClient: 'provider'` + `contextComment`:**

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

**After with `contextQueryClient: 'apiOptions'` + `contextComment`:**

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

Argument transformation rules (see [`callQueryClientFetchMethod.ts`](../../../../packages/react-client/src/lib/callQueryClientFetchMethod.ts)):

1. **0 arguments / `undefined`:**
   - Regular → `queryClient.<method>(op.queryOptions())`
   - Infinite → `queryClient.<method>(op.infiniteQueryOptions())`
2. **Object literal without `...spread`:**
   - Extracts `parameters` / `queryKey` as the 1st factory argument, hoists `pages` (if present on an infinite fetch method!) to the outer object, and passes remaining properties as the 2nd argument:
     - Regular: `queryClient.<method>(op.queryOptions(paramsOrKey, rest))` (if `rest` is empty, the 2nd argument is omitted).
     - Infinite without `pages`: `queryClient.<method>(op.infiniteQueryOptions(paramsOrKey, rest))`.
     - Infinite with `pages`: `queryClient.<method>({ ...op.infiniteQueryOptions(paramsOrKey, restWithoutPages), pages })`.
3. **Variable or object with `...spread`:**
   - Regular → `queryClient.<method>(op.queryOptions(...qraftShimSplitQueryOptions(arg)))`.
   - Infinite without explicit `pages` in a literal with `spread` → `queryClient.<method>(qraftShimWithInfinitePages(op.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(arg)), arg))` (when `arg` is an identifier/simple expression; for complex call expressions, a scoped helper/variable or `TODO` is used to avoid evaluating `arg` twice).
   - Infinite with explicit `pages` in `{ ...base, pages: 2 }` → `queryClient.<method>({ ...op.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({ ...base })), pages: 2 })`.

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

#### Why `--unscoped-filter-mode=schema` is the Default Instead of `{ queryKey: op.getQueryKey(), exact: false }`

Per [`composeQueryFilters.ts`](../../../../packages/react-client/src/lib/composeQueryFilters.ts) and [`composeBaseQueryKey.ts`](../../../../packages/react-client/src/lib/composeBaseQueryKey.ts):

1. `op.getQueryKey()` returns `[{ ...schema, infinite: false }, {}]`. In TanStack Query, `partialMatchKey` checks every field in `queryKey[0]`, so `infinite: false` **will not match** infinite queries (`infinite: true`) even with `exact: false`.
2. By contrast, `{ queryKey: [op.schema] }` (where `schema` **omits** `infinite`, and `exact` defaults to `false`) replicates legacy `composeQueryFilters(schema, undefined)` 1-to-1 — matching **both regular and infinite queries** and available on all client tiers via `op.schema`.
3. Meanwhile, in legacy code, passing an **object** `{ parameters: ..., type: 'active' }` without `infinite` already called `composeQueryKey` (`infinite: false`). Therefore, migrating an object literal without `infinite` to `op.queryFilter({ parameters: ..., type: 'active' })` preserves existing behavior and needs no `TODO`.

#### Query-Filter Rule Matrix (`invalidateQueries`, `cancelQueries`, `removeQueries`, `resetQueries`, `refetchQueries`, `isFetching`, `useIsFetching`)

| Input First Argument (`filters`)                                                                                                                                                                     | Transformation Result                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No arguments or `undefined`                                                                                                                                                                          | By `--unscoped-filter-mode`:<br>• **`schema` (default):** `{ queryKey: [op.schema] }`<br>• `schema-todo`: `{ queryKey: [op.schema] }` + `TODO`<br>• `queryFilter-todo`: `op.queryFilter()` + `TODO`<br>• `queryFilter`: `op.queryFilter()` |
| Object literal with `infinite: false`                                                                                                                                                                | `op.queryFilter(rest)` _(the `infinite` property is removed)_                                                                                                                                                                                   |
| Object literal with `infinite: true`                                                                                                                                                                 | `op.infiniteQueryFilter(rest)` _(the `infinite` property is removed)_                                                                                                                                                                           |
| Object literal **without** `infinite` and **without** `queryKey` (`{ parameters, ...rest }`)                                                                                                         | `op.queryFilter({ parameters, ...rest })` _(matches legacy `infinite: false` 1-to-1)_                                                                                                                                                           |
| Object literal with `queryKey`:<br>• `op.getQueryKey(...)` / `op.queryOptions(...).queryKey`<br>• `op.getInfiniteQueryKey(...)` / `op.infiniteQueryOptions(...).queryKey`<br>• arbitrary `keyVar`     | <br>• `op.queryFilter({ queryKey, ...rest })`<br>• `op.infiniteQueryFilter({ queryKey, ...rest })`<br>• `qraftShimQueryFilter(op.schema, filters)` (or `{ ...rest, queryKey: keyVar }` without shim if no `predicate`, see Section 6)          |
| Variable `filtersVar` or literal with `...spread`                                                                                                                                                    | `qraftShimQueryFilter(op.schema, filtersVar)` (strips `infinite` and builds `queryKey: [{ ...schema, infinite }, parameters]` or `[schema]` if empty) or `TODO`                                                                                |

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
2. **Object literal `{ path: ... }`** → `queryClient.<method>(op.get[Infinite]QueryKey({ path: ... }), ...rest)`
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

By default, these calls are left untouched. When `--mark-unmigrated-todo` is passed, the following comment is inserted above them:
`// TODO(@openapi-qraft/codemod): <method> was kept intentionally to preserve Qraft type inference`.

---

## 6. Generated Temporary Shims (`qraft-migration-shims.ts`)

### 6.1. Generation and Lifecycle

- The file is created **lazily** (only if at least one shim was actually inserted into a transformed file and `--dry` is not passed).
- Writes are **atomic** via `fs.writeFileSync(shimPath, SHIM_SOURCE, { flag: 'wx' })` (`EEXIST` is ignored) — safe under parallel `jscodeshift` workers.
- All shims carry a **`@deprecated`** JSDoc tag and step-by-step removal instructions.

### 6.2. Design and Typing of the Shims

#### 1) `qraftShimQueryParams` and `qraftShimInfiniteQueryParams`

Use **structural tuple matching without coupling to `AnyDataTag`**, so they work for **any compatible `QueryKey`** (both `DataTag`-tagged keys and manual/legacy untagged `ServiceOperationQueryKey` values):

```ts
/* eslint-disable */

type RegularOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: false },
  TParams,
];

type InfiniteOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: true },
  TParams,
];

/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Unwraps a regular `QueryKey` tuple into its `parameters` object so it can be
 * passed to `api.<service>.<operation>.getQueryKey(...)` without breaking calls
 * that already pass a `QueryKey` variable.
 *
 * How to remove this shim:
 * 1. Narrow `input` to `TInput extends RegularOperationQueryKeyTuple ? never : TInput`
 *    and run `tsc --noEmit` to locate every call site passing a `QueryKey` array;
 *    pass that key directly to `queryClient.*`.
 * 2. Or narrow `input` to `TInput extends RegularOperationQueryKeyTuple ? TInput : never`
 *    to locate every call site passing a `parameters` object.
 * 3. Replace remaining `api.op.getQueryKey(qraftShimQueryParams(x))` with
 *    `api.op.getQueryKey(x)` and delete this helper.
 */
export function qraftShimQueryParams<TInput>(
  input: TInput
): TInput extends RegularOperationQueryKeyTuple<infer TParams>
  ? TParams
  : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}

/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Unwraps an infinite `QueryKey` tuple into its `parameters` object so it can be
 * passed to `api.<service>.<operation>.getInfiniteQueryKey(...)`.
 *
 * How to remove this shim:
 * 1. Narrow `input` to `TInput extends InfiniteOperationQueryKeyTuple ? never : TInput`
 *    and run `tsc --noEmit` to find `QueryKey` call sites; pass the key directly to `queryClient.*`.
 * 2. Replace remaining `api.op.getInfiniteQueryKey(qraftShimInfiniteQueryParams(x))`
 *    with `api.op.getInfiniteQueryKey(x)` and delete this helper.
 */
export function qraftShimInfiniteQueryParams<TInput>(
  input: TInput
): TInput extends InfiniteOperationQueryKeyTuple<infer TParams>
  ? TParams
  : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}
```

Why this is reliable:

- `regular` and `infinite` keys cannot be mixed up — a tuple with `infinite: true` does not match `RegularOperationQueryKeyTuple`, stays an array, and triggers a type error at `api.op.getQueryKey(...)`.
- `DataTag` on the output is fully preserved by the `api.op.getQueryKey(...)` / `getInfiniteQueryKey(...)` call itself.
- Union types (`Params | QueryKey | undefined`) work via conditional-type distribution.
- Incremental removal works by narrowing the `input` parameter (see JSDoc above).

#### 2) `qraftShimSplitQueryOptions`, `qraftShimSplitInfiniteQueryOptions`, and `qraftShimWithInfinitePages`

```ts
type ExtractLegacyQueryOptionsParams<T> = [T] extends [undefined | void]
  ? undefined
  : T extends { readonly queryKey: infer TKey }
    ? Exclude<TKey, undefined>
    : T extends { readonly parameters: infer TParams }
      ? TParams
      :
            | (T extends { readonly queryKey?: infer TKey }
                ? 'queryKey' extends keyof T
                  ? Exclude<TKey, undefined>
                  : never
                : never)
            | (T extends { readonly parameters?: infer TParams }
                ? 'parameters' extends keyof T
                  ? TParams
                  : never
                : never) extends infer R
        ? [R] extends [never]
          ? undefined
          : R
        : undefined;

/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Splits a legacy `{ parameters | queryKey, ...options }` object (from `fetchQuery`,
 * `prefetchQuery`, `ensureQueryData`, `query`, `useQueries`, `useSuspenseQueries`)
 * into `[parametersOrKey, restOptions]` for `.queryOptions(...args)`.
 *
 * How to remove this shim:
 * Replace `op.queryOptions(...qraftShimSplitQueryOptions(opts))` with direct
 * `op.queryOptions(parameters, options)` calls and delete this helper.
 */
export function qraftShimSplitQueryOptions<
  const T extends
    | { readonly parameters?: unknown; readonly queryKey?: unknown }
    | undefined,
>(
  legacyOptions?: T
): [
  parameters: ExtractLegacyQueryOptionsParams<T>,
  options: Omit<NonNullable<T>, 'parameters' | 'queryKey'>,
] {
  if (!legacyOptions) {
    return [undefined, {}] as never;
  }
  const { parameters, queryKey, ...rest } = legacyOptions;
  return [queryKey ?? parameters, rest] as never;
}

/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Same as {@link qraftShimSplitQueryOptions}, but also strips `pages` so the second
 * tuple element remains assignable to `op.infiniteQueryOptions(params, options)`.
 * Pair with {@link qraftShimWithInfinitePages} when `pages` may be set on `legacyOptions`.
 */
export function qraftShimSplitInfiniteQueryOptions<
  const T extends
    | {
        readonly parameters?: unknown;
        readonly queryKey?: unknown;
        readonly pages?: number;
      }
    | undefined,
>(
  legacyOptions?: T
): [
  parameters: ExtractLegacyQueryOptionsParams<T>,
  options: Omit<NonNullable<T>, 'parameters' | 'queryKey' | 'pages'>,
] {
  if (!legacyOptions) {
    return [undefined, {}] as never;
  }
  const { parameters, queryKey, pages: _pages, ...rest } = legacyOptions;
  return [queryKey ?? parameters, rest] as never;
}

/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Re-attaches `pages` from a legacy infinite fetch options variable onto the
 * object returned by `op.infiniteQueryOptions(...)`.
 */
export function qraftShimWithInfinitePages<
  TOptions extends Record<string, unknown>,
  TLegacy extends { readonly pages?: number } | undefined,
>(
  options: TOptions,
  legacyOptions?: TLegacy
): TOptions &
  (TLegacy extends { readonly pages: infer TPages }
    ? { pages: TPages }
    : TLegacy extends { readonly pages?: infer TPages }
      ? { pages?: TPages }
      : unknown) {
  if (legacyOptions?.pages === undefined) {
    return options as never;
  }
  return { ...options, pages: legacyOptions.pages } as never;
}
```

#### 3) `qraftShimQueryFilter` (for Variables/Spreads in `invalidateQueries`, `useIsFetching`, etc.)

```ts
/**
 * @deprecated Temporary migration shim generated by `@openapi-qraft/react` codemod.
 *
 * Replicates legacy `composeQueryFilters(op.schema, filters)` behavior for dynamic
 * filter variables where `infinite`, `parameters`, or `queryKey` cannot be statically split
 * into `op.queryFilter(...)` vs `op.infiniteQueryFilter(...)`.
 *
 * How to remove this shim:
 * Replace with `op.queryFilter(...)` or `op.infiniteQueryFilter(...)` and delete this helper.
 */
export function qraftShimQueryFilter<
  TSchema extends { readonly url: string; readonly method: string },
  TFilters extends
    | {
        readonly infinite?: boolean;
        readonly parameters?: Record<string, unknown>;
        readonly queryKey?: readonly unknown[];
      }
    | undefined,
>(
  schema: TSchema,
  filters?: TFilters
): Omit<NonNullable<TFilters>, 'infinite' | 'parameters' | 'queryKey'> & {
  queryKey: readonly unknown[];
} {
  if (!filters) {
    return { queryKey: [schema, {}] } as never;
  }
  const { infinite, parameters, queryKey, ...rest } = filters;
  if (queryKey !== undefined) {
    return { ...rest, queryKey } as never;
  }
  return {
    ...rest,
    queryKey: [{ ...schema, infinite: Boolean(infinite) }, parameters ?? {}],
  } as never;
}
```

> The `qraft-migration-shims.ts` file is completely self-contained with zero external imports, so it works regardless of how `@openapi-qraft/react` is imported or aliased.

---

## 7. What Is Reused from `@trpc/upgrade`

From [`trpc/trpc/packages/upgrade/src/lib/ast/codemod.ts`](https://github.com/trpc/trpc/blob/main/packages/upgrade/src/lib/ast/codemod.ts) (MIT license, preserving the copyright notice), a ~400-line AST utility layer is ported and adapted for Qraft:

- `ensureNamedImport` — adds and reuses named imports (`@tanstack/react-query`, `react`, shim file, context module, `queryClient` module) with shadowing checks, `import type`, `import * as`, aliases, and collision-free local name selection.
- `printSource` + `quoteOf` — preserves quote style and cleans up `recast` artifacts (`'use client';;` and blank lines between existing and newly inserted imports).
- `findHookScope`, `ensureDeclaredAtTop`, `declaresAtTop`, `bodyStatements` — locates the enclosing React component or hook (`Component`, `use*`, `memo`, `forwardRef`, `observer`) and safely injects `useQueryClient()` / `useContext(...)` (including expanding concise arrow functions `() => <JSX />` into `{ ...; return <JSX />; }`).
- `isShadowed`, `paramBindings`, `isValueReference`, `uniqueName`, `staticKeyName`, `addTodo` — protects against variable shadowing and inserts comments cleanly without duplication.

Not ported from `@trpc/upgrade`: `scanners.ts` (TypeScript Compiler API), `pkgmgr.ts` (package installation/removal), `provider.ts`, and tRPC-specific logic in `hooksToOptions.ts` (`useTRPC`, `useUtils`, `utils.client`, `[data, query]` tuple from `useSuspenseQuery`, `result.trpc`).

---

## 8. Testing Strategy

Testing follows a multi-layered approach combining `@trpc/upgrade`'s methodology with Qraft's infrastructure (`Vitest` + `@testing-library/react` + `msw` + `tsc`):

1. **AST Snapshot Tests (`packages/react-client-codemod`):**
   - Coverage of all transform groups and edge cases: `hooks`, `useQueries` / `useSuspenseQueries` (literals, spread, variables), `context-client` (`provider` and `apiOptions`, with and without `contextComment`), `pre-created` SPA clients (`export default` with arbitrary local name, relative paths + `importSpecifiers` path aliases, named exports, pre-created Context clients, false-positive prevention for identically named variables from other modules), `fetch` (including `pages` and `infiniteQuery`), `filters` (all `unscopedFilterMode` values, `infinite: true/false`, without `infinite`), `cache` (literals, `QueryKey`, variables via shim), `queryClient.inReact: 'import'`, `queryClient.passToHooks: true`, non-React `queryClient` + comments, 3 Proxy depth levels, destructuring, `?.` / `!`, shadowing, unmigrated methods (`--mark-unmigrated-todo`), and **idempotency** (re-running on already migrated code produces no changes).
   - Dedicated test suite for the migrated `migrate-to-v2-codemod` and `migrate-to-v2.6.0-codemod`.
2. **Runtime Equivalence (Before and After Codemod):**
   - The same `@testing-library/react` + `msw` scenario runs against both the original fixture component and the post-transform snapshot — verifying identical runtime behavior (queries, `skipToken`, `initialPageParam`, invalidations, optimistic updates via shims, `Context`).
3. **Typecheck Tests (`tsc --noEmit`):**
   - Typechecking all snapshots together with the generated `qraft-migration-shims.ts` and the generated fixture client.
   - Dedicated type test for the **shim removal workflow**: verifies that narrowing `input` in `qraftShimQueryParams` / `qraftShimInfiniteQueryParams` causes TypeScript to flag call sites passing `QueryKey` or `parameters` while letting valid ones pass.
4. **E2E Verification of Built `.cjs` Bundles (`packages/react-client`):**
   - Running `jscodeshift/src/Runner` (or a `jscodeshift` child process) directly on the built `dist/codemods/migrate-to-options-and-filters.cjs`, `dist/codemods/migrate-to-v2-codemod.cjs`, and `dist/codemods/migrate-to-v2.6.0-codemod.cjs`, including verifying lazy atomic generation of `qraft-migration-shims.ts` and the `--dry` flag.

---

## 9. Finalized Architectural Decisions

1. **Package and distribution:** private `packages/react-client-codemod`, bundled by Rollup into `packages/react-client/dist/codemods/*.cjs`; no new `dependencies` and no new `exports` entries on `@openapi-qraft/react`.
2. **Legacy v2 / v2.6.0 codemods:** moved into `packages/react-client-codemod`, bundled into the same `dist/codemods/` directory, with re-exports kept in `packages/react-client/src/` and documentation updated from raw GitHub URLs to `./node_modules/@openapi-qraft/react/dist/codemods/...`.
3. **Analysis without TypeScript Compiler API:** entry points are resolved from `redocly.yaml`, JSON config, CLI flags, pre-created client module descriptors (`clientModules` / `--client-modules` supporting `export default`, named exports, relative paths, and path aliases), and the per-file AST client detector.
4. **Unified `queryClient` + Context configuration:** supports `queryClient.inReact: 'hook' | 'import'`, `queryClient.passToHooks`, global import outside React with optional marker comment, as well as `contextQueryClient: 'provider' | 'apiOptions'` and `contextComment`.
5. **Unscoped filters:** `unscopedFilterMode` defaults to `'schema'` (`{ queryKey: [op.schema] }`), preserving the exact scope for both regular and infinite queries 1-to-1.
6. **Typed `@deprecated` shims:** structural tuple matching without depending on `AnyDataTag`, preserving `DataTag` and overloads (`...qraftShimSplitQueryOptions`), and supporting `input` narrowing for controlled manual or agent-assisted shim removal.
7. **Scope:** all 4 groups (`hooks`, `fetch`, `filters`, `cache`) are implemented in a single initiative; `getQueriesData`, `setQueriesData`, and `getMutationCache` are left unmigrated by default (optionally annotated with `TODO` via `--mark-unmigrated-todo`).
