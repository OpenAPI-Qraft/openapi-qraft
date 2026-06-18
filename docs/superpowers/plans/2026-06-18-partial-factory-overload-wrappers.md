# Partial Factory Overload Wrappers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor generated partial factory wrapper helpers so transformed TypeScript output uses overload signatures instead of broad union-only return types.

**Architecture:** Keep the existing `factory.callbacks: 'partial'` collection and call-site rewrite pipeline. Change only wrapper helper emission in `mutate.ts`: emit a const-preserving callback factory, a callback return type alias, overload signatures matching `qraftAPIClient` / `qraftReactAPIClient`, and the existing nullish-safe implementation body.

**Tech Stack:** TypeScript, Babel AST builders from `@babel/types`, Vitest inline snapshots, Yarn workspace scripts.

---

## File Structure

- Modify `packages/tree-shaking-plugin/src/lib/transform/types.ts`: add `callbacksTypeName` to `WrapperHelperDeclaration` so deduped helpers carry the generated callback alias name.
- Modify `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`: generate callback aliases, overload declarations, expanded wrapper return types, `as const` callback factory returns, and required type imports with conflict-safe local names.
- Modify `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`: update focused partial-wrapper snapshots and add one callback-alias collision snapshot.
- Inspect generated React client type-test output under `packages/react-client/src/tests/createAPIOperationClient.types-test.ts` after `bin.mjs --write` if that command changes the file. Do not manually edit generated fixture files as the durable fix.

## Task 1: Add Failing Snapshot Expectations

**Files:**
- Modify: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Locate partial wrapper snapshots**

Run:

```bash
rg -n "callbacks: 'partial'|createApi.*Client\\(|callbacksOrOptions" packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
```

Expected: output includes the partial generated factory tests around the current wrapper snapshots, including the context-aliasing case that emits `function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined)`.

- [ ] **Step 2: Update one React-context snapshot to the overload shape**

In the context-aliasing test snapshot, replace the old wrapper import block:

```ts
import { type CreateAPIClientOptions } from "@openapi-qraft/react";
import { type APIQueryClientServices } from "@openapi-qraft/react";
import { type APIUtilityClientServices } from "@openapi-qraft/react";
import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
```

with:

```ts
import { type CreateAPIClientOptions } from "@openapi-qraft/react";
import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
import { type APIBasicQueryClientMethodsServices } from "@openapi-qraft/react";
import { type APIBasicClientMethodsServices } from "@openapi-qraft/react";
import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
```

In the same snapshot, replace the old helper output:

```ts
function createApiPetsGetPetsCallbacks() {
  return {
    useQuery: _useQuery
  };
}
function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, ReturnType<typeof createApiPetsGetPetsCallbacks>> | APIQueryClientHooksServices<typeof getPets, ReturnType<typeof createApiPetsGetPetsCallbacks>> {
  return callbacksOrOptions && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : callbacksOrOptions && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), _APIClientContext);
}
```

with:

```ts
function createApiPetsGetPetsCallbacks() {
  return {
    useQuery: _useQuery
  } as const;
}
type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
  return callbacksOrOptions && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : callbacksOrOptions && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), _APIClientContext);
}
```

- [ ] **Step 3: Update one no-context/API snapshot to the overload shape**

In the no-context partial wrapper snapshot, replace the helper output with this shape, preserving that test's actual operation and callback names:

```ts
function createApiPetsGetPetsCallbacks() {
  return {
    getQueryKey
  } as const;
}
type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
  return callbacksOrOptions && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : callbacksOrOptions && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks());
}
```

Also add the no-context imports if they are not already expected in that snapshot:

```ts
import { type CreateAPIClientOptions } from "@openapi-qraft/react";
import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
import { type APIQueryClientServices } from "@openapi-qraft/react";
import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
import { type APIBasicClientServices } from "@openapi-qraft/react";
import { type APIUtilityClientServices } from "@openapi-qraft/react";
```

- [ ] **Step 4: Run the focused tests and verify they fail**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: FAIL. The diff should show that generated helpers still lack `as const`, callback type aliases, overload signatures, and the new imported option/service types.

## Task 2: Extend Wrapper Metadata And Type Imports

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`

- [ ] **Step 1: Add callback alias metadata**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, change `WrapperHelperDeclaration` to include `callbacksTypeName`:

```ts
export type WrapperHelperDeclaration = {
  key: string;
  runtimeKind: WrapperRuntimeKind;
  callbacksFunctionName: string;
  callbacksTypeName: string;
  clientFunctionName: string;
  operationLocalName: string;
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>;
  contextImportPath: string | null;
  contextImportName: string | null;
  contextLocalName: string | null;
};
```

- [ ] **Step 2: Add a local callback alias name helper**

In `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`, add this helper near `createProgramUniqueName(...)`:

```ts
function createCallbackTypeName(callbacksFunctionName: string) {
  return callbacksFunctionName
    .split(/[_\W]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
```

Expected mappings:

```ts
createCallbackTypeName('createApiPetsGetPetsCallbacks');
// "CreateApiPetsGetPetsCallbacks"

createCallbackTypeName('create_api_pets_getPets_callbacks');
// "CreateApiPetsGetPetsCallbacks"
```

- [ ] **Step 3: Add the callback alias when registering named wrapper helpers**

In `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`, find `registerWrapperHelperDeclaration(wrapperHelpers, {` inside `prepareWrapperHelperForUsage(...)`. Include the alias name:

```ts
registerWrapperHelperDeclaration(wrapperHelpers, {
  key: getWrapperHelperKey(usage),
  runtimeKind,
  callbacksFunctionName,
  callbacksTypeName: createCallbackTypeName(callbacksFunctionName),
  clientFunctionName,
  operationLocalName: usage.operationImport.localName,
  callbacks,
  contextImportPath,
  contextImportName,
  contextLocalName: null,
});
```

Use the exact property names already present in that object for `key`, `runtimeKind`, `callbacksFunctionName`, `clientFunctionName`, `operationLocalName`, `callbacks`, `contextImportPath`, and `contextImportName`; only add `callbacksTypeName: createCallbackTypeName(callbacksFunctionName)`.

- [ ] **Step 4: Add the callback alias when registering inline wrapper helpers**

In `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`, find the second `registerWrapperHelperDeclaration(wrapperHelpers, {` inside the inline callbacks-or-options path. Add the same property:

```ts
callbacksTypeName: createCallbackTypeName(callbacksFunctionName),
```

Place it next to `callbacksFunctionName` so both named and inline helper declarations carry the same alias metadata.

- [ ] **Step 5: Preserve callback alias metadata during dedupe**

In `registerWrapperHelperDeclaration(...)`, after the `contextLocalName` merge, add:

```ts
if (!existing.callbacksTypeName && wrapperHelper.callbacksTypeName) {
  existing.callbacksTypeName = wrapperHelper.callbacksTypeName;
}
```

Expected: TypeScript accepts this guard even though new declarations always provide the field; it keeps the merge logic symmetric with the other helper metadata.

- [ ] **Step 6: Expand `WrapperTypeLocalNames`**

Replace the local `WrapperTypeLocalNames` type in `mutate.ts` with:

```ts
type WrapperTypeLocalNames = {
  createAPIClientOptions: string;
  createAPIQueryClientOptions: string;
  createAPIBasicQueryClientOptions: string;
  createAPIBasicClientOptions: string;
  apiQueryClientServices: string;
  apiBasicQueryClientServices: string;
  apiBasicClientServices: string;
  apiUtilityClientServices: string;
  apiQueryClientMethodsServices: string | null;
  apiBasicQueryClientMethodsServices: string | null;
  apiBasicClientMethodsServices: string | null;
  apiQueryClientHooksServices: string | null;
};
```

- [ ] **Step 7: Expand fallback type local names**

In `getWrapperTypeLocalNames(...)`, update the no-program-scope return value to include all fields:

```ts
return {
  createAPIClientOptions: 'CreateAPIClientOptions',
  createAPIQueryClientOptions: 'CreateAPIQueryClientOptions',
  createAPIBasicQueryClientOptions: 'CreateAPIBasicQueryClientOptions',
  createAPIBasicClientOptions: 'CreateAPIBasicClientOptions',
  apiQueryClientServices: 'APIQueryClientServices',
  apiBasicQueryClientServices: 'APIBasicQueryClientServices',
  apiBasicClientServices: 'APIBasicClientServices',
  apiUtilityClientServices: 'APIUtilityClientServices',
  apiQueryClientMethodsServices: 'APIQueryClientMethodsServices',
  apiBasicQueryClientMethodsServices: 'APIBasicQueryClientMethodsServices',
  apiBasicClientMethodsServices: 'APIBasicClientMethodsServices',
  apiQueryClientHooksServices: 'APIQueryClientHooksServices',
};
```

- [ ] **Step 8: Reserve all shared option and API service imports**

In the main `return { ... }` of `getWrapperTypeLocalNames(...)`, add conflict-safe entries for:

```ts
createAPIQueryClientOptions: getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source: '@openapi-qraft/react',
  importedName: 'CreateAPIQueryClientOptions',
  preferredLocalName: 'CreateAPIQueryClientOptions',
  importKind: 'type',
}),
createAPIBasicQueryClientOptions: getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source: '@openapi-qraft/react',
  importedName: 'CreateAPIBasicQueryClientOptions',
  preferredLocalName: 'CreateAPIBasicQueryClientOptions',
  importKind: 'type',
}),
createAPIBasicClientOptions: getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source: '@openapi-qraft/react',
  importedName: 'CreateAPIBasicClientOptions',
  preferredLocalName: 'CreateAPIBasicClientOptions',
  importKind: 'type',
}),
apiBasicQueryClientServices: getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source: '@openapi-qraft/react',
  importedName: 'APIBasicQueryClientServices',
  preferredLocalName: 'APIBasicQueryClientServices',
  importKind: 'type',
}),
apiBasicClientServices: getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source: '@openapi-qraft/react',
  importedName: 'APIBasicClientServices',
  preferredLocalName: 'APIBasicClientServices',
  importKind: 'type',
}),
```

Keep the existing `createAPIClientOptions`, `apiQueryClientServices`, and `apiUtilityClientServices` entries.

- [ ] **Step 9: Reserve React-only service imports**

Still inside `getWrapperTypeLocalNames(...)`, add React-only entries guarded by `hasReactWrappers`:

```ts
apiBasicQueryClientMethodsServices: hasReactWrappers
  ? getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIBasicQueryClientMethodsServices',
      preferredLocalName: 'APIBasicQueryClientMethodsServices',
      importKind: 'type',
    })
  : null,
apiBasicClientMethodsServices: hasReactWrappers
  ? getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIBasicClientMethodsServices',
      preferredLocalName: 'APIBasicClientMethodsServices',
      importKind: 'type',
    })
  : null,
```

Keep the existing `apiQueryClientMethodsServices` and `apiQueryClientHooksServices` entries.

- [ ] **Step 10: Insert the expanded type imports**

In `insertImports(...)`, inside `if (wrapperHelpers.length > 0)`, add shared option and API service imports:

```ts
addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'CreateAPIQueryClientOptions', wrapperTypeLocalNames.createAPIQueryClientOptions, 'type');
addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'CreateAPIBasicQueryClientOptions', wrapperTypeLocalNames.createAPIBasicQueryClientOptions, 'type');
addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'CreateAPIBasicClientOptions', wrapperTypeLocalNames.createAPIBasicClientOptions, 'type');
addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIBasicQueryClientServices', wrapperTypeLocalNames.apiBasicQueryClientServices, 'type');
addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIBasicClientServices', wrapperTypeLocalNames.apiBasicClientServices, 'type');
```

Leave the existing imports for `CreateAPIClientOptions`, `APIQueryClientServices`, and `APIUtilityClientServices`.

- [ ] **Step 11: Insert the expanded React-only type imports**

Replace the current React wrapper import guard with a guard that also checks the two new React fields:

```ts
if (
  wrapperHelpers.some((wrapperHelper) => wrapperHelper.runtimeKind === 'react') &&
  wrapperTypeLocalNames.apiQueryClientMethodsServices &&
  wrapperTypeLocalNames.apiBasicQueryClientMethodsServices &&
  wrapperTypeLocalNames.apiBasicClientMethodsServices &&
  wrapperTypeLocalNames.apiQueryClientHooksServices
) {
  addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIQueryClientMethodsServices', wrapperTypeLocalNames.apiQueryClientMethodsServices, 'type');
  addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIBasicQueryClientMethodsServices', wrapperTypeLocalNames.apiBasicQueryClientMethodsServices, 'type');
  addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIBasicClientMethodsServices', wrapperTypeLocalNames.apiBasicClientMethodsServices, 'type');
  addNamedImportDeclaration(declarations, imported, '@openapi-qraft/react', 'APIQueryClientHooksServices', wrapperTypeLocalNames.apiQueryClientHooksServices, 'type');
}
```

- [ ] **Step 12: Run typecheck and expect implementation errors**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin typecheck
```

Expected: FAIL until the next task updates all wrapper helper creation sites and return type builders. If it passes here, continue; this step mainly catches missed `WrapperTypeLocalNames` fields.

## Task 3: Emit Callback Type Aliases And Overload Signatures

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`

- [ ] **Step 1: Make callback factories return `as const`**

In `createCallbacksFunctionDeclaration(...)`, wrap the returned object expression in `as const`:

```ts
const callbacksObject = t.objectExpression(
  wrapperHelper.callbacks.map((callback) =>
    t.objectProperty(
      t.identifier(callback.callbackName),
      t.identifier(callback.callbackLocalName),
      false,
      true
    )
  )
);

return t.functionDeclaration(
  t.identifier(wrapperHelper.callbacksFunctionName),
  [],
  t.blockStatement([
    t.returnStatement(
      t.tsAsExpression(
        callbacksObject,
        t.tsTypeReference(t.identifier('const'))
      )
    ),
  ])
);
```

Expected generated output:

```ts
function createApiPetsGetPetsCallbacks() {
  return {
    useQuery: _useQuery
  } as const;
}
```

- [ ] **Step 2: Add a callback type alias builder**

Below `createCallbacksFunctionDeclaration(...)`, add:

```ts
function createCallbacksTypeAliasDeclaration(
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeAliasDeclaration(
    t.identifier(wrapperHelper.callbacksTypeName),
    null,
    t.tsTypeReference(
      t.identifier('ReturnType'),
      t.tsTypeParameterInstantiation([
        t.tsTypeQuery(t.identifier(wrapperHelper.callbacksFunctionName)),
      ])
    )
  );
}
```

Expected generated output:

```ts
type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
```

- [ ] **Step 3: Append callback aliases before client declarations**

Change `insertWrapperHelpers(...)` so every helper emits three declaration groups:

```ts
const declarations = dedupeWrapperHelpers(wrapperHelpers).flatMap(
  (wrapperHelper) => [
    createCallbacksFunctionDeclaration(wrapperHelper),
    createCallbacksTypeAliasDeclaration(wrapperHelper),
    ...createClientFunctionDeclarations(
      wrapperHelper,
      wrapperTypeLocalNames,
      runtimeLocalNames
    ),
  ]
);
```

Rename `createClientFunctionDeclaration(...)` to `createClientFunctionDeclarations(...)` and make it return `t.FunctionDeclaration[]`.

- [ ] **Step 4: Add reusable type builders**

Replace `createWrapperReturnType(...)` with these helpers:

```ts
function createServiceReturnType(
  serviceTypeName: string,
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeReference(
    t.identifier(serviceTypeName),
    t.tsTypeParameterInstantiation([
      t.tsTypeQuery(t.identifier(wrapperHelper.operationLocalName)),
      t.tsTypeReference(t.identifier(wrapperHelper.callbacksTypeName)),
    ])
  );
}

function createApiWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiUtilityClientServices,
      wrapperHelper
    ),
  ];
}

function createReactWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  if (
    !wrapperTypeLocalNames.apiQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicClientMethodsServices ||
    !wrapperTypeLocalNames.apiQueryClientHooksServices
  ) {
    return [];
  }

  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientHooksServices,
      wrapperHelper
    ),
  ];
}

function createWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  return wrapperHelper.runtimeKind === 'react'
    ? createReactWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames)
    : createApiWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames);
}
```

- [ ] **Step 5: Add option parameter builders**

Add these helpers near the return type builders:

```ts
function createTypedParameter(name: string, typeName: string) {
  const parameter = t.identifier(name);
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsTypeReference(t.identifier(typeName))
  );
  return parameter;
}

function createFallbackParameter() {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}

function createImplementationParameter(wrapperTypeLocalNames: WrapperTypeLocalNames) {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeReference(t.identifier(wrapperTypeLocalNames.createAPIClientOptions)),
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}
```

- [ ] **Step 6: Add an overload declaration builder**

Add:

```ts
function createClientFunctionOverloadDeclaration(
  wrapperHelper: WrapperHelperDeclaration,
  parameter: t.Identifier,
  returnType: t.TSType
) {
  const declaration = t.functionDeclaration(
    t.identifier(wrapperHelper.clientFunctionName),
    [parameter],
    null
  );
  declaration.returnType = t.tsTypeAnnotation(returnType);
  return declaration;
}
```

Expected generated output:

```ts
function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
```

- [ ] **Step 7: Create overload declarations before the implementation**

At the start of `createClientFunctionDeclarations(...)`, compute return types:

```ts
const returnTypes = createWrapperReturnTypes(
  wrapperHelper,
  wrapperTypeLocalNames
);
const [
  queryClientReturnType,
  basicQueryClientReturnType,
  basicClientReturnType,
  fallbackReturnType,
] = returnTypes;
```

Then create overload declarations:

```ts
const overloadDeclarations = [
  createClientFunctionOverloadDeclaration(
    wrapperHelper,
    createTypedParameter(
      'options',
      wrapperTypeLocalNames.createAPIQueryClientOptions
    ),
    queryClientReturnType
  ),
  createClientFunctionOverloadDeclaration(
    wrapperHelper,
    createTypedParameter(
      'options',
      wrapperTypeLocalNames.createAPIBasicQueryClientOptions
    ),
    basicQueryClientReturnType
  ),
  createClientFunctionOverloadDeclaration(
    wrapperHelper,
    createTypedParameter(
      'options',
      wrapperTypeLocalNames.createAPIBasicClientOptions
    ),
    basicClientReturnType
  ),
  createClientFunctionOverloadDeclaration(
    wrapperHelper,
    createFallbackParameter(),
    fallbackReturnType
  ),
];
```

If `returnTypes.length !== 4`, return an empty array to avoid generating invalid declarations:

```ts
if (returnTypes.length !== 4) return [];
```

- [ ] **Step 8: Keep the implementation body and use the union of overload returns**

Inside `createClientFunctionDeclarations(...)`, keep the existing conditional implementation body. Change the parameter creation to:

```ts
const callbacksOrOptionsIdentifier =
  createImplementationParameter(wrapperTypeLocalNames);
```

Set the implementation return type with:

```ts
declaration.returnType = t.tsTypeAnnotation(t.tsUnionType(returnTypes));
```

Return overloads plus implementation:

```ts
return [...overloadDeclarations, declaration];
```

- [ ] **Step 9: Run focused tests and inspect snapshot diffs**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: FAIL only if snapshot ordering, formatting, or missing imports still differ. There should be no transform crash.

## Task 4: Make Alias Names Conflict-Safe

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Add a collision snapshot test**

Add this test near the other partial wrapper conflict tests:

```ts
it('aliases wrapper callback type names when the preferred alias is already occupied', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

type CreateApiPetsGetPetsCallbacks = { occupied: true };

const callbacksOrOptions = { getQueryKey };
const api = createAPIClient(callbacksOrOptions);

export function App() {
  return api.pets.getPets.getQueryKey();
}
`,
    sourceFile,
    {
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
            callbacks: 'partial',
          },
        },
      ],
    }
  );

  expect(result?.code).toContain(
    'type CreateApiPetsGetPetsCallbacks2 = ReturnType<typeof createApiPetsGetPetsCallbacks>'
  );
  expect(result?.code).toContain(
    'APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks2>'
  );
});
```

- [ ] **Step 2: Run the collision test and verify it fails**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "aliases wrapper callback type names"
```

Expected: FAIL because `callbacksTypeName` is only derived from `createCallbackTypeName(...)` and is not yet reserved against existing bindings.

- [ ] **Step 3: Resolve callback alias local names after helper collection**

Add this function near `resolveWrapperContextLocalNames(...)`:

```ts
function resolveWrapperCallbacksTypeNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[]
) {
  const programScope = getProgramScope(ast);
  if (!programScope) return;

  const fileBindingNames = getAllBindingNames(ast);
  const reservedNames = new Set([
    ...fileBindingNames,
    ...wrapperHelpers.map((wrapperHelper) => wrapperHelper.callbacksFunctionName),
    ...wrapperHelpers.map((wrapperHelper) => wrapperHelper.clientFunctionName),
  ]);

  for (const wrapperHelper of dedupeWrapperHelpers(wrapperHelpers)) {
    wrapperHelper.callbacksTypeName = createProgramUniqueName(
      programScope,
      wrapperHelper.callbacksTypeName,
      fileBindingNames,
      reservedNames
    );
    reservedNames.add(wrapperHelper.callbacksTypeName);
  }
}
```

This reuses the existing local `createProgramUniqueName(...)` helper in `mutate.ts`. The important behavior is: start from `wrapperHelper.callbacksTypeName`, avoid all program bindings and helper function names, then reserve each generated alias for later helpers.

- [ ] **Step 4: Call alias resolution before imports and helper insertion**

In `applyTransformMutations(...)`, after `resolveWrapperContextLocalNames(state.ast, wrapperHelpers);`, add:

```ts
resolveWrapperCallbacksTypeNames(state.ast, wrapperHelpers);
```

Keep this before `insertWrapperHelpers(...)`, because the emitted type alias and overload generics must use the final alias name.

- [ ] **Step 5: Run the collision test again**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "aliases wrapper callback type names"
```

Expected: PASS.

## Task 5: Finish Snapshot Updates

**Files:**
- Modify: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Run all focused create-api-client tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: FAIL only from inline snapshot mismatches.

- [ ] **Step 2: Update inline snapshots with Vitest**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -u
```

Expected: PASS and inline snapshots now include:

```ts
} as const;
type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): ...
function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): ...
function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): ...
```

- [ ] **Step 3: Check snapshots for forbidden output**

Run:

```bash
rg -n "ReturnType<typeof createApi|return \"requestFn\" in callbacksOrOptions|export function createApi" packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
```

Expected: no matches for generated helper output. If the search matches user-authored fixture input rather than expected generated output, inspect the line before changing anything.

- [ ] **Step 4: Check snapshots for required nullish guards**

Run:

```bash
rg -n "callbacksOrOptions && \"requestFn\" in callbacksOrOptions|callbacksOrOptions && \"queryClient\" in callbacksOrOptions" packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
```

Expected: matches in partial wrapper snapshots.

## Task 6: Typecheck And Generated Fixture Verification

**Files:**
- Inspect: `packages/react-client/src/tests/createAPIOperationClient.types-test.ts`
- Inspect: `packages/react-client/src/tests/fixtures/files-api/**`

- [ ] **Step 1: Run tree-shaking plugin typecheck**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin typecheck
```

Expected: PASS.

- [ ] **Step 2: Run the focused transform test again**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: PASS.

- [ ] **Step 3: Run the tree-shaking write loop from the React client package**

Run:

```bash
cd packages/react-client
../../packages/tree-shaking-plugin/bin.mjs --write
```

Expected: command completes with `0 failed`. It may report one changed generated type-test file.

- [ ] **Step 4: Inspect generated partial factory type-test output**

Run:

```bash
rg -n "createEmbeddedReactAPIClient\\(|generatedEmbeddedCustomContextApi|getQueryKey\\(\\)|useIsFetching\\(\\)|useQuery\\(" packages/react-client/src/tests/createAPIOperationClient.types-test.ts
```

Expected: the generated type-test call site still checks the concrete partial surface. In particular, the `createEmbeddedReactAPIClient({ getQueryKey, useIsFetching })`-style call should expose selected callbacks and should not expose unrelated callbacks such as `useQuery` unless that call site selected them.

- [ ] **Step 5: Run React client typecheck if generated files changed**

Run:

```bash
corepack yarn workspace @openapi-qraft/react typecheck
```

Expected: PASS. If it fails with callback surface errors, inspect the generated wrapper overload return types before changing tests.

## Task 7: Final Review And Commit

**Files:**
- Review: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Review: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
- Review: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
- Review: generated React-client files changed by `bin.mjs --write`

- [ ] **Step 1: Review the implementation diff**

Run:

```bash
git diff -- packages/tree-shaking-plugin/src/lib/transform/types.ts packages/tree-shaking-plugin/src/lib/transform/mutate.ts packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts packages/react-client/src/tests/createAPIOperationClient.types-test.ts
```

Expected: diff shows only overload wrapper refactor, focused snapshots, and any generated type-test updates. It should not change `factory.callbacks` normalization or runtime collection rules.

- [ ] **Step 2: Check worktree status**

Run:

```bash
git status --short
```

Expected: includes only intentional files. If `packages/react-client/src/tests/fixtures/prmt.md` is still present from the pre-existing local draft, leave it as-is and do not include it in this task's commit unless the user explicitly asks.

- [ ] **Step 3: Commit the implementation**

Run:

```bash
git add packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/mutate.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts \
  packages/react-client/src/tests/createAPIOperationClient.types-test.ts
git commit -m "fix: generate overload partial factory wrappers"
```

Expected: commit succeeds. If `packages/react-client/src/tests/createAPIOperationClient.types-test.ts` did not change, omit it from `git add`.
