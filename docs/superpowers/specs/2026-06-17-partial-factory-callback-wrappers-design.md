# Tree-Shaking Partial Factory Callback Wrappers Design

## Purpose

Fix `@openapi-qraft/tree-shaking-plugin` handling for generated client
factories whose first runtime argument can be either callback overrides or
client options.

The motivating valid usage is a generated factory with a partial callback set:

```ts
const api = createEmbeddedReactAPIClient({
  getQueryKey,
  useIsFetching,
});

api.files.getFileList.getQueryKey();
api.files.getFileList.useIsFetching();
```

The current transform treats the first factory argument as options and emits a
direct optimized runtime client call:

```ts
const api_files_getFileList = qraftAPIClient(
  getFileList,
  {
    getQueryKey,
    useIsFetching,
  },
  {
    getQueryKey,
    useIsFetching,
  }
);
```

That is semantically wrong when the original argument is a callbacks object.
For partial generated factories the transform cannot reliably decide at build
time whether an arbitrary first argument is callbacks or options. It needs a
small runtime wrapper that preserves the generated factory's runtime
disambiguation behavior while still tree-shaking the operation and callback
set.

## Public API

Extend `ModuleExportTarget` with a callback-shape marker:

```ts
export type ModuleExportTarget = {
  exportName: string;
  moduleSpecifier: string;
  callbacks?: 'all' | 'partial' | 'none';
};
```

For `clientFactory.factory.callbacks`, the default is `all`. The field
describes the exported factory's generated callback shape, not the exact list
of callbacks:

- `all`: the first factory argument is treated as client options. Existing
  direct optimized output is preserved.
- `partial`: the first factory argument can be callbacks or options. Calls with
  one or two arguments use runtime wrappers.
- `none`: this wrapper path is not enabled. No-callback generated factories are
  outside this optimization case.

The normalized generated factory entrypoint should carry the callback shape and
include it in the entrypoint key so metadata and caches do not mix entrypoints
that have different runtime argument semantics.

The field is defined on `ModuleExportTarget` because the shape belongs to the
exported factory target. It is only used by generated factory tree-shaking in
this design.

## Collection And Rewrite Rules

For a partial generated factory, named calls with one or two arguments enter a
new ambiguous runtime-input mode:

```ts
const api = createAPIClient(firstArg);
const api = createAPIClient(firstArg, callbacks);
```

The collector stores a clone of `firstArg` as the expression passed to the
runtime wrapper. The second argument is deliberately not forwarded. In the
optimized output, the transform already emits a grouped callbacks object
containing only the callbacks needed by the used operation. Any imports or
variables used only by the original second argument can be left in place for
the compiler and downstream tree-shaking to remove.

Named usages still rewrite through a generated local operation client:

```ts
const api_files_getFileList = createApiFilesGetFileListClient(firstArg);

api_files_getFileList.getQueryKey();
```

Inline usages use the same wrapper directly at the call site:

```ts
createAPIClient(firstArg).files.getFileList.getQueryKey();
createAPIClient(firstArg, callbacks).files.getFileList.getQueryKey();
```

becomes:

```ts
createApiFilesGetFileListClient(firstArg).getQueryKey();
```

Zero-argument partial factory calls stay on the existing context or no-options
path. Factories whose callback shape is `all` keep the current behavior where
the first argument is an options expression.

## Generated Wrapper Shape

For each operation/scope group that needs runtime disambiguation, emit two
function declarations at the end of the file:

```ts
function createApiFilesGetFileListCallbacks() {
  return {
    getQueryKey,
    useIsFetching,
  };
}

function createApiFilesGetFileListClient(
  callbacksOrOptions: CreateAPIClientOptions | {}
):
  | APIQueryClientServices<
      typeof getFileList,
      ReturnType<typeof createApiFilesGetFileListCallbacks>
    >
  | APIUtilityClientServices<
      typeof getFileList,
      ReturnType<typeof createApiFilesGetFileListCallbacks>
    > {
  return 'requestFn' in callbacksOrOptions
    ? qraftAPIClient(
        getFileList,
        createApiFilesGetFileListCallbacks(),
        callbacksOrOptions
      )
    : 'queryClient' in callbacksOrOptions
      ? qraftAPIClient(
          getFileList,
          createApiFilesGetFileListCallbacks(),
          callbacksOrOptions
        )
      : qraftAPIClient(getFileList, createApiFilesGetFileListCallbacks());
}
```

Use function declarations so helpers are hoisted and can be referenced from
any transformed scope. The helpers are pure and can sit at the end of the file.

For generated factories with a configured React context, the wrapper fallback
uses the context:

```ts
function createApiFilesGetFileListClient(
  callbacksOrOptions: CreateAPIClientOptions | {}
):
  | APIQueryClientMethodsServices<
      typeof getFileList,
      ReturnType<typeof createApiFilesGetFileListCallbacks>
    >
  | APIQueryClientHooksServices<
      typeof getFileList,
      ReturnType<typeof createApiFilesGetFileListCallbacks>
    > {
  return 'requestFn' in callbacksOrOptions
    ? qraftReactAPIClient(
        getFileList,
        createApiFilesGetFileListCallbacks(),
        callbacksOrOptions
      )
    : 'queryClient' in callbacksOrOptions
      ? qraftReactAPIClient(
          getFileList,
          createApiFilesGetFileListCallbacks(),
          callbacksOrOptions
        )
      : qraftReactAPIClient(
          getFileList,
          createApiFilesGetFileListCallbacks(),
          InternalReactAPIClientContext
        );
}
```

The TypeScript return types are intentional. Standalone TypeScript-to-TypeScript
transforms should produce valid TypeScript output so the transformed code can
be inspected and type-checked as a diagnostic artifact.

Required type imports from `@openapi-qraft/react` are inserted only when a
wrapper is emitted:

- `CreateAPIClientOptions`;
- `APIQueryClientMethodsServices`;
- `APIQueryClientHooksServices`;
- `APIQueryClientServices`;
- `APIUtilityClientServices`.

Runtime imports, operation imports, context imports, and callback imports
should reuse the existing import insertion and local-name conflict handling.

## Helper Naming

Base wrapper helper names on the optimized local operation client name,
converted to camel case:

```ts
const api_files_getFileList = createApiFilesGetFileListClient(firstArg);
```

The paired callback helper uses the same stem:

```ts
function createApiFilesGetFileListCallbacks() {}
function createApiFilesGetFileListClient(callbacksOrOptions) {}
```

Names must go through the existing unique-name mechanism so local conflicts
receive deterministic suffixes. Inline usages should derive helper names from
the same operation client base name that the transform would use for named
optimized clients.

## Internal Implementation

Minimal internal changes:

1. Extend `ModuleExportTarget` in the public core types and internal transform
   types.
2. Normalize `factory.callbacks` for generated factory entrypoints with default
   `all`, store it on `GeneratedFactoryEntrypoint`, and include it in the
   generated factory entrypoint key.
3. In `state.ts`, classify generated factory calls as ambiguous when the
   normalized factory callback shape is `partial` and the call has one or two
   expression arguments.
4. Add a runtime-input variant that stores the cloned first argument expression
   for ambiguous callbacks-or-options calls.
5. In `mutate.ts`, generate or reuse wrapper helper pairs for ambiguous
   runtime input instead of emitting direct `qraftAPIClient` or
   `qraftReactAPIClient` calls.
6. Append wrapper function declarations at the end of the program body.
7. Extend import insertion so wrapper-specific type imports and runtime helper
   imports are emitted only when wrappers exist.

Existing `all` behavior and zero-argument context clients should remain
snapshot-compatible unless a test explicitly opts into
`factory.callbacks: 'partial'`.

## Testing

Update the core transform tests in
`packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
with focused snapshot coverage for:

- named partial factory call with one argument;
- named partial factory call with two arguments, proving the second callbacks
  argument is not forwarded;
- inline partial factory calls with one and two arguments;
- React-context partial factory wrapper fallback using `qraftReactAPIClient`
  with the configured context;
- no-context partial factory wrapper fallback using `qraftAPIClient` without
  options;
- default omitted `factory.callbacks` preserving current direct options output.

The required verification for this task is that the relevant unit and snapshot
tests are corrected and pass. A full standalone rewrite of the
`packages/react-client` codebase is not part of this implementation scope.

Source-map behavior should be covered by the existing focused source-map test
suite. The new wrapper helpers are generated code appended by the transform, so
they do not need to map back to an original user-authored range. Existing
source-map guarantees for rewritten user call sites should remain intact. If
wrapper insertion changes the source-map snapshots, update the focused
source-map assertions to document that generated helper functions are synthetic
while transformed user expressions still map sensibly to the input source.

## Follow-Up E2E Coverage

Bundler e2e coverage should be handled as a separate stage after the focused
core transform work lands. The likely quick-test location is:

```txt
/Users/radist/w/qraft-e2e/tree-shaking-bundlers
```

That path is only an implementation note for the follow-up stage. This design
does not require running those e2e tests while implementing the focused core
change.

## Non-Goals

Do not infer callback shape from generated factory source. The config should
make this explicit through `factory.callbacks`.

Do not store or require the exact partial callback list in the tree-shaking
plugin config. The generated factory's original TypeScript surface remains the
source of truth for user-facing type validation.

Do not remove original imports, variables, or callback objects that become
unused only because the second factory argument is dropped. Leave normal
compiler and bundler cleanup to downstream tooling.

Do not change pre-created client behavior in this design.
