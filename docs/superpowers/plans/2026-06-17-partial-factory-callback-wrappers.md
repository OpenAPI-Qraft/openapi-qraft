# Partial Factory Callback Wrappers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add tree-shaking support for partial generated factories whose first argument can be callbacks or client options.

**Architecture:** The config exposes callback shape on `ModuleExportTarget.callbacks`, normalization stores that shape on generated factory entrypoints, and state collection marks partial one/two-argument factory calls as ambiguous. Mutation emits per-operation hoisted TypeScript wrapper functions that decide at runtime whether the first argument is options or callbacks while preserving the optimized operation/callback set.

**Tech Stack:** TypeScript, Babel AST (`@babel/types`, `@babel/traverse`), Vitest snapshots, Yarn workspace scripts.

---

## File Structure

- Modify `packages/tree-shaking-plugin/src/core.ts`: public `ModuleExportTarget` type gains `callbacks?: 'all' | 'partial' | 'none'`.
- Modify `packages/tree-shaking-plugin/src/lib/transform/types.ts`: internal target and generated entrypoint types gain the same normalized callback shape plus wrapper bookkeeping types.
- Modify `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`: normalize `factory.callbacks`, default it to `all`, and include it in generated factory keys.
- Modify `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`: cover default and explicit callback shape normalization/key behavior.
- Modify `packages/tree-shaking-plugin/src/lib/transform/state.ts`: classify partial generated factory calls with one or two expression arguments as callbacks-or-options runtime input.
- Modify `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`: generate wrapper helper functions, use wrappers for named and inline ambiguous calls, and insert required runtime/type imports.
- Modify `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`: add focused transform snapshots for named/inline, one/two arg, context/no-context, and default `all` behavior.

## Task 1: Normalize Factory Callback Shape

**Files:**
- Modify: `packages/tree-shaking-plugin/src/core.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`
- Test: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`

- [ ] **Step 1: Write failing normalization tests**

Add these tests to `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts` near the other generated factory normalization tests:

```ts
it('defaults generated factory callback shape to all', () => {
  const [entrypoint] = normalizeEntrypoints({
    entrypoints: [
      {
        kind: 'clientFactory',
        factory: {
          exportName: 'createAPIClient',
          moduleSpecifier: './api',
        },
      },
    ],
  });

  expect(entrypoint).toMatchObject({
    kind: 'generatedFactory',
    factoryCallbacks: 'all',
  });
});

it('preserves explicit generated factory callback shape in the entrypoint key', () => {
  const [allEntrypoint] = normalizeEntrypoints({
    entrypoints: [
      {
        kind: 'clientFactory',
        factory: {
          exportName: 'createAPIClient',
          moduleSpecifier: './api',
          callbacks: 'all',
        },
      },
    ],
  });
  const [partialEntrypoint] = normalizeEntrypoints({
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
  });

  expect(partialEntrypoint).toMatchObject({
    kind: 'generatedFactory',
    factoryCallbacks: 'partial',
  });
  expect(partialEntrypoint?.key).not.toBe(allEntrypoint?.key);
});
```

- [ ] **Step 2: Run the failing normalization tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/lib/transform/entrypoints.test.ts
```

Expected: FAIL because `callbacks` is not in `ModuleExportTarget` and/or `factoryCallbacks` is not present on normalized generated factory entrypoints.

- [ ] **Step 3: Add the public and internal callback shape types**

In `packages/tree-shaking-plugin/src/core.ts`, add the callback shape type and extend `ModuleExportTarget`:

```ts
export type FactoryCallbacksShape = 'all' | 'partial' | 'none';

export type ModuleExportTarget = {
  exportName: string;
  moduleSpecifier: string;
  callbacks?: FactoryCallbacksShape;
};
```

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, mirror the same shape:

```ts
export type FactoryCallbacksShape = 'all' | 'partial' | 'none';

export type ModuleExportTarget = {
  exportName: string;
  moduleSpecifier: string;
  callbacks?: FactoryCallbacksShape;
};
```

Also extend `GeneratedFactoryEntrypoint` in `types.ts`:

```ts
export type GeneratedFactoryEntrypoint = {
  kind: 'generatedFactory';
  key: string;
  factory: ImportTarget;
  services: ServicesConfig;
  reactContext: ReactContextConfig | null;
  factoryCallbacks: FactoryCallbacksShape;
};
```

- [ ] **Step 4: Normalize `factory.callbacks` in generated factory entrypoints**

In `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`, import `FactoryCallbacksShape` and add a default:

```ts
import type {
  ClientEntrypoint,
  FactoryCallbacksShape,
  OptionsFactoryTarget,
  QraftClientFactoryEntrypointConfig,
  QraftPrecreatedClientEntrypointConfig,
  QraftTreeShakeOptions,
  ReactContextTarget,
  ServicesTarget,
} from './types.js';

const DEFAULT_FACTORY_CALLBACKS: FactoryCallbacksShape = 'all';
```

Update `normalizeClientFactoryEntrypoint`:

```ts
function normalizeClientFactoryEntrypoint(
  config: QraftClientFactoryEntrypointConfig
): ClientEntrypoint {
  const services = normalizeServices(
    config.factory.moduleSpecifier,
    config.services
  );
  const reactContext = normalizeReactContext(
    config.factory.moduleSpecifier,
    config.reactContext
  );
  const factoryCallbacks = config.factory.callbacks ?? DEFAULT_FACTORY_CALLBACKS;

  return {
    kind: 'generatedFactory',
    key: composeGeneratedFactoryEntrypointKey(
      config.factory.exportName,
      config.factory.moduleSpecifier,
      services.moduleSpecifierBase,
      services.directory,
      services.fileNamePostfix,
      services.importExtension,
      reactContext?.moduleSpecifier ?? '',
      reactContext?.importExtension ?? DEFAULT_IMPORT_EXTENSION,
      factoryCallbacks
    ),
    factory: config.factory,
    services,
    reactContext,
    factoryCallbacks,
  };
}
```

Update `composeGeneratedFactoryEntrypointKey`:

```ts
function composeGeneratedFactoryEntrypointKey(
  exportName: string,
  moduleSpecifier: string,
  servicesModuleSpecifierBase: string,
  servicesDirectory: string,
  servicesFileNamePostfix: string,
  servicesImportExtension: string,
  contextModuleSpecifier: string,
  contextImportExtension: string,
  factoryCallbacks: FactoryCallbacksShape
) {
  return composeEntrypointKey([
    'generatedFactory',
    exportName,
    moduleSpecifier,
    servicesModuleSpecifierBase,
    servicesDirectory,
    servicesFileNamePostfix,
    servicesImportExtension,
    contextModuleSpecifier,
    contextImportExtension,
    factoryCallbacks,
  ]);
}
```

- [ ] **Step 5: Verify normalization tests pass**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/lib/transform/entrypoints.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit Task 1**

```bash
git add packages/tree-shaking-plugin/src/core.ts \
  packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts \
  packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts
git commit -m "feat: track generated factory callback shape"
```

## Task 2: Collect Ambiguous Partial Factory Calls

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Write a failing state-level test for partial one-arg calls**

Add this test to `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts` near `collects named and inline usages in one transform state`:

```ts
it('collects one-arg partial generated factory calls as callbacks-or-options input', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');
  const fixtureModuleAccess = createFixtureModuleAccess(fixture);

  const state = await createTransformState(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { getQueryKey };
const api = createAPIClient(callbacksOrOptions);

api.pets.getPets.getQueryKey();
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
    },
    fixtureModuleAccess
  );

  expect(state.clients).toHaveLength(1);
  expect(state.clients[0]?.runtimeInput).toMatchObject({
    kind: 'callbacksOrOptionsExpression',
  });
  expect(state.namedUsages).toHaveLength(1);
});
```

- [ ] **Step 2: Write a failing state-level test for partial two-arg calls**

Add this test in the same file:

```ts
it('collects two-arg partial generated factory calls and stores only the first runtime argument', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');
  const fixtureModuleAccess = createFixtureModuleAccess(fixture);

  const state = await createTransformState(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { queryClient: {} };
const callbacks = { getQueryKey };
const api = createAPIClient(callbacksOrOptions, callbacks);

api.pets.getPets.getQueryKey();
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
    },
    fixtureModuleAccess
  );

  expect(state.clients).toHaveLength(1);
  expect(state.clients[0]?.runtimeInput).toMatchObject({
    kind: 'callbacksOrOptionsExpression',
  });
  expect(state.clients[0]?.mode).toMatchObject({
    type: 'callbacksOrOptions',
  });
});
```

- [ ] **Step 3: Run the failing collection tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "partial generated factory calls"
```

Expected: FAIL because one-arg calls are still `optionsExpression` and two-arg generated factory calls are unsupported.

- [ ] **Step 4: Add the runtime input and client mode variants**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, extend `RuntimeInput`:

```ts
export type RuntimeInput =
  | { kind: 'none' }
  | { kind: 'context'; context: ReactContextConfig }
  | { kind: 'optionsExpression'; expression: t.Expression }
  | { kind: 'callbacksOrOptionsExpression'; expression: t.Expression }
  | { kind: 'optionsFactoryCall'; target: ImportTarget };
```

Extend `ClientBinding.mode`:

```ts
  mode:
    | { type: 'context' }
    | { type: 'options'; optionsExpression: t.Expression }
    | { type: 'callbacksOrOptions'; callbacksOrOptionsExpression: t.Expression }
    | {
        type: 'precreated';
        optionsImportPath: string;
        optionsExportName: string;
      };
```

- [ ] **Step 5: Support one and two expression arguments for entrypoint usage detection**

In `packages/tree-shaking-plugin/src/lib/transform/state.ts`, update `isSupportedFactoryCallArity`:

```ts
function isSupportedFactoryCallArity(call: t.CallExpression) {
  if (call.arguments.length === 0) return true;
  if (call.arguments.length === 1) return isExpression(call.arguments[0]);
  return (
    call.arguments.length === 2 &&
    isExpression(call.arguments[0]) &&
    isExpression(call.arguments[1])
  );
}
```

- [ ] **Step 6: Classify partial generated factory calls as callbacks-or-options**

In the `VariableDeclarator` visitor in `state.ts`, replace the existing one-argument-only branch:

```ts
      if (args.length === 1 && isExpression(args[0])) {
        const runtimeInput = {
          kind: 'optionsExpression' as const,
          expression: t.cloneNode(args[0], true),
        };
        const mode = {
          type: 'options',
          optionsExpression: t.cloneNode(args[0], true),
        } as const;
        clients.push({
          name: variablePath.node.id.name,
          clientSourceKey: getClientSourceKey(
            createImportPath,
            createImport.entrypoint.key,
            mode
          ),
          createImportPath,
          createImportLoadId: createImport.factoryLoadId,
          entrypointKey: createImport.entrypoint.key,
          entrypoint: createImport.entrypoint,
          bindingNode: variablePath.node.id,
          declarationScope: variablePath.parentPath.scope,
          runtimeInput,
          localInitPath: variablePath,
          mode,
        });
      }
```

with:

```ts
      if (
        args.length >= 1 &&
        args.length <= 2 &&
        isExpression(args[0]) &&
        (args.length === 1 || isExpression(args[1]))
      ) {
        const firstArg = args[0];
        const isPartialCallbacksFactory =
          createImport.entrypoint.factoryCallbacks === 'partial';
        const runtimeInput = isPartialCallbacksFactory
          ? {
              kind: 'callbacksOrOptionsExpression' as const,
              expression: t.cloneNode(firstArg, true),
            }
          : {
              kind: 'optionsExpression' as const,
              expression: t.cloneNode(firstArg, true),
            };
        const mode = isPartialCallbacksFactory
          ? {
              type: 'callbacksOrOptions' as const,
              callbacksOrOptionsExpression: t.cloneNode(firstArg, true),
            }
          : {
              type: 'options' as const,
              optionsExpression: t.cloneNode(firstArg, true),
            };
        clients.push({
          name: variablePath.node.id.name,
          clientSourceKey: getClientSourceKey(
            createImportPath,
            createImport.entrypoint.key,
            mode
          ),
          createImportPath,
          createImportLoadId: createImport.factoryLoadId,
          entrypointKey: createImport.entrypoint.key,
          entrypoint: createImport.entrypoint,
          bindingNode: variablePath.node.id,
          declarationScope: variablePath.parentPath.scope,
          runtimeInput,
          localInitPath: variablePath,
          mode,
        });
      }
```

- [ ] **Step 7: Update inline matching to allow partial two-arg factory roots**

In `matchInlineClientCall` in `state.ts`, replace the final one-argument branch:

```ts
  if (root.arguments.length !== 1) return null;
  if (!isExpression(root.arguments[0])) return null;
```

with:

```ts
  if (root.arguments.length === 1 && isExpression(root.arguments[0])) {
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: t.cloneNode(root.arguments[0], true),
      serviceName,
      operationName,
      callbackName,
    };
  }

  if (
    root.arguments.length === 2 &&
    createImport.entrypoint.factoryCallbacks === 'partial' &&
    isExpression(root.arguments[0]) &&
    isExpression(root.arguments[1])
  ) {
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: t.cloneNode(root.arguments[0], true),
      serviceName,
      operationName,
      callbackName,
    };
  }

  return null;
```

This keeps the existing return shape for now; Task 4 will use the entrypoint callback shape to choose wrapper output for inline usages.

- [ ] **Step 8: Verify collection tests pass**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "partial generated factory calls"
```

Expected: PASS for the two new collection tests.

- [ ] **Step 9: Commit Task 2**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/state.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
git commit -m "feat: collect partial factory callbacks-or-options calls"
```

## Task 3: Emit Named-Client Runtime Wrappers

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Write a failing named no-context transform snapshot**

Add this test to `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`:

```ts
it('wraps named partial generated factory callbacks-or-options clients without context', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { getQueryKey };
const api = createAPIClient(callbacksOrOptions);

api.pets.getPets.getQueryKey();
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

  expect(result?.code).toMatchInlineSnapshot();
});
```

- [ ] **Step 2: Run the failing named wrapper snapshot**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "wraps named partial generated factory callbacks-or-options clients without context"
```

Expected: FAIL because the transform still emits direct `qraftAPIClient(..., callbacksOrOptions)`.

- [ ] **Step 3: Add wrapper declaration bookkeeping types**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, add:

```ts
export type WrapperRuntimeKind = 'api' | 'react';

export type WrapperHelperDeclaration = {
  key: string;
  runtimeKind: WrapperRuntimeKind;
  callbacksFunctionName: string;
  clientFunctionName: string;
  operationLocalName: string;
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>;
  contextName: string | null;
};
```

- [ ] **Step 4: Add wrapper helper names to collected usages**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, extend `OperationUsage`:

```ts
export type OperationUsage = {
  client: ClientBinding;
  serviceName: string;
  operationName: string;
  callbackName: string;
  callbackLocalName: string;
  localClientName: string;
  operationImport: OperationImportInfo;
  scopeKey: string;
  wrapperCallbacksFunctionName?: string;
  wrapperClientFunctionName?: string;
};
```

In `packages/tree-shaking-plugin/src/lib/transform/state.ts`, add this helper next to `composeLocalClientName`:

```ts
function toPascalCase(value: string) {
  return value
    .split(/[_\W]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
```

In the named `CallExpression` collection visitor, after `localClientName` is resolved and before the `usage` object is created, add:

```ts
      const wrapperHelperStem =
        match.client.runtimeInput.kind === 'callbacksOrOptionsExpression'
          ? toPascalCase(localClientName)
          : null;
      const wrapperCallbacksFunctionName = wrapperHelperStem
        ? createScopedUniqueName(
            match.client.declarationScope,
            `create${wrapperHelperStem}Callbacks`
          )
        : undefined;
      const wrapperClientFunctionName = wrapperHelperStem
        ? createScopedUniqueName(
            match.client.declarationScope,
            `create${wrapperHelperStem}Client`
          )
        : undefined;
```

Add the two fields to the `usageMap.get(key) ?? { ... }` object literal:

```ts
        wrapperCallbacksFunctionName,
        wrapperClientFunctionName,
```

- [ ] **Step 5: Thread wrapper declarations through mutation**

In `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`, import `WrapperHelperDeclaration` from `types.ts`. Update `applyTransformMutations` so `insertOptimizedClients` returns generated variable declarations and wrapper helper declarations:

```ts
  const optimizedOutput = insertOptimizedClients(
    state.ast,
    usages,
    state.generatedInfoByImport,
    {
      api: runtimeLocalNames.api,
      react: runtimeLocalNames.react,
    }
  );
  insertWrapperHelpers(
    state.ast,
    optimizedOutput.wrapperHelpers,
    {
      api: runtimeLocalNames.api,
      react: runtimeLocalNames.react,
    }
  );
  insertImports(
    state.ast,
    usages,
    inlineCallbackUsages,
    state.schemaUsages,
    state.generatedInfoByImport,
    optimizedOutput.generatedDeclarations,
    optimizedOutput.wrapperHelpers,
    {
      api: runtimeLocalNames.api,
      react: runtimeLocalNames.react,
    }
  );
```

Change the return type of `insertOptimizedClients` to:

```ts
): {
  generatedDeclarations: t.VariableDeclaration[];
  wrapperHelpers: WrapperHelperDeclaration[];
} {
```

At the end of `insertOptimizedClients`, return:

```ts
  return {
    generatedDeclarations: insertedDeclarations,
    wrapperHelpers,
  };
```

- [ ] **Step 6: Build named wrapper declarations instead of direct runtime calls**

In `insertOptimizedClients`, create a `wrapperHelpers` array before building declarations:

```ts
  const wrapperHelpers: WrapperHelperDeclaration[] = [];
```

Change `createOptimizedClientDeclarations(...)` and `createOptimizedClientDeclaration(...)` signatures so they receive `wrapperHelpers`:

```ts
function createOptimizedClientDeclarations(
  declarationsUsages: OperationUsage[],
  callbackUsages: OperationUsage[],
  runtimeLocalNames: RuntimeLocalNames,
  wrapperHelpers: WrapperHelperDeclaration[]
) {
```

```ts
function createOptimizedClientDeclaration(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>,
  runtimeLocalNames: RuntimeLocalNames,
  wrapperHelpers: WrapperHelperDeclaration[]
) {
```

In `createOptimizedClientDeclaration`, before the direct runtime helper call, add:

```ts
  if (usage.client.runtimeInput.kind === 'callbacksOrOptionsExpression') {
    const runtimeHelperKind = selectOptimizedClientRuntimeHelper(
      usage,
      callbacks
    );
    const callbacksFunctionName = usage.wrapperCallbacksFunctionName;
    const clientFunctionName = usage.wrapperClientFunctionName;
    if (!callbacksFunctionName || !clientFunctionName) {
      return createDirectOptimizedClientDeclaration(
        usage,
        callbacks,
        runtimeLocalNames
      );
    }
    const contextName =
      usage.client.entrypoint.kind === 'generatedFactory'
        ? usage.client.entrypoint.reactContext?.exportName ?? null
        : null;

    wrapperHelpers.push({
      key: [
        usage.localClientName,
        usage.operationImport.localName,
        runtimeHelperKind,
        contextName ?? '',
        callbacks.map((callback) => callback.callbackName).join(','),
      ].join(':'),
      runtimeKind: runtimeHelperKind,
      callbacksFunctionName,
      clientFunctionName,
      operationLocalName: usage.operationImport.localName,
      callbacks,
      contextName,
    });

    return t.variableDeclaration('const', [
      t.variableDeclarator(
        t.identifier(usage.localClientName),
        t.callExpression(t.identifier(clientFunctionName), [
          t.cloneNode(usage.client.runtimeInput.expression, true),
        ])
      ),
    ]);
  }
```

Extract the existing direct runtime-client body of `createOptimizedClientDeclaration` into `createDirectOptimizedClientDeclaration(...)` so the fallback above has a concrete target:

```ts
function createDirectOptimizedClientDeclaration(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>,
  runtimeLocalNames: RuntimeLocalNames
) {
  const args: t.Expression[] = [
    t.identifier(usage.operationImport.localName),
    t.objectExpression(
      callbacks.map((callback) =>
        t.objectProperty(
          t.identifier(callback.callbackName),
          t.identifier(callback.callbackLocalName),
          false,
          true
        )
      )
    ),
  ];

  const runtimeHelperKind = selectOptimizedClientRuntimeHelper(
    usage,
    callbacks
  );
  const needsOptions = callbacks.some((callback) =>
    callbackNeedsOptions(callback.callbackName)
  );

  if (usage.client.runtimeInput.kind === 'context') {
    if (needsOptions) {
      args.push(t.identifier(usage.client.runtimeInput.context.exportName));
    }
  } else if (usage.client.runtimeInput.kind === 'optionsExpression') {
    args.push(t.cloneNode(usage.client.runtimeInput.expression, true));
  } else if (usage.client.runtimeInput.kind === 'optionsFactoryCall') {
    args.push(
      t.callExpression(
        t.identifier(usage.client.runtimeInput.target.exportName),
        []
      )
    );
  }

  const runtimeImportLocalName =
    usage.client.runtimeInput.kind === 'optionsFactoryCall' ||
    runtimeHelperKind === 'api'
      ? runtimeLocalNames.api
      : runtimeLocalNames.react;

  return t.variableDeclaration('const', [
    t.variableDeclarator(
      t.identifier(usage.localClientName),
      t.callExpression(t.identifier(runtimeImportLocalName), args)
    ),
  ]);
}
```

- [ ] **Step 7: Emit wrapper function declarations**

Add this function to `mutate.ts`:

```ts
function insertWrapperHelpers(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalNames: RuntimeLocalNames
) {
  const deduped = dedupeWrapperHelpers(wrapperHelpers);
  if (deduped.length === 0) return;

  ast.program.body.push(
    ...deduped.flatMap((helper) => [
      createCallbacksFunctionDeclaration(helper),
      createClientFunctionDeclaration(helper, runtimeLocalNames),
    ])
  );
}

function dedupeWrapperHelpers(wrapperHelpers: WrapperHelperDeclaration[]) {
  return wrapperHelpers.filter(
    (helper, index, all) =>
      all.findIndex((candidate) => candidate.key === helper.key) === index
  );
}

function createCallbacksFunctionDeclaration(helper: WrapperHelperDeclaration) {
  return t.functionDeclaration(
    t.identifier(helper.callbacksFunctionName),
    [],
    t.blockStatement([
      t.returnStatement(
        t.objectExpression(
          helper.callbacks.map((callback) =>
            t.objectProperty(
              t.identifier(callback.callbackName),
              t.identifier(callback.callbackLocalName),
              false,
              true
            )
          )
        )
      ),
    ])
  );
}
```

Add `createClientFunctionDeclaration`:

```ts
function createClientFunctionDeclaration(
  helper: WrapperHelperDeclaration,
  runtimeLocalNames: RuntimeLocalNames
) {
  const callbacksCall = () =>
    t.callExpression(t.identifier(helper.callbacksFunctionName), []);
  const runtimeName =
    helper.runtimeKind === 'react'
      ? runtimeLocalNames.react
      : runtimeLocalNames.api;
  const optionsIdentifier = t.identifier('callbacksOrOptions');
  const operationIdentifier = t.identifier(helper.operationLocalName);
  const requestBranch = t.callExpression(t.identifier(runtimeName), [
    operationIdentifier,
    callbacksCall(),
    optionsIdentifier,
  ]);
  const queryClientBranch = t.callExpression(t.identifier(runtimeName), [
    operationIdentifier,
    callbacksCall(),
    optionsIdentifier,
  ]);
  const fallback =
    helper.runtimeKind === 'react' && helper.contextName
      ? t.callExpression(t.identifier(runtimeName), [
          operationIdentifier,
          callbacksCall(),
          t.identifier(helper.contextName),
        ])
      : t.callExpression(t.identifier(runtimeName), [
          operationIdentifier,
          callbacksCall(),
        ]);

  const declaration = t.functionDeclaration(
    t.identifier(helper.clientFunctionName),
    [
      t.identifier('callbacksOrOptions'),
    ],
    t.blockStatement([
      t.returnStatement(
        t.conditionalExpression(
          t.binaryExpression(
            'in',
            t.stringLiteral('requestFn'),
            optionsIdentifier
          ),
          requestBranch,
          t.conditionalExpression(
            t.binaryExpression(
              'in',
              t.stringLiteral('queryClient'),
              optionsIdentifier
            ),
            queryClientBranch,
            fallback
          )
        )
      ),
    ])
  );

  declaration.params[0].typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeReference(t.identifier('CreateAPIClientOptions')),
      t.tsTypeLiteral([]),
    ])
  );
  declaration.returnType = t.tsTypeAnnotation(
    createWrapperReturnType(helper)
  );

  return declaration;
}
```

Add `createWrapperReturnType`:

```ts
function createWrapperReturnType(helper: WrapperHelperDeclaration) {
  const operationType = t.tsTypeQuery(t.identifier(helper.operationLocalName));
  const callbacksReturnType = t.tsTypeReference(
    t.identifier('ReturnType'),
    t.tsTypeParameterInstantiation([
      t.tsTypeQuery(t.identifier(helper.callbacksFunctionName)),
    ])
  );
  const serviceType = (name: string) =>
    t.tsTypeReference(
      t.identifier(name),
      t.tsTypeParameterInstantiation([operationType, callbacksReturnType])
    );

  return helper.runtimeKind === 'react'
    ? t.tsUnionType([
        serviceType('APIQueryClientMethodsServices'),
        serviceType('APIQueryClientHooksServices'),
      ])
    : t.tsUnionType([
        serviceType('APIQueryClientServices'),
        serviceType('APIUtilityClientServices'),
      ]);
}
```

- [ ] **Step 8: Insert wrapper-specific imports**

Update `insertImports` signature in `mutate.ts` to accept wrapper helpers:

```ts
function insertImports(
  ast: t.File,
  usages: OperationUsage[],
  inlineImports: InlineImportRequest[],
  schemaUsages: SchemaUsage[],
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  generatedDeclarations: t.VariableDeclaration[],
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalNames: RuntimeLocalNames
) {
```

After runtime import decisions, add:

```ts
  const hasApiWrapper = wrapperHelpers.some(
    (helper) => helper.runtimeKind === 'api'
  );
  const hasReactWrapper = wrapperHelpers.some(
    (helper) => helper.runtimeKind === 'react'
  );
  if (hasApiWrapper || hasReactWrapper) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'CreateAPIClientOptions',
      'CreateAPIClientOptions',
      'type'
    );
  }
  if (hasApiWrapper) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientServices',
      'APIQueryClientServices',
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIUtilityClientServices',
      'APIUtilityClientServices',
      'type'
    );
  }
  if (hasReactWrapper) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientMethodsServices',
      'APIQueryClientMethodsServices',
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientHooksServices',
      'APIQueryClientHooksServices',
      'type'
    );
  }
```

Update `addNamedImportDeclaration` to support type import specifiers:

```ts
function addNamedImportDeclaration(
  declarations: t.ImportDeclaration[],
  imported: Set<string>,
  source: string,
  importedName: string,
  localName = importedName,
  importKind: 'value' | 'type' = 'value'
) {
  const key = `${source}:${importedName}:${localName}:${importKind}`;
  if (imported.has(key)) return;
  imported.add(key);
  const specifier = t.importSpecifier(
    t.identifier(localName),
    t.identifier(importedName)
  );
  if (importKind === 'type') {
    specifier.importKind = 'type';
  }
  declarations.push(
    t.importDeclaration([specifier], t.stringLiteral(source))
  );
}
```

Also include wrapper helpers in runtime import decisions:

```ts
  if (wrapperHelpers.some((helper) => helper.runtimeKind === 'api')) {
    needsApiRuntimeImport = true;
  }
  if (wrapperHelpers.some((helper) => helper.runtimeKind === 'react')) {
    needsReactRuntimeImport = true;
  }
```

- [ ] **Step 9: Update the named no-context snapshot**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "wraps named partial generated factory callbacks-or-options clients without context" -u
```

Expected: PASS and snapshot output contains:

```ts
const api_pets_getPets = createApiPetsGetPetsClient(callbacksOrOptions);
api_pets_getPets.getQueryKey();
function createApiPetsGetPetsCallbacks() {
  return {
    getQueryKey
  };
}
function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {}): APIQueryClientServices<typeof getPets, ReturnType<typeof createApiPetsGetPetsCallbacks>> | APIUtilityClientServices<typeof getPets, ReturnType<typeof createApiPetsGetPetsCallbacks>> {
  return "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks());
}
```

- [ ] **Step 10: Commit Task 3**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/mutate.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
git commit -m "feat: emit partial factory runtime wrappers"
```

## Task 4: Support Inline Partial Factory Wrappers

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Write failing inline one/two-arg snapshots**

Add these tests to `create-api-client-fn.test.ts`:

```ts
it('wraps inline one-arg partial generated factory calls', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { getQueryKey };

export function App() {
  return createAPIClient(callbacksOrOptions).pets.getPets.getQueryKey();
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

  expect(result?.code).toMatchInlineSnapshot();
});

it('wraps inline two-arg partial generated factory calls without forwarding callbacks', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { queryClient: {} };
const callbacks = { getQueryKey };

export function App() {
  return createAPIClient(callbacksOrOptions, callbacks).pets.getPets.getQueryKey();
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

  expect(result?.code).toMatchInlineSnapshot();
});
```

- [ ] **Step 2: Run failing inline wrapper tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "wraps inline"
```

Expected: FAIL because inline rewriting still emits direct `qraftAPIClient(...)` calls.

- [ ] **Step 3: Add inline usage runtime shape**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, extend `InlineImportRequest`:

```ts
export type InlineImportRequest = {
  createImportPath: string;
  createImportLoadId?: string;
  entrypoint?: GeneratedFactoryEntrypoint;
  optionsExpression?: t.Expression | null;
  runtimeInputKind?: 'optionsExpression' | 'callbacksOrOptionsExpression';
  serviceName: string;
  operationName: string;
  callbackName: string;
  callbackLocalName: string;
  operationImport: OperationImportInfo;
  wrapperCallbacksFunctionName?: string;
  wrapperClientFunctionName?: string;
  kind?: 'callback' | 'schema';
};
```

- [ ] **Step 4: Mark inline partial roots as callbacks-or-options**

In the inline collection pass in `state.ts`, before pushing to `inlineImports`, allocate helper names from the same operation stem:

```ts
      const inlineWrapperStem =
        match.entrypoint.factoryCallbacks === 'partial' &&
        match.optionsExpression
          ? toPascalCase(
              composeLocalClientName(
                'api',
                match.serviceName,
                match.operationName
              )
            )
          : null;
      const wrapperCallbacksFunctionName = inlineWrapperStem
        ? getOrCreateProgramImportLocalName(
            activeProgramScope,
            importLocalNames,
            reservedImportLocalNames,
            `wrapper:${match.createImportPath}:${match.serviceName}:${match.operationName}:callbacks`,
            `create${inlineWrapperStem}Callbacks`,
            fileBindingNames
          )
        : undefined;
      const wrapperClientFunctionName = inlineWrapperStem
        ? getOrCreateProgramImportLocalName(
            activeProgramScope,
            importLocalNames,
            reservedImportLocalNames,
            `wrapper:${match.createImportPath}:${match.serviceName}:${match.operationName}:client`,
            `create${inlineWrapperStem}Client`,
            fileBindingNames
          )
        : undefined;
```

Then include the root entrypoint, runtime kind, and helper names:

```ts
      inlineImports.push({
        createImportPath: match.createImportPath,
        createImportLoadId: match.createImportLoadId,
        entrypoint: match.entrypoint,
        optionsExpression: match.optionsExpression,
        runtimeInputKind:
          match.entrypoint.factoryCallbacks === 'partial' &&
          match.optionsExpression
            ? 'callbacksOrOptionsExpression'
            : 'optionsExpression',
        serviceName: match.serviceName,
        operationName: match.operationName,
        callbackName: match.callbackName,
        callbackLocalName,
        operationImport,
        wrapperCallbacksFunctionName,
        wrapperClientFunctionName,
      });
```

- [ ] **Step 5: Rewrite inline partial calls through wrappers**

In `rewriteInlineClientCalls` in `mutate.ts`, add a `wrapperHelpers` parameter and pass the same wrapper array from `applyTransformMutations`.

Before creating the direct `newClientCall`, add:

```ts
      if (
        usage.runtimeInputKind === 'callbacksOrOptionsExpression' &&
        usage.optionsExpression
      ) {
        const callbacks = [
          {
            callbackName: usage.callbackName,
            callbackLocalName: usage.callbackLocalName,
          },
        ];
        const runtimeHelperKind = selectRuntimeHelper(callbacks);
        const callbacksFunctionName = usage.wrapperCallbacksFunctionName;
        const clientFunctionName = usage.wrapperClientFunctionName;
        if (!callbacksFunctionName || !clientFunctionName) return;
        const contextName = usage.entrypoint?.reactContext?.exportName ?? null;

        wrapperHelpers.push({
          key: [
            usage.createImportPath,
            usage.serviceName,
            usage.operationName,
            usage.callbackName,
            runtimeHelperKind,
            contextName ?? '',
          ].join(':'),
          runtimeKind: runtimeHelperKind,
          callbacksFunctionName,
          clientFunctionName,
          operationLocalName: usage.operationImport.localName,
          callbacks,
          contextName,
        });

        const newClientCall = t.callExpression(
          t.identifier(clientFunctionName),
          [t.cloneNode(usage.optionsExpression, true)]
        );

        if (match.callbackName === 'operationInvokeFn') {
          callPath.node.callee = newClientCall;
        } else {
          const callee = callPath.node.callee as
            | t.MemberExpression
            | t.OptionalMemberExpression;
          callee.object = newClientCall;
        }
        return;
      }
```

- [ ] **Step 6: Update inline snapshots**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "wraps inline" -u
```

Expected: PASS. The two-arg snapshot must keep `const callbacks = { getQueryKey };` if the transform does not remove it, but the wrapper call must be `create...Client(callbacksOrOptions)` and must not pass `callbacks`.

- [ ] **Step 7: Commit Task 4**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/state.ts \
  packages/tree-shaking-plugin/src/lib/transform/mutate.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
git commit -m "feat: wrap inline partial factory calls"
```

## Task 5: Cover React Context And Default All Behavior

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Write failing React-context partial wrapper snapshot**

Add:

```ts
it('wraps partial generated factory calls with configured React context fallback', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const callbacksOrOptions = { useQuery };
const api = createAPIClient(callbacksOrOptions);

export function App() {
  return api.pets.getPets.useQuery();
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
          reactContext: {
            exportName: 'APIClientContext',
          },
        },
      ],
    }
  );

  expect(result?.code).toMatchInlineSnapshot();
});
```

- [ ] **Step 2: Write default all behavior snapshot**

Add:

```ts
it('keeps direct options output when generated factory callbacks shape is omitted', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const options = { queryClient: {} };
const api = createAPIClient(options);

api.pets.getPets.getQueryKey();
`,
    sourceFile,
    {
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
        },
      ],
    }
  );

  expect(result?.code).toMatchInlineSnapshot();
});
```

- [ ] **Step 3: Run failing context/default tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "React context fallback|callbacks shape is omitted"
```

Expected: the default test should pass or show existing direct output; the React context wrapper test fails until wrapper runtime kind/imports are correct.

- [ ] **Step 4: Ensure wrapper runtime kind selects React only when needed**

In `selectOptimizedClientRuntimeHelper`, keep the existing invariant:

```ts
function selectOptimizedClientRuntimeHelper(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string }>
): RuntimeHelperKind {
  if (usage.client.runtimeInput.kind !== 'context') return 'api';
  return selectRuntimeHelper(callbacks);
}
```

Then adjust wrapper selection so a callbacks-or-options client with configured React context and hook callbacks uses React runtime. Replace wrapper runtime selection with:

```ts
    const runtimeHelperKind =
      usage.client.entrypoint.kind === 'generatedFactory' &&
      usage.client.entrypoint.reactContext &&
      selectRuntimeHelper(callbacks) === 'react'
        ? 'react'
        : 'api';
```

This keeps no-context hook callbacks on `qraftAPIClient` and uses
`qraftReactAPIClient` only when a React context fallback is available and useful.

- [ ] **Step 5: Ensure context import is inserted for React wrappers**

In `insertImports`, after existing usage-based context import logic, add:

```ts
  for (const helper of wrapperHelpers) {
    if (helper.runtimeKind !== 'react' || !helper.contextName) continue;
    const usage = usages.find(
      (candidate) =>
        candidate.operationImport.localName === helper.operationLocalName
    );
    const generatedInfo =
      usage?.client.runtimeInput.kind === 'callbacksOrOptionsExpression'
        ? generatedInfoByImport.get(
            getGeneratedInfoKey(
              usage.client.createImportPath,
              usage.client.entrypointKey
            )
          )
        : null;
    if (!generatedInfo?.contextImportPath) continue;
    addNamedImportDeclaration(
      declarations,
      imported,
      generatedInfo.contextImportPath,
      helper.contextName
    );
  }
```

- [ ] **Step 6: Update snapshots**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts -t "React context fallback|callbacks shape is omitted" -u
```

Expected: PASS. The React wrapper snapshot must include `qraftReactAPIClient`, the configured context import, and fallback `qraftReactAPIClient(getPets, create...Callbacks(), APIClientContext)`. The default omitted callbacks snapshot must use direct `qraftAPIClient(getPets, { getQueryKey }, options)`.

- [ ] **Step 7: Commit Task 5**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/mutate.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
git commit -m "test: cover partial factory context wrappers"
```

## Task 6: Cleanup, Typecheck, And Focused Verification

**Files:**
- Modify only when the verification command points to that file:
  - `packages/tree-shaking-plugin/src/core.ts`
  - `packages/tree-shaking-plugin/src/lib/transform/types.ts`
  - `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`
  - `packages/tree-shaking-plugin/src/lib/transform/state.ts`
  - `packages/tree-shaking-plugin/src/lib/transform/mutate.ts`
  - `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`
  - `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
  - `packages/tree-shaking-plugin/src/__tests__/core/source-maps.test.ts`

- [ ] **Step 1: Run focused transform tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/lib/transform/entrypoints.test.ts src/__tests__/core/create-api-client-fn.test.ts
```

Expected: PASS.

- [ ] **Step 2: Run focused source-map tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/source-maps.test.ts
```

Expected: PASS. If a source-map snapshot changes because wrapper helper
functions are appended as generated code, update only
`packages/tree-shaking-plugin/src/__tests__/core/source-maps.test.ts` and keep
the assertion explicit: generated wrapper helpers are synthetic, while
rewritten user call sites still map to the original user-authored expression.

- [ ] **Step 3: Run package typecheck**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin typecheck
```

Expected: PASS. For a missing import error, add the import to the file named in the diagnostic. For a Babel AST builder type error, update the builder call in the file named in the diagnostic and keep the emitted snapshot shape unchanged. Re-run this command after each fix.

- [ ] **Step 4: Run package tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test
```

Expected: PASS. This is the required verification scope for this implementation. Do not run standalone rewriting across `packages/react-client` as part of this task.

- [ ] **Step 5: Inspect final diff for accidental unrelated changes**

Run:

```bash
git status --short
git diff --stat HEAD
```

Expected: only the files listed in this plan are modified since the first implementation commit. If unrelated files are present, stop and inspect before staging.

- [ ] **Step 6: Commit final cleanup if needed**

If Step 1-4 required cleanup changes after the prior task commits, commit them:

```bash
git add packages/tree-shaking-plugin/src/core.ts \
  packages/tree-shaking-plugin/src/lib/transform/types.ts \
  packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts \
  packages/tree-shaking-plugin/src/lib/transform/state.ts \
  packages/tree-shaking-plugin/src/lib/transform/mutate.ts \
  packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts \
  packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts \
  packages/tree-shaking-plugin/src/__tests__/core/source-maps.test.ts
git commit -m "fix: stabilize partial factory wrapper transform"
```

If no cleanup changes remain, do not create an empty commit.

## Out Of Scope

- Do not run or update the separate bundler e2e project during this implementation.
- Do not perform a standalone rewrite of `packages/react-client`.
- Do not remove leftover imports or callback variables that become unused because a partial factory's second argument is dropped.
- Do not infer callback shape from generated source.
