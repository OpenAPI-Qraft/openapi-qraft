# Tree-Shaking Partial Factory Overload Wrappers Design

## Purpose

Refactor the generated partial factory wrapper output in
`@openapi-qraft/tree-shaking-plugin`.

The existing partial factory wrapper preserves runtime semantics, but its
TypeScript return type is too broad. A single union return type does not keep
the callback-specific client surface precise enough for generated partial
callback factories. The transform should instead emit full overload wrappers
that mirror the public `qraftAPIClient` and `qraftReactAPIClient` overload
model.

This is a refinement of the existing partial wrapper feature. The collector,
call-site rewrite rules, `factory.callbacks: 'partial'` config shape, and
runtime disambiguation behavior remain in place.

## Chosen Approach

Use full overload parity with `qraftAPIClient` and `qraftReactAPIClient`.

For each partial factory wrapper helper, the transform emits:

- a local callback factory function;
- a local callback return type alias;
- overload signatures for each supported options shape;
- one implementation signature with nullish-safe runtime disambiguation.

The generated declarations are synthetic implementation details and must not be
exported.

## Generated API Runtime Wrapper Shape

For wrappers that call `qraftAPIClient`, generate this type shape:

```ts
function createApiFilesDeleteFilesCallbacks() {
  return {
    getQueryKey,
    useMutation,
  } as const;
}

type CreateApiFilesDeleteFilesCallbacks = ReturnType<
  typeof createApiFilesDeleteFilesCallbacks
>;

function createApiFilesDeleteFilesClient(
  options: CreateAPIQueryClientOptions
): APIQueryClientServices<
  typeof deleteFiles,
  CreateApiFilesDeleteFilesCallbacks
>;
function createApiFilesDeleteFilesClient(
  options: CreateAPIBasicQueryClientOptions
): APIBasicQueryClientServices<
  typeof deleteFiles,
  CreateApiFilesDeleteFilesCallbacks
>;
function createApiFilesDeleteFilesClient(
  options: CreateAPIBasicClientOptions
): APIBasicClientServices<
  typeof deleteFiles,
  CreateApiFilesDeleteFilesCallbacks
>;
function createApiFilesDeleteFilesClient(
  callbacksOrOptions: {} | null | undefined
): APIUtilityClientServices<
  typeof deleteFiles,
  CreateApiFilesDeleteFilesCallbacks
>;
function createApiFilesDeleteFilesClient(
  callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined
):
  | APIQueryClientServices<typeof deleteFiles, CreateApiFilesDeleteFilesCallbacks>
  | APIBasicQueryClientServices<
      typeof deleteFiles,
      CreateApiFilesDeleteFilesCallbacks
    >
  | APIBasicClientServices<
      typeof deleteFiles,
      CreateApiFilesDeleteFilesCallbacks
    >
  | APIUtilityClientServices<
      typeof deleteFiles,
      CreateApiFilesDeleteFilesCallbacks
    > {
  return callbacksOrOptions && 'requestFn' in callbacksOrOptions
    ? qraftAPIClient(
        deleteFiles,
        createApiFilesDeleteFilesCallbacks(),
        callbacksOrOptions
      )
    : callbacksOrOptions && 'queryClient' in callbacksOrOptions
      ? qraftAPIClient(
          deleteFiles,
          createApiFilesDeleteFilesCallbacks(),
          callbacksOrOptions
        )
      : qraftAPIClient(deleteFiles, createApiFilesDeleteFilesCallbacks());
}
```

The fallback overload deliberately accepts `{} | null | undefined`. All three
values represent the same fallback path where the runtime call receives no
explicit options object.

## Generated React Runtime Wrapper Shape

For wrappers that call `qraftReactAPIClient` with a configured context, generate
this type shape:

```ts
function createApiFilesGetFileListCallbacks() {
  return {
    getQueryKey,
    useQuery,
  } as const;
}

type CreateApiFilesGetFileListCallbacks = ReturnType<
  typeof createApiFilesGetFileListCallbacks
>;

function createApiFilesGetFileListClient(
  options: CreateAPIQueryClientOptions
): APIQueryClientMethodsServices<
  typeof getFileList,
  CreateApiFilesGetFileListCallbacks
>;
function createApiFilesGetFileListClient(
  options: CreateAPIBasicQueryClientOptions
): APIBasicQueryClientMethodsServices<
  typeof getFileList,
  CreateApiFilesGetFileListCallbacks
>;
function createApiFilesGetFileListClient(
  options: CreateAPIBasicClientOptions
): APIBasicClientMethodsServices<
  typeof getFileList,
  CreateApiFilesGetFileListCallbacks
>;
function createApiFilesGetFileListClient(
  callbacksOrOptions: {} | null | undefined
): APIQueryClientHooksServices<
  typeof getFileList,
  CreateApiFilesGetFileListCallbacks
>;
function createApiFilesGetFileListClient(
  callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined
):
  | APIQueryClientMethodsServices<
      typeof getFileList,
      CreateApiFilesGetFileListCallbacks
    >
  | APIBasicQueryClientMethodsServices<
      typeof getFileList,
      CreateApiFilesGetFileListCallbacks
    >
  | APIBasicClientMethodsServices<
      typeof getFileList,
      CreateApiFilesGetFileListCallbacks
    >
  | APIQueryClientHooksServices<
      typeof getFileList,
      CreateApiFilesGetFileListCallbacks
    > {
  return callbacksOrOptions && 'requestFn' in callbacksOrOptions
    ? qraftReactAPIClient(
        getFileList,
        createApiFilesGetFileListCallbacks(),
        callbacksOrOptions
      )
    : callbacksOrOptions && 'queryClient' in callbacksOrOptions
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

The React fallback overload returns hook services because the fallback path uses
the configured React context.

## Transform Architecture

Keep the existing partial wrapper pipeline:

1. `factory.callbacks: 'partial'` marks a generated factory as ambiguous.
2. One-argument and two-argument generated factory calls store the first
   argument as `callbacksOrOptionsExpression`.
3. Named usages are rewritten to a synthetic operation wrapper client.
4. Inline usages call the same synthetic wrapper directly.
5. The second argument from a two-argument original factory call is not
   forwarded. The transform already emits a callback object containing only the
   callbacks needed by transformed usages.

Only wrapper emission changes.

`insertWrapperHelpers()` should append:

1. the callback factory function;
2. the callback return type alias;
3. the overload declarations and implementation declaration for the client
   wrapper.

`createWrapperReturnType()` should be replaced or split so overload branch
types are built directly from the operation local name and the callback type
alias. The implementation return type remains a union of the overload return
branches, but user call sites resolve through overload signatures.

## Type Imports And Name Safety

Extend the wrapper type import handling to cover the full overload surface.

Shared option imports:

- `CreateAPIClientOptions`;
- `CreateAPIQueryClientOptions`;
- `CreateAPIBasicQueryClientOptions`;
- `CreateAPIBasicClientOptions`.

API runtime service imports:

- `APIQueryClientServices`;
- `APIBasicQueryClientServices`;
- `APIBasicClientServices`;
- `APIUtilityClientServices`.

React runtime service imports:

- `APIQueryClientMethodsServices`;
- `APIBasicQueryClientMethodsServices`;
- `APIBasicClientMethodsServices`;
- `APIQueryClientHooksServices`.

Use the existing conflict-aware import local-name mechanism for every imported
type. The callback type alias name should also be unique. Derive it from the
callback factory function name, for example
`CreateApiFilesGetFileListCallbacks`, then reserve or suffix it through the
same program-level name safety path used for helper names.

## Edge Cases

Nullish wrapper inputs must stay safe. The generated implementation checks:

```ts
callbacksOrOptions && 'requestFn' in callbacksOrOptions
callbacksOrOptions && 'queryClient' in callbacksOrOptions
```

The unsafe form below must not be emitted:

```ts
'requestFn' in callbacksOrOptions
```

The callback object must preserve literal callback keys with `as const`, and
service generics must use the callback type alias rather than inline
`ReturnType<typeof createXCallbacks>`.

The runtime kind for mixed inline call sites remains per-call-site. This design
does not revisit the previous mixed inline runtime-kind fix.

## Testing

Update focused snapshots in
`packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
for:

- no-context partial factory wrappers;
- React-context partial factory wrappers;
- named one-argument partial factory calls;
- named two-argument partial factory calls;
- inline one-argument and two-argument partial factory calls;
- context import aliasing when the configured context name is already occupied;
- nullish fallback signatures and nullish-safe guards.

Add or update type-level verification through the existing generated fixture
path or a concrete type-test call site. The important regression target is the
union-collapse failure: a partial factory call such as
`createEmbeddedReactAPIClient({ getQueryKey, useIsFetching })` must expose the
selected callback surface while hiding callbacks that were not selected.

Required implementation verification:

- run the focused Vitest test for `create-api-client-fn.test.ts`;
- run the affected workspace typecheck;
- if generated React-client fixtures change, run the existing
  `packages/tree-shaking-plugin/bin.mjs --write` loop from
  `packages/react-client` and inspect the generated type-test output.

## Non-Goals

Do not change the public `factory.callbacks` config shape.

Do not infer the callback shape from generated factory source.

Do not change `qraftAPIClient` or `qraftReactAPIClient` runtime behavior.

Do not export generated wrapper helpers.

Do not manually fix generated fixture files as the durable implementation path.
