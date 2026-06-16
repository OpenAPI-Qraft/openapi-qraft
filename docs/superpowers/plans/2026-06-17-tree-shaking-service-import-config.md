# Tree-Shaking Service Import Config Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add explicit tree-shaking import configuration for service file postfixes and ESM extensions on service, React context, and pre-created options imports.

**Architecture:** Normalize all new config fields at entrypoint normalization time, then pass normalized values through the existing transform state. Keep import extension rendering in `path-rendering.ts` so operation imports, context imports, and pre-created options imports use one consistent path-like specifier rule.

**Tech Stack:** TypeScript, Babel AST transform, Vitest, Yarn workspace commands.

---

## File Structure

- Modify `packages/tree-shaking-plugin/src/core.ts`
  - Public option types exported from the package root.
- Modify `packages/tree-shaking-plugin/src/lib/transform/types.ts`
  - Internal normalized config and transform state types.
- Modify `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`
  - Normalize `services.fileNamePostfix`, `services.importExtension`, `reactContext.importExtension`, and `optionsFactory.importExtension`.
  - Include the new fields in entrypoint keys.
- Modify `packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts`
  - Add the shared import extension renderer.
  - Extend service operation and pre-created options import helpers.
- Modify `packages/tree-shaking-plugin/src/lib/transform/state.ts`
  - Carry service postfix and extension into `GeneratedClientInfo`.
  - Use the new path helpers for operation imports, context imports, and options factory imports.
- Modify `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`
  - Lock normalized defaults and explicit values.
- Modify `packages/tree-shaking-plugin/src/lib/transform/path-rendering.test.ts`
  - Lock extension rendering semantics.
- Modify `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
  - Cover service postfix/import extension and context import extension for generated factory clients.
- Modify `packages/tree-shaking-plugin/src/__tests__/core/precreated-api-client.test.ts`
  - Cover options factory import extension for pre-created clients and bare specifier preservation.

---

### Task 1: Normalize Public And Internal Config

**Files:**
- Modify: `packages/tree-shaking-plugin/src/core.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`
- Test: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`

- [ ] **Step 1: Write failing entrypoint normalization tests**

In `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`, update the first test's expected object so omitted fields normalize to explicit defaults:

```ts
services: {
  moduleSpecifierBase: '@api/my-api',
  directory: './services',
  fileNamePostfix: 'Service',
  importExtension: '',
},
reactContext: {
  exportName: 'APIClientContext',
  moduleSpecifier: '@api/my-api',
  importExtension: '',
},
```

Update the first test's key expectation to include `fileNamePostfix`, `services.importExtension`, and `reactContext.importExtension`:

```ts
key: JSON.stringify([
  'generatedFactory',
  'createReactAPIClient',
  '@api/my-api',
  '@api/my-api',
  './services',
  'Service',
  '',
  '@api/my-api',
  '',
]),
```

Update the pre-created default test's expected `optionsFactory` and `services` objects:

```ts
optionsFactory: {
  exportName: 'createNodeAPIClientOptions',
  moduleSpecifier: './client-options',
  importExtension: '',
},
services: {
  moduleSpecifierBase: '@api/my-api',
  directory: './services',
  fileNamePostfix: 'Service',
  importExtension: '',
},
```

Update that pre-created key expectation:

```ts
key: JSON.stringify([
  'precreatedClient',
  'nodeAPIClient',
  './client',
  'createNodeAPIClient',
  '@api/my-api',
  'createNodeAPIClientOptions',
  './client-options',
  '',
  '@api/my-api',
  './services',
  'Service',
  '',
]),
```

Add this new test near the existing explicit services tests:

```ts
it('preserves explicit service, context, and options import layout fields', () => {
  const [generatedFactory, precreatedClient] = normalizeEntrypoints({
    entrypoints: [
      {
        kind: 'clientFactory',
        factory: {
          exportName: 'createReactAPIClient',
          moduleSpecifier: '@api/my-api',
        },
        services: {
          moduleSpecifierBase: '@api/my-public-root',
          directory: './generated-services',
          fileNamePostfix: '',
          importExtension: '.js',
        },
        reactContext: {
          exportName: 'APIClientContext',
          moduleSpecifier: './api/APIClientContext',
          importExtension: '.js',
        },
      },
      {
        kind: 'precreatedClient',
        client: {
          exportName: 'nodeAPIClient',
          moduleSpecifier: './client',
        },
        factory: {
          exportName: 'createNodeAPIClient',
          moduleSpecifier: '@api/my-api',
        },
        optionsFactory: {
          exportName: 'createNodeAPIClientOptions',
          moduleSpecifier: './client-options',
          importExtension: '.js',
        },
        services: {
          moduleSpecifierBase: '@api/my-public-root',
          directory: './generated-services',
          fileNamePostfix: '',
          importExtension: '.js',
        },
      },
    ],
  });

  expect(generatedFactory).toMatchObject({
    kind: 'generatedFactory',
    key: JSON.stringify([
      'generatedFactory',
      'createReactAPIClient',
      '@api/my-api',
      '@api/my-public-root',
      './generated-services',
      '',
      '.js',
      './api/APIClientContext',
      '.js',
    ]),
    services: {
      moduleSpecifierBase: '@api/my-public-root',
      directory: './generated-services',
      fileNamePostfix: '',
      importExtension: '.js',
    },
    reactContext: {
      exportName: 'APIClientContext',
      moduleSpecifier: './api/APIClientContext',
      importExtension: '.js',
    },
  });

  expect(precreatedClient).toMatchObject({
    kind: 'precreatedClient',
    key: JSON.stringify([
      'precreatedClient',
      'nodeAPIClient',
      './client',
      'createNodeAPIClient',
      '@api/my-api',
      'createNodeAPIClientOptions',
      './client-options',
      '.js',
      '@api/my-public-root',
      './generated-services',
      '',
      '.js',
    ]),
    optionsFactory: {
      exportName: 'createNodeAPIClientOptions',
      moduleSpecifier: './client-options',
      importExtension: '.js',
    },
    services: {
      moduleSpecifierBase: '@api/my-public-root',
      directory: './generated-services',
      fileNamePostfix: '',
      importExtension: '.js',
    },
  });
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/lib/transform/entrypoints.test.ts
```

Expected: FAIL. The failure should show missing `fileNamePostfix`, missing `importExtension`, and entrypoint key mismatches.

- [ ] **Step 3: Update public and internal types**

In `packages/tree-shaking-plugin/src/core.ts`, change the public target types to:

```ts
export type ReactContextTarget = {
  exportName: string;
  moduleSpecifier?: string;
  importExtension?: string;
};

export type ServicesTarget = {
  moduleSpecifierBase?: string;
  directory?: string;
  fileNamePostfix?: string;
  importExtension?: string;
};

export type OptionsFactoryTarget = {
  exportName: string;
  moduleSpecifier: string;
  importExtension?: string;
};
```

Then change `QraftPrecreatedClientEntrypointConfig.optionsFactory`:

```ts
optionsFactory: OptionsFactoryTarget;
```

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, mirror the public input types and update normalized types:

```ts
export type ReactContextTarget = {
  exportName: string;
  moduleSpecifier?: string;
  importExtension?: string;
};

export type ServicesTarget = {
  moduleSpecifierBase?: string;
  directory?: string;
  fileNamePostfix?: string;
  importExtension?: string;
};

export type OptionsFactoryTarget = {
  exportName: string;
  moduleSpecifier: string;
  importExtension?: string;
};

export type ServicesConfig = {
  moduleSpecifierBase: string;
  directory: string;
  fileNamePostfix: string;
  importExtension: string;
};

export type ImportTarget = {
  exportName: string;
  moduleSpecifier: string;
  importExtension?: string;
};

export type ReactContextConfig = {
  exportName: string;
  moduleSpecifier: string;
  importExtension: string;
};
```

Then change `QraftPrecreatedClientEntrypointConfig.optionsFactory`:

```ts
optionsFactory: OptionsFactoryTarget;
```

- [ ] **Step 4: Normalize new fields and keys**

In `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`, add constants:

```ts
export const CONVENTIONAL_GENERATED_SERVICE_FILE_POSTFIX = 'Service';
export const DEFAULT_IMPORT_EXTENSION = '';
```

Update `normalizeServices(...)`:

```ts
function normalizeServices(
  factoryModuleSpecifier: string,
  services: ServicesTarget | undefined
) {
  return {
    moduleSpecifierBase:
      services?.moduleSpecifierBase ?? factoryModuleSpecifier,
    directory: services?.directory ?? CONVENTIONAL_GENERATED_SERVICES_DIR,
    fileNamePostfix:
      services?.fileNamePostfix ?? CONVENTIONAL_GENERATED_SERVICE_FILE_POSTFIX,
    importExtension: services?.importExtension ?? DEFAULT_IMPORT_EXTENSION,
  };
}
```

Update `normalizeReactContext(...)`:

```ts
function normalizeReactContext(
  factoryModuleSpecifier: string,
  reactContext: ReactContextTarget | undefined
) {
  return reactContext
    ? {
        exportName: reactContext.exportName,
        moduleSpecifier: reactContext.moduleSpecifier ?? factoryModuleSpecifier,
        importExtension: reactContext.importExtension ?? DEFAULT_IMPORT_EXTENSION,
      }
    : null;
}
```

Add a helper:

```ts
function normalizeOptionsFactory(
  optionsFactory: QraftPrecreatedClientEntrypointConfig['optionsFactory']
) {
  return {
    exportName: optionsFactory.exportName,
    moduleSpecifier: optionsFactory.moduleSpecifier,
    importExtension: optionsFactory.importExtension ?? DEFAULT_IMPORT_EXTENSION,
  };
}
```

In `normalizePrecreatedEntrypoint(...)`, normalize options first:

```ts
const optionsFactory = normalizeOptionsFactory(config.optionsFactory);
```

Use `optionsFactory` in the returned object.

Update `composeGeneratedFactoryEntrypointKey(...)` signature and call site:

```ts
function composeGeneratedFactoryEntrypointKey(
  exportName: string,
  moduleSpecifier: string,
  servicesModuleSpecifierBase: string,
  servicesDirectory: string,
  servicesFileNamePostfix: string,
  servicesImportExtension: string,
  contextModuleSpecifier: string,
  contextImportExtension: string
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
  ]);
}
```

Update the generated factory call:

```ts
key: composeGeneratedFactoryEntrypointKey(
  config.factory.exportName,
  config.factory.moduleSpecifier,
  services.moduleSpecifierBase,
  services.directory,
  services.fileNamePostfix,
  services.importExtension,
  reactContext?.moduleSpecifier ?? '',
  reactContext?.importExtension ?? ''
),
```

Update the pre-created key parts:

```ts
config.optionsFactory.exportName,
config.optionsFactory.moduleSpecifier,
optionsFactory.importExtension,
services.moduleSpecifierBase,
services.directory,
services.fileNamePostfix,
services.importExtension,
```

- [ ] **Step 5: Run the focused test and verify it passes**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/lib/transform/entrypoints.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit Task 1**

```bash
git add packages/tree-shaking-plugin/src/core.ts packages/tree-shaking-plugin/src/lib/transform/types.ts packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts
git commit -m "feat: normalize tree-shaking import layout config"
```

---

### Task 2: Add Shared Import Extension Rendering Helpers

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts`
- Test: `packages/tree-shaking-plugin/src/lib/transform/path-rendering.test.ts`

- [ ] **Step 1: Write failing path rendering tests**

In `packages/tree-shaking-plugin/src/lib/transform/path-rendering.test.ts`, add `applyConfiguredImportExtension` to the import list:

```ts
import {
  applyConfiguredImportExtension,
  composeImportPath,
  composeResolvedSourceImportPath,
  composeServiceOperationImportPath,
  normalizeResolvedId,
  resolvePrecreatedOptionsImportPath,
  resolveRelativeImportPath,
  stripIndexSourceExtension,
  stripQueryAndHash,
  stripSourceExtension,
} from './path-rendering.js';
```

Append these expectations to `composes public service operation import specifiers from generated metadata`:

```ts
expect(
  composeServiceOperationImportPath(
    './api',
    './services',
    './Pets.ts',
    '.js'
  )
).toBe('./api/services/Pets.js');

expect(
  composeServiceOperationImportPath(
    './api',
    './services',
    './Pets.js',
    '.js'
  )
).toBe('./api/services/Pets.js');
```

Add this test:

```ts
it('applies configured extensions only to path-like import specifiers', () => {
  expect(applyConfiguredImportExtension('./api/context', '.js')).toBe(
    './api/context.js'
  );
  expect(applyConfiguredImportExtension('./api/context.ts', '.js')).toBe(
    './api/context.js'
  );
  expect(applyConfiguredImportExtension('./api/context.js', '.js')).toBe(
    './api/context.js'
  );
  expect(applyConfiguredImportExtension('@api/my-api', '.js')).toBe(
    '@api/my-api'
  );
  expect(applyConfiguredImportExtension('@scope/client/options', '.js')).toBe(
    '@scope/client/options'
  );
  expect(applyConfiguredImportExtension('./api/context', '')).toBe(
    './api/context'
  );
});
```

Add this test:

```ts
it('applies configured extensions to path-like precreated options imports', () => {
  expect(
    resolvePrecreatedOptionsImportPath(
      '/repo/src/App.tsx',
      './client-options',
      '/repo/src/client-options.ts',
      '.js'
    )
  ).toBe('./client-options.js');

  expect(
    resolvePrecreatedOptionsImportPath(
      '/repo/src/App.tsx',
      './client-options.js',
      '/repo/src/client-options.ts',
      '.js'
    )
  ).toBe('./client-options.js');

  expect(
    resolvePrecreatedOptionsImportPath(
      '/repo/src/App.tsx',
      '@scope/client/options',
      '/repo/node_modules/@scope/client/options.js',
      '.js'
    )
  ).toBe('@scope/client/options');
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/lib/transform/path-rendering.test.ts
```

Expected: FAIL because `applyConfiguredImportExtension` does not exist and helper signatures do not accept the extension argument.

- [ ] **Step 3: Implement path rendering helpers**

In `packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts`, update `resolvePrecreatedOptionsImportPath(...)`:

```ts
export function resolvePrecreatedOptionsImportPath(
  importerId: string,
  configuredModule: string,
  resolvedFile: string | null,
  importExtension = ''
) {
  if (!isPathLikeSpecifier(configuredModule)) return configuredModule;
  if (!resolvedFile) {
    return applyConfiguredImportExtension(configuredModule, importExtension);
  }
  const emittedPath = composeResolvedSourceImportPath(importerId, resolvedFile);
  const importPath = emittedPath === configuredModule ? configuredModule : emittedPath;
  return applyConfiguredImportExtension(importPath, importExtension);
}
```

Update `composeServiceOperationImportPath(...)`:

```ts
export function composeServiceOperationImportPath(
  moduleSpecifierBase: string,
  servicesDir: string,
  serviceImportPath: string,
  importExtension = ''
) {
  return applyConfiguredImportExtension(
    joinImportPathSegments(
      moduleSpecifierBase,
      normalizeImportSubpathSegment(servicesDir),
      normalizeImportSubpathSegment(
        stripIndexSourceExtension(stripSourceExtension(serviceImportPath))
      )
    ),
    importExtension
  );
}
```

Add the shared helper:

```ts
export function applyConfiguredImportExtension(
  importPath: string,
  importExtension: string
) {
  if (!importExtension) return importPath;
  if (!isPathLikeSpecifier(importPath)) return importPath;
  if (importPath.endsWith(importExtension)) return importPath;
  return `${stripSourceExtension(stripQueryAndHash(importPath))}${importExtension}`;
}
```

- [ ] **Step 4: Run the focused test and verify it passes**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/lib/transform/path-rendering.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts packages/tree-shaking-plugin/src/lib/transform/path-rendering.test.ts
git commit -m "feat: render configured import extensions"
```

---

### Task 3: Apply Service And Context Import Config In Generated Factory Transforms

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Modify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`

- [ ] **Step 1: Write failing generated factory transform tests**

In `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`, add this test after `uses explicit public service and context module specifiers for a generated factory`:

```ts
it('uses configured service postfix and import extensions for a generated factory', async () => {
  const fixture = await createFixture();
  const sourceFile = path.join(fixture, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { createAPIClient } from './api';

const api = createAPIClient();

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
          },
          services: {
            fileNamePostfix: '',
            importExtension: '.js',
          },
          reactContext: {
            exportName: 'APIClientContext',
            moduleSpecifier: './api/APIClientContext',
            importExtension: '.js',
          },
        },
      ],
    }
  );

  expect(result?.code).toMatchInlineSnapshot(`
    "import { qraftReactAPIClient } from "@openapi-qraft/react";
    import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
    import { getPets } from "./api/services/Pets.js";
    import { APIClientContext } from "./api/APIClientContext.js";
    const api_pets_getPets = qraftReactAPIClient(getPets, {
      useQuery
    }, APIClientContext);
    export function App() {
      return api_pets_getPets.useQuery();
    }"
    `);
});
```

- [ ] **Step 2: Run the generated factory test and verify it fails**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/create-api-client-fn.test.ts -t "uses configured service postfix and import extensions"
```

Expected: FAIL. The emitted operation import should still be `PetsService`, and the context import should not include `.js`.

- [ ] **Step 3: Extend `GeneratedClientInfo`**

In `packages/tree-shaking-plugin/src/lib/transform/types.ts`, update `GeneratedClientInfo`:

```ts
export type GeneratedClientInfo = {
  importerId: string;
  clientFile: string;
  servicesModuleSpecifierBase: string;
  servicesDir: string;
  servicesFileNamePostfix: string;
  servicesImportExtension: string;
  contextImportPath: string | null;
  contextName: string | null;
};
```

- [ ] **Step 4: Apply service postfix and extension in operation import resolution**

In `packages/tree-shaking-plugin/src/lib/transform/state.ts`, update the operation import cache key in `resolveOperationImport(...)`:

```ts
const key = [
  generatedInfo.clientFile,
  generatedInfo.servicesModuleSpecifierBase,
  generatedInfo.servicesDir,
  generatedInfo.servicesFileNamePostfix,
  generatedInfo.servicesImportExtension,
  serviceName,
  operationName,
].join(':');
```

Update the service import path:

```ts
const serviceImportPath = `./${serviceNameToFileBase(
  serviceName,
  generatedInfo.servicesFileNamePostfix
)}`;
```

Update `composeServiceOperationImportPath(...)` call:

```ts
importPath: composeServiceOperationImportPath(
  generatedInfo.servicesModuleSpecifierBase,
  generatedInfo.servicesDir,
  serviceImportPath,
  generatedInfo.servicesImportExtension
),
```

Update `serviceNameToFileBase(...)`:

```ts
function serviceNameToFileBase(serviceName: string, fileNamePostfix: string) {
  return `${serviceName[0]?.toUpperCase() ?? ''}${serviceName.slice(1)}${fileNamePostfix}`;
}
```

- [ ] **Step 5: Apply context extension in generated client info**

In `packages/tree-shaking-plugin/src/lib/transform/state.ts`, import `applyConfiguredImportExtension` from `path-rendering.ts`.

Update `toGeneratedClientInfo(...)`:

```ts
return {
  importerId,
  clientFile: metadata.factoryFile,
  servicesModuleSpecifierBase:
    metadata.entrypoint.services.moduleSpecifierBase,
  servicesDir: metadata.entrypoint.services.directory,
  servicesFileNamePostfix: metadata.entrypoint.services.fileNamePostfix,
  servicesImportExtension: metadata.entrypoint.services.importExtension,
  contextImportPath: resolveMetadataContextImportPath(metadata, entrypoint),
  contextName:
    entrypoint.kind === 'generatedFactory'
      ? (entrypoint.reactContext?.exportName ?? null)
      : null,
};
```

Update `resolveMetadataContextImportPath(...)`:

```ts
function resolveMetadataContextImportPath(
  metadata: GeneratedClientMetadata,
  entrypoint: ClientEntrypoint
) {
  if (entrypoint.kind !== 'generatedFactory') return null;
  if (metadata.entrypoint.kind !== 'generatedFactory') return null;
  const reactContext = metadata.entrypoint.reactContext;
  if (!reactContext) return null;
  return applyConfiguredImportExtension(
    reactContext.moduleSpecifier,
    reactContext.importExtension
  );
}
```

- [ ] **Step 6: Run the generated factory test and verify it passes**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/create-api-client-fn.test.ts -t "uses configured service postfix and import extensions"
```

Expected: PASS.

- [ ] **Step 7: Run the full generated factory suite**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/create-api-client-fn.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit Task 3**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/types.ts packages/tree-shaking-plugin/src/lib/transform/state.ts packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts
git commit -m "feat: apply generated service import config"
```

---

### Task 4: Apply Options Factory Import Extension In Pre-Created Client Transforms

**Files:**
- Modify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`
- Test: `packages/tree-shaking-plugin/src/__tests__/core/precreated-api-client.test.ts`

- [ ] **Step 1: Write failing pre-created transform tests**

In `packages/tree-shaking-plugin/src/__tests__/core/precreated-api-client.test.ts`, add this test after `imports an operation directly for a precreated named API client`:

```ts
it('uses configured import extension for a path-like precreated options factory', async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'qraft-tree-shaking-')
  );
  await writeFixtureFiles(
    root,
    createPrecreatedFixtureFiles(`
import { createAPIClient } from './api';
import { createAPIClientOptions } from './client-options';

export const APIClient = createAPIClient(createAPIClientOptions());
`)
  );
  const sourceFile = path.join(root, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { APIClient } from './client';

export function App() {
  return APIClient.pets.getPets.useQuery();
}
`,
    sourceFile,
    {
      entrypoints: [
        {
          kind: 'precreatedClient',
          client: {
            exportName: 'APIClient',
            moduleSpecifier: './client',
          },
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
          optionsFactory: {
            exportName: 'createAPIClientOptions',
            moduleSpecifier: './client-options',
            importExtension: '.js',
          },
        },
      ],
    }
  );

  expect(result?.code).toMatchInlineSnapshot(`
    "import { qraftAPIClient } from "@openapi-qraft/react";
    import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
    import { getPets } from "./api/services/PetsService";
    import { createAPIClientOptions } from "./client-options.js";
    const APIClient_pets_getPets = qraftAPIClient(getPets, {
      useQuery
    }, createAPIClientOptions());
    export function App() {
      return APIClient_pets_getPets.useQuery();
    }"
    `);
});
```

Add this test after it:

```ts
it('keeps bare precreated options factory specifiers bare when importExtension is configured', async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'qraft-tree-shaking-')
  );
  await writeFixtureFiles(
    root,
    createPrecreatedFixtureFiles(`
import { createAPIClient } from './api';
import { createAPIClientOptions } from './client-options';

export const APIClient = createAPIClient(createAPIClientOptions());
`)
  );
  const sourceFile = path.join(root, 'src/App.tsx');

  const result = await transformQraftTreeShaking(
    `
import { APIClient } from './client';

export function App() {
  return APIClient.pets.getPets.useQuery();
}
`,
    sourceFile,
    {
      entrypoints: [
        {
          kind: 'precreatedClient',
          client: {
            exportName: 'APIClient',
            moduleSpecifier: './client',
          },
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
          optionsFactory: {
            exportName: 'createAPIClientOptions',
            moduleSpecifier: '@scope/client/options',
            importExtension: '.js',
          },
        },
      ],
      async resolve(specifier, importer) {
        if (specifier === '@scope/client/options') {
          return path.join(root, 'src/client-options.ts');
        }
        if (specifier.startsWith('.') || specifier.startsWith('/')) {
          return path.join(path.dirname(importer), `${specifier}.ts`);
        }
        return null;
      },
    }
  );

  expect(result?.code).toContain(
    'import { createAPIClientOptions } from "@scope/client/options";'
  );
  expect(result?.code).not.toContain('@scope/client/options.js');
});
```

- [ ] **Step 2: Run the new pre-created tests and verify they fail**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/precreated-api-client.test.ts -t "options factory"
```

Expected: FAIL for the path-like test because the emitted import is still `./client-options`, not `./client-options.js`.

- [ ] **Step 3: Pass normalized options extension into options import resolution**

In `packages/tree-shaking-plugin/src/lib/transform/state.ts`, update the `resolvePrecreatedOptionsImportPath(...)` call:

```ts
const optionsImportPath = resolvePrecreatedOptionsImportPath(
  importerId,
  optionsModule,
  optionsFile,
  config.optionsFactory.importExtension ?? ''
);
```

The fallback is defensive; after Task 1 normalization, `config.optionsFactory.importExtension` should already be `''` or a configured string.

- [ ] **Step 4: Run the pre-created tests and verify they pass**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/precreated-api-client.test.ts -t "options factory"
```

Expected: PASS.

- [ ] **Step 5: Run the full pre-created suite**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/__tests__/core/precreated-api-client.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit Task 4**

```bash
git add packages/tree-shaking-plugin/src/lib/transform/state.ts packages/tree-shaking-plugin/src/__tests__/core/precreated-api-client.test.ts
git commit -m "feat: apply precreated options import extension"
```

---

### Task 5: Run Typecheck, Focused Suites, And Full Package Verification

**Files:**
- Verify: `packages/tree-shaking-plugin/src/core.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/types.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/state.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/entrypoints.test.ts`
- Verify: `packages/tree-shaking-plugin/src/lib/transform/path-rendering.test.ts`
- Verify: `packages/tree-shaking-plugin/src/__tests__/core/create-api-client-fn.test.ts`
- Verify: `packages/tree-shaking-plugin/src/__tests__/core/precreated-api-client.test.ts`

- [ ] **Step 1: Run focused transform tests**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run src/lib/transform/entrypoints.test.ts src/lib/transform/path-rendering.test.ts src/__tests__/core/create-api-client-fn.test.ts src/__tests__/core/precreated-api-client.test.ts
```

Expected: PASS.

- [ ] **Step 2: Run the full tree-shaking test suite**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin test -- --run
```

Expected: PASS.

- [ ] **Step 3: Run typecheck**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin typecheck
```

Expected: PASS.

- [ ] **Step 4: Run lint**

Run:

```bash
corepack yarn workspace @openapi-qraft/tree-shaking-plugin lint
```

Expected: PASS.

- [ ] **Step 5: Inspect final diff**

Run:

```bash
git diff --stat HEAD
git diff -- packages/tree-shaking-plugin/src/core.ts packages/tree-shaking-plugin/src/lib/transform/types.ts packages/tree-shaking-plugin/src/lib/transform/entrypoints.ts packages/tree-shaking-plugin/src/lib/transform/path-rendering.ts packages/tree-shaking-plugin/src/lib/transform/state.ts
```

Expected: Diff is limited to new config fields, import path rendering, and tests. No generated client code or standalone project discovery code should change.

- [ ] **Step 6: Commit verification fixes after an edit**

If Step 1 through Step 4 required an additional edit, commit only those fixes:

```bash
git add packages/tree-shaking-plugin/src
git commit -m "fix: stabilize import extension config"
```

If Step 1 through Step 4 passed without additional edits, leave the working tree unchanged and do not create this commit.

---

## Self-Review Notes

- Spec coverage:
  - Service postfix and service import extension are covered in Tasks 1, 2, and 3.
  - React context import extension is covered in Tasks 1, 2, and 3.
  - Pre-created options import extension is covered in Tasks 1, 2, and 4.
  - Bare specifier preservation is covered in Tasks 2 and 4.
  - Entrypoint key and cache separation is covered in Tasks 1 and 3.
  - Full verification is covered in Task 5.
- Placeholder scan: no task uses red-flag placeholder wording or unspecified tests.
- Type consistency:
  - Public `OptionsFactoryTarget` feeds `QraftPrecreatedClientEntrypointConfig.optionsFactory`.
  - Internal `ImportTarget.importExtension?: string` allows normalized pre-created options factory config without forcing unrelated runtime import targets to change behavior.
  - `GeneratedClientInfo.servicesFileNamePostfix` and `GeneratedClientInfo.servicesImportExtension` match the names used in `state.ts`.
