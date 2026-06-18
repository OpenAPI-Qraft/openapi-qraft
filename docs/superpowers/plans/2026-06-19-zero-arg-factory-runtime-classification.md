# Zero-Arg Factory Runtime Classification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make configured `reactContext` the source of truth for zero-argument generated factory runtime classification.

**Architecture:** The usage collector in `state.ts` should classify zero-argument `clientFactory` calls as context-backed only when the normalized entrypoint has `reactContext`. Without `reactContext`, the same zero-argument call becomes no-options/non-React runtime input and should generate a `qraftAPIClient(operation, callbacks)` fallback instead of `context-client-unresolved`.

**Tech Stack:** TypeScript, Babel AST, Vitest, `@openapi-qraft/tree-shaking-plugin` transform harness.

---

## File Structure

- Modify `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
  - Replace the current zero-arg/no-`reactContext` error expectation with an output assertion for non-React fallback generation.
  - Keep the existing configured-`reactContext` tests as the positive React/context case.
- Modify `packages/tree-shaking-plugin/src/lib/transform/state.ts`
  - Change zero-argument generated factory client collection so `mode` and `runtimeInput` depend on `createImport.entrypoint.reactContext`.
  - Preserve current behavior when `reactContext` is configured.
- No config or generated fixture changes are part of this implementation.

---

### Task 1: Add Failing Zero-Arg Non-React Test

**Files:**
- Modify: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Replace the old error test with the new desired behavior**

Replace the test named `throws when a zero-arg client uses context callbacks without configured reactContext` with:

```ts
  it('treats zero-arg generated factory calls without configured reactContext as no-options clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();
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

    expect(result?.code ?? '').toContain(
      'const api_pets_getPets = qraftAPIClient(getPets, {'
    );
    expect(result?.code ?? '').toContain('getQueryKey: _getQueryKey');
    expect(result?.code ?? '').toContain('api_pets_getPets.getQueryKey();');
    expect(result?.code ?? '').not.toContain('APIClientContext');
    expect(result?.code ?? '').not.toContain('qraftReactAPIClient');
  });
```

- [ ] **Step 2: Replace the diagnostics-off test with a no-diagnostic behavior assertion**

Replace the test named `skips zero-arg context callbacks without configured reactContext when diagnostics is off` with:

```ts
  it('does not emit context-client-unresolved for zero-arg generated factories without configured reactContext', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();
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

    expect(result?.diagnostics ?? []).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason: expect.objectContaining({
            code: 'context-client-unresolved',
          }),
        }),
      ])
    );
    expect(result?.code ?? '').toContain('qraftAPIClient(getPets');
  });
```

- [ ] **Step 3: Run focused test and verify RED**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: the focused test file fails because current collection still classifies zero-arg calls as context clients when no `reactContext` is configured.

---

### Task 2: Implement Config-Driven Zero-Arg Classification

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`

- [ ] **Step 1: Update zero-argument client collection**

In `createTransformState`, find the `VariableDeclarator` branch that handles `args.length === 0`.

Replace the current unconditional context classification:

```ts
      if (args.length === 0) {
        const mode = { type: 'context' } as const;
        const generatedInfo = generatedInfoByImport.get(
          getGeneratedInfoKey(createImportPath, createImport.entrypoint.key)
        );
        const runtimeInput =
          generatedInfo?.contextName && generatedInfo.contextImportPath
            ? {
                kind: 'context' as const,
                context: {
                  exportName: generatedInfo.contextName,
                  moduleSpecifier: generatedInfo.contextImportPath,
                  importExtension: '',
                },
              }
            : { kind: 'none' as const };
```

with config-driven classification:

```ts
      if (args.length === 0) {
        const generatedInfo = generatedInfoByImport.get(
          getGeneratedInfoKey(createImportPath, createImport.entrypoint.key)
        );
        const hasConfiguredReactContext =
          createImport.entrypoint.kind === 'generatedFactory' &&
          createImport.entrypoint.reactContext !== null;
        const mode = hasConfiguredReactContext
          ? ({ type: 'context' } as const)
          : ({ type: 'none' } as const);
        const runtimeInput =
          hasConfiguredReactContext &&
          generatedInfo?.contextName &&
          generatedInfo.contextImportPath
            ? {
                kind: 'context' as const,
                context: {
                  exportName: generatedInfo.contextName,
                  moduleSpecifier: generatedInfo.contextImportPath,
                  importExtension: '',
                },
              }
            : { kind: 'none' as const };
```

- [ ] **Step 2: Run focused test and verify GREEN**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin vitest run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: focused test file passes.

- [ ] **Step 3: Check existing configured React context behavior**

In the same focused test output, confirm the existing test `wraps partial generated factory calls with configured React context fallback` still passes. That test covers the positive path where `reactContext` remains configured and wrapper fallback uses `qraftReactAPIClient(..., APIClientContext)`.

---

### Task 3: Full Verification

**Files:**
- No edits.

- [ ] **Step 1: Run tree-shaking-plugin test suite**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test
```

Expected: all tree-shaking-plugin tests pass.

- [ ] **Step 2: Run tree-shaking-plugin typecheck**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin typecheck
```

Expected: exit code `0`.

- [ ] **Step 3: Run tree-shaking-plugin lint**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin lint
```

Expected: exit code `0`.

- [ ] **Step 4: Check whitespace**

Run:

```bash
git diff --check
```

Expected: no whitespace errors.

---

## Self-Review

- Spec coverage: the plan implements config-driven zero-arg classification, preserves configured `reactContext` behavior, and removes the old unconditional `context-client-unresolved` path for zero-arg factories without `reactContext`.
- Placeholder scan: no placeholder steps remain.
- Type consistency: `mode.type` uses existing `context` and `none` variants; `runtimeInput.kind` uses existing `context` and `none` variants; `createImport.entrypoint.reactContext` exists on normalized generated factory entrypoints.
