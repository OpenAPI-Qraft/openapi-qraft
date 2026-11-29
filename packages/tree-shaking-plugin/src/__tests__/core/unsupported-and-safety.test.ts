import type { TransformOptions } from './harness.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createFixtureModuleAccess,
  createPrecreatedFixtureFiles,
  writeFixtureFiles,
} from './fixtures.js';
import { createFixture, transformQraftTreeShaking } from './harness.js';

describe('transformQraftTreeShaking unsupported and safety', () => {
  async function createFactoryDiagnosticTestContext(
    extraOptions: {
      callbacks?: 'partial';
      omitReactContext?: boolean;
      createModuleAccess?: (
        fixture: string
      ) => TransformOptions['moduleAccess'];
    } = {}
  ) {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const moduleAccess = extraOptions.createModuleAccess?.(fixture);
    const options: TransformOptions = {
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
            ...(extraOptions.callbacks
              ? { callbacks: extraOptions.callbacks }
              : {}),
          },
          ...(extraOptions.omitReactContext
            ? {}
            : {
                reactContext: {
                  exportName: 'APIClientContext',
                },
              }),
        },
      ],
      ...(moduleAccess ? { moduleAccess } : {}),
    };

    return { sourceFile, options };
  }

  async function expectBailoutWithDiagnostics(
    code: string,
    expectedCode: string,
    extraOptions: {
      callbacks?: 'partial';
      omitReactContext?: boolean;
      createModuleAccess?: (
        fixture: string
      ) => TransformOptions['moduleAccess'];
    } = {}
  ) {
    const { sourceFile, options } =
      await createFactoryDiagnosticTestContext(extraOptions);

    await expect(
      transformQraftTreeShaking(code, sourceFile, options)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: expectedCode,
      }),
    });

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const warnResult = await transformQraftTreeShaking(code, sourceFile, {
        ...options,
        diagnostics: 'warn',
      });
      expect(warnResult).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
      expect(
        warnSpy.mock.calls.some(([message]) =>
          String(message).includes(expectedCode)
        )
      ).toBe(true);
      if (expectedCode !== 'entrypoint-source-unavailable') {
        expect(
          warnSpy.mock.calls.some(([message]) =>
            String(message).includes('entrypoint-source-unavailable')
          )
        ).toBe(false);
      }
    } finally {
      warnSpy.mockRestore();
    }

    const offWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const offResult = await transformQraftTreeShaking(code, sourceFile, {
        ...options,
        diagnostics: 'off',
      });
      expect(offResult).toBeNull();
      expect(offWarnSpy).not.toHaveBeenCalled();
    } finally {
      offWarnSpy.mockRestore();
    }
  }

  async function expectOrdinarySkip(
    code: string,
    extraOptions: {
      omitReactContext?: boolean;
      createModuleAccess?: (
        fixture: string
      ) => TransformOptions['moduleAccess'];
    } = {}
  ) {
    const { sourceFile, options } =
      await createFactoryDiagnosticTestContext(extraOptions);

    const errorModeResult = await transformQraftTreeShaking(
      code,
      sourceFile,
      options
    );
    expect(errorModeResult).toBeNull();

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const warnModeResult = await transformQraftTreeShaking(code, sourceFile, {
        ...options,
        diagnostics: 'warn',
      });
      expect(warnModeResult).toBeNull();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  }
  it('routes raw client reference bailout through diagnostics and keeps the original client when suppressed', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

// Unsupported raw client reference keeps the original client binding alive.
console.log(api);
api.pets.getPets.useQuery();
`;
    const baseOptions = {
      entrypoints: [
        {
          kind: 'clientFactory' as const,
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
          reactContext: {
            exportName: 'APIClientContext',
          },
        },
      ],
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-client-reference',
      }),
    });

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const warnedResult = await transformQraftTreeShaking(code, sourceFile, {
        ...baseOptions,
        diagnostics: 'warn',
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(
        'unsupported-client-reference'
      );
      expect(warnedResult?.code).toMatchInlineSnapshot(`
        "import { createAPIClient } from './api';
        import { qraftReactAPIClient } from "@openapi-qraft/react";
        import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
        import { getPets } from "./api/services/PetsService";
        import { APIClientContext } from "./api";
        const api_pets_getPets = qraftReactAPIClient(getPets, {
          useQuery
        }, APIClientContext);
        const api = createAPIClient();

        // Unsupported raw client reference keeps the original client binding alive.
        console.log(api);
        api_pets_getPets.useQuery();"
      `);
    } finally {
      warnSpy.mockRestore();
    }

    const offWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const silentResult = await transformQraftTreeShaking(code, sourceFile, {
        ...baseOptions,
        diagnostics: 'off',
      });

      expect(offWarnSpy).not.toHaveBeenCalled();
      expect(silentResult?.code).toContain('const api = createAPIClient();');
      expect(silentResult?.code).toContain('console.log(api);');
      expect(silentResult?.code).toContain('api_pets_getPets.useQuery();');
    } finally {
      offWarnSpy.mockRestore();
    }
  });

  it('skips exported clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

export const api = createAPIClient();

api.pets.getPets.useQuery();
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
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      }
    );

    expect(result).toBeNull();
  });

  it('does not report unavailable generated source for exported clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

export const api = createAPIClient();

api.pets.getPets.useQuery();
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
        moduleAccess: {
          resolve: fixtureModuleAccess.resolve,
          load: async () => null,
        },
      }
    );

    expect(result).toBeNull();
  });

  it('reports and skips computed member access', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const serviceName = 'pets';

api[serviceName].getPets.useQuery();
api.pets['getPets'].useQuery();
`,
      'unsupported-computed-access'
    );
  });

  it.each([
    [
      'destructured service from client',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const { pets } = api;

pets.getPets.useQuery();
`,
    ],
    [
      'destructured service from inline factory call',
      `
import { createAPIClient } from './api';

const { pets } = createAPIClient();

pets.getPets.useQuery();
`,
    ],
    [
      'destructured operation from service',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const { getPets } = api.pets;

getPets.useQuery();
`,
    ],
  ])('reports and skips %s', async (_label, code) => {
    await expectBailoutWithDiagnostics(code, 'unsupported-destructured-client');
  });

  it('reports and skips optional member chains', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api?.pets?.getPets?.useQuery();
`,
      'unsupported-optional-chaining'
    );
  });

  it('reports optional-chaining bailout instead of unavailable generated source for optional chains', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api?.pets?.getPets?.useQuery();
`,
      'unsupported-optional-chaining',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it('reports unsupported-callback bailout instead of unavailable generated source for unknown callbacks', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets.unsupportedCallback();
`,
      'unsupported-callback',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it('reports unsupported-client-reference instead of unavailable generated source for operation property reads', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets;
`,
      'unsupported-client-reference',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it('reports unsupported-client-reference instead of unavailable generated source for inline operation property reads', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

createAPIClient().pets.getPets;
`,
      'unsupported-client-reference',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it('reports unavailable generated source for shadowed outer clients by binding', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);

    await expect(
      transformQraftTreeShaking(
        `
import { createAPIClient } from './api';

const api = createAPIClient();

function nested() {
  const api = createAPIClient({ requestFn: async () => new Response() });
  return api;
}

api.pets.getPets.useQuery();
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
              reactContext: {
                exportName: 'APIClientContext',
              },
            },
          ],
          moduleAccess: {
            resolve: fixtureModuleAccess.resolve,
            load: async () => null,
          },
        }
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
      }),
    });
  });

  it('reports unsupported-factory-arity instead of unavailable generated source for local clients with unsupported arity', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const a = {};
const b = {};
const api = createAPIClient(a, b);

api.pets.getPets.useQuery();
`,
      'unsupported-factory-arity',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it('reports unsupported-factory-arity instead of unavailable generated source for inline clients with unsupported arity', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const a = {};
const b = {};

createAPIClient(a, b).pets.getPets.useQuery();
`,
      'unsupported-factory-arity',
      {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      }
    );
  });

  it.each([
    [
      'invalidateQueries',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function run() {
  return api.pets.getPets.invalidateQueries();
}
`,
    ],
    [
      'operationInvokeFn',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function run() {
  return api.pets.getPets();
}
`,
    ],
    [
      'inline invalidateQueries',
      `
import { createAPIClient } from './api';

export function run() {
  return createAPIClient().pets.getPets.invalidateQueries();
}
`,
    ],
  ])(
    'routes zero-arg context client %s bailout through diagnostics without emitting broken qraftAPIClient(..., APIClientContext)',
    async (_label, code) => {
      const fixture = await createFixture();
      const sourceFile = path.join(fixture, 'src/App.tsx');
      const baseOptions = {
        entrypoints: [
          {
            kind: 'clientFactory' as const,
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      };

      await expect(
        transformQraftTreeShaking(code, sourceFile, baseOptions)
      ).rejects.toMatchObject({
        name: 'QraftTreeShakeError',
        reason: expect.objectContaining({
          code: 'context-client-unsupported-callback',
        }),
      });

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const warnResult = await transformQraftTreeShaking(code, sourceFile, {
          ...baseOptions,
          diagnostics: 'warn',
        });
        expect(warnResult).toBeNull();
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0]?.[0]).toContain(
          'context-client-unsupported-callback'
        );
      } finally {
        warnSpy.mockRestore();
      }

      const offSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const offResult = await transformQraftTreeShaking(code, sourceFile, {
          ...baseOptions,
          diagnostics: 'off',
        });
        expect(offResult).toBeNull();
        expect(offSpy).not.toHaveBeenCalled();
      } finally {
        offSpy.mockRestore();
      }
    }
  );

  it('rewrites valid hook callbacks while routing context-unsupported callbacks through diagnostics', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  api.pets.getPets.useQuery();
  api.pets.getPets.invalidateQueries();
}
`;
    const baseOptions = {
      entrypoints: [
        {
          kind: 'clientFactory' as const,
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
          reactContext: {
            exportName: 'APIClientContext',
          },
        },
      ],
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'context-client-unsupported-callback',
      }),
    });

    let warnedCode: string | undefined;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const warnResult = await transformQraftTreeShaking(code, sourceFile, {
        ...baseOptions,
        diagnostics: 'warn',
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(
        'context-client-unsupported-callback'
      );
      warnedCode = warnResult?.code;
    } finally {
      warnSpy.mockRestore();
    }

    const offWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await transformQraftTreeShaking(code, sourceFile, {
        ...baseOptions,
        diagnostics: 'off',
      });

      expect(offWarnSpy).not.toHaveBeenCalled();
      expect(warnedCode).toBe(result?.code);
      expect(result?.code).toMatchInlineSnapshot(`
        "import { createAPIClient } from './api';
        import { qraftReactAPIClient } from "@openapi-qraft/react";
        import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
        import { getPets } from "./api/services/PetsService";
        import { APIClientContext } from "./api";
        const api_pets_getPets = qraftReactAPIClient(getPets, {
          useQuery
        }, APIClientContext);
        const api = createAPIClient();
        export function App() {
          api_pets_getPets.useQuery();
          api.pets.getPets.invalidateQueries();
        }"
      `);
      expect(result?.code).not.toContain('qraftAPIClient(');
    } finally {
      offWarnSpy.mockRestore();
    }
  });

  it.each([
    [
      'named',
      `
import { createAPIClient } from './api';

declare const args: [any];
const api = createAPIClient(...args);

export function App() {
  return api.pets.getPets.useQuery();
}
`,
    ],
    [
      'inline',
      `
import { createAPIClient } from './api';

declare const args: [any];

export function App() {
  return createAPIClient(...args).pets.getPets.useQuery();
}
`,
    ],
    [
      'named multi-arg',
      `
import { createAPIClient } from './api';

declare const opts: { queryClient: unknown };
declare const args: [any];
const api = createAPIClient(opts, ...args);

export function App() {
  return api.pets.getPets.useQuery();
}
`,
    ],
    [
      'inline multi-arg',
      `
import { createAPIClient } from './api';

declare const opts: { queryClient: unknown };
declare const args: [any];

export function App() {
  return createAPIClient(opts, ...args).pets.getPets.useQuery();
}
`,
    ],
  ])(
    'reports and skips %s non-partial factory calls with spread arguments',
    async (_label, code) => {
      await expectBailoutWithDiagnostics(
        code,
        'unsupported-factory-spread-argument'
      );
    }
  );

  it('allows single-operation non-pure factory arguments when no split, raw ref, or schema drop occurs', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

declare function createOptions(): { requestFn: () => Promise<Response> };
const api = createAPIClient(createOptions());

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
          },
        ],
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      declare function createOptions(): {
        requestFn: () => Promise<Response>;
      };
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery
      }, createOptions());
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it.each([
    [
      'call expression across multiple operations',
      `
import { createAPIClient } from './api';

declare function createOptions(): { requestFn: () => Promise<Response> };
const api = createAPIClient(createOptions());

export function App() {
  api.pets.getPets.useQuery();
  api.pets.createPet.useMutation();
}
`,
    ],
    [
      'nested new expression across multiple operations',
      `
import { createAPIClient } from './api';

declare class QueryClient {}
const api = createAPIClient({ queryClient: new QueryClient() });

export function App() {
  api.pets.getPets.useQuery();
  api.stores.getStores.useQuery();
}
`,
    ],
    [
      'single operation plus raw client reference',
      `
import { createAPIClient } from './api';

declare function createOptions(): { requestFn: () => Promise<Response> };
const api = createAPIClient(createOptions());

console.log(api);

export function App() {
  return api.pets.getPets.useQuery();
}
`,
    ],
    [
      'named schema-only drop with non-pure factory argument',
      `
import { createAPIClient } from './api';

declare function createOptions(): { requestFn: () => Promise<Response> };
const api = createAPIClient(createOptions());

export const schema = api.pets.getPets.schema;
`,
    ],
    [
      'inline schema-only drop with non-pure factory argument',
      `
import { createAPIClient } from './api';

declare function createOptions(): { requestFn: () => Promise<Response> };

export const schema = createAPIClient(createOptions()).pets.getPets.schema;
`,
    ],
  ])(
    'reports and skips non-pure factory arguments on %s',
    async (_label, code) => {
      const fixture = await createFixture();
      const sourceFile = path.join(fixture, 'src/App.tsx');
      const baseOptions = {
        entrypoints: [
          {
            kind: 'clientFactory' as const,
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
          },
        ],
      };

      await expect(
        transformQraftTreeShaking(code, sourceFile, baseOptions)
      ).rejects.toMatchObject({
        name: 'QraftTreeShakeError',
        reason: expect.objectContaining({
          code: 'non-pure-factory-argument',
        }),
      });

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const warned = await transformQraftTreeShaking(code, sourceFile, {
          ...baseOptions,
          diagnostics: 'warn',
        });
        expect(warned).toBeNull();
        expect(warnSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
        expect(warnSpy.mock.calls[0]?.[0]).toContain(
          'non-pure-factory-argument'
        );
      } finally {
        warnSpy.mockRestore();
      }

      const offWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const suppressed = await transformQraftTreeShaking(code, sourceFile, {
          ...baseOptions,
          diagnostics: 'off',
        });
        expect(suppressed).toBeNull();
        expect(offWarnSpy).not.toHaveBeenCalled();
      } finally {
        offWarnSpy.mockRestore();
      }
    }
  );

  it.each([
    [
      'named',
      `
import { createAPIClient } from './api';

declare const opts: { queryClient: unknown };
declare function makeCallbacks(): { getQueryKey: unknown };
const api = createAPIClient(opts, makeCallbacks());

export function App() {
  return api.pets.getPets.getQueryKey();
}
`,
    ],
    [
      'inline',
      `
import { createAPIClient } from './api';

declare const opts: { queryClient: unknown };
declare function makeCallbacks(): { getQueryKey: unknown };

export function App() {
  return createAPIClient(opts, makeCallbacks()).pets.getPets.getQueryKey();
}
`,
    ],
  ])(
    'reports and skips %s partial factory calls with non-pure second arguments',
    async (_label, code) => {
      await expectBailoutWithDiagnostics(code, 'non-pure-factory-argument', {
        callbacks: 'partial',
      });
    }
  );

  it('reports and skips partial factory calls with non-pure first arguments when split across operations', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

declare function createOptions(): { queryClient: unknown };
const api = createAPIClient(createOptions());

export function App() {
  api.pets.getPets.getQueryKey();
  api.pets.createPet.useMutation();
}
`,
      'non-pure-factory-argument',
      {
        callbacks: 'partial',
      }
    );
  });

  it('keeps precreated client optionsFactory calls working across multiple operations', async () => {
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
  const pets = APIClient.pets.getPets.useQuery();
  const stores = APIClient.stores.getStores.useQuery();
  return [pets, stores];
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
            },
          },
        ],
      }
    );

    expect(result?.code).toContain('APIClient_pets_getPets');
    expect(result?.code).toContain('APIClient_stores_getStores');
    expect(result?.code).toContain('createAPIClientOptions()');
    expect(result?.code).not.toContain("from './client'");
  });

  it.each([
    [
      'export { api }',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
export { api };

api.pets.getPets.useQuery();
`,
    ],
    [
      'export default api',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
export default api;

api.pets.getPets.useQuery();
`,
    ],
    [
      'export default createAPIClient()',
      `
import { createAPIClient } from './api';

export default createAPIClient();
`,
    ],
  ])(
    'silently skips exported clients declared via %s even when generated source cannot be loaded',
    async (_label, code) => {
      await expectOrdinarySkip(code, {
        omitReactContext: true,
        createModuleAccess: (fixture) => ({
          resolve: createFixtureModuleAccess(fixture).resolve,
          load: async () => null,
        }),
      });
    }
  );

  it('reports and skips reassigned let client bindings', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

declare const otherClient: any;
let api = createAPIClient();
api = otherClient;

export function App() {
  return api.pets.getPets.useQuery();
}
`,
      'reassigned-client-binding'
    );
  });

  it.each([
    [
      'optional callback call',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets.useQuery?.();
}
`,
    ],
    [
      'partial optional member chain on service',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets?.getPets.useQuery();
}
`,
    ],
    [
      'optional chaining on named factory declaration',
      `
import { createAPIClient } from './api';

const api = createAPIClient?.();

export function App() {
  return api.pets.getPets.useQuery();
}
`,
    ],
    [
      'optional chaining on inline factory call',
      `
import { createAPIClient } from './api';

export function App() {
  return createAPIClient()?.pets.getPets.useQuery();
}
`,
    ],
    [
      'optional chaining on schema access',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export const schema = api.pets?.getPets.schema;
`,
    ],
  ])('reports and skips partial optional chains (%s)', async (_label, code) => {
    await expectBailoutWithDiagnostics(code, 'unsupported-optional-chaining');
  });

  it.each([
    [
      'named',
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets['useQuery']();
}
`,
    ],
    [
      'inline',
      `
import { createAPIClient } from './api';

export function App() {
  return createAPIClient().pets.getPets['useQuery']();
}
`,
    ],
  ])('reports and skips %s computed callback access', async (_label, code) => {
    await expectBailoutWithDiagnostics(code, 'unsupported-computed-access');
  });

  it.each([
    [
      'client alias',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const client = api;

export function App() {
  return client.pets.getPets.useQuery();
}
`,
    ],
    [
      'service alias',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const pets = api.pets;

export function App() {
  return pets.getPets.useQuery();
}
`,
    ],
    [
      'operation alias',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const getPets = api.pets.getPets;

export function App() {
  return getPets.useQuery();
}
`,
    ],
    [
      'callback method alias',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
const fn = api.pets.getPets.useQuery;

export function App() {
  return fn();
}
`,
    ],
  ])('reports and skips client aliases (%s)', async (_label, code) => {
    await expectBailoutWithDiagnostics(code, 'unsupported-client-reference');
  });

  it.each([
    [
      'direct assignment to schema',
      `
import { createAPIClient } from './api';

declare const nextSchema: any;
const api = createAPIClient();
api.pets.getPets.schema = nextSchema;
`,
    ],
    [
      'delete on schema',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
delete api.pets.getPets.schema;
`,
    ],
    [
      'sub-property assignment on schema',
      `
import { createAPIClient } from './api';

const api = createAPIClient();
api.pets.getPets.schema.url = '/v2/pets';
`,
    ],
    [
      'inline sub-property assignment on schema',
      `
import { createAPIClient } from './api';

createAPIClient().pets.getPets.schema.url = '/v2/pets';
`,
    ],
  ])('reports and skips schema mutations (%s)', async (_label, code) => {
    await expectBailoutWithDiagnostics(code, 'unsupported-schema-mutation');
  });

  it('rewrites read-only schema sub-property access cleanly', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export const petsUrl = api.pets.getPets.schema.url;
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { getPets } from "./api/services/PetsService";
      export const petsUrl = getPets.schema.url;"
    `);
  });

  it('silently skips shadowed client parameter bindings without outer factory client', async () => {
    await expectOrdinarySkip(
      `
import { createAPIClient } from './api';

function f(api: any) {
  return api.pets.getPets.useQuery();
}
`,
      { omitReactContext: true }
    );
  });

  it('silently skips inner-scope shadowed client bindings used inside the shadowing scope', async () => {
    await expectOrdinarySkip(`
import { createAPIClient } from './api';

declare const otherClient: any;
const api = createAPIClient();

export function f() {
  const api = otherClient;
  console.log(api);
  return api.pets.getPets.useQuery();
}
`);
  });

  it('removes dead outer client and factory import even when an inner scope shadows the client binding name', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

function f(api: any) {
  return api.pets.getPets.useQuery();
}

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
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      import { APIClientContext } from "./api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      function f(api: any) {
        return api.pets.getPets.useQuery();
      }
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('silently skips shadowed factory parameter bindings', async () => {
    await expectOrdinarySkip(
      `
import { createAPIClient } from './api';

function f(createAPIClient: any) {
  const api = createAPIClient();
  return api.pets.getPets.useQuery();
}
`,
      { omitReactContext: true }
    );
  });

  it('silently skips exported clients wrapped in transparent TypeScript or parenthesized expressions', async () => {
    await expectOrdinarySkip(`
import { createAPIClient } from './api';

declare const apiOptions: any;
export const api = createAPIClient(apiOptions) as Record<string, unknown>;
`);

    await expectOrdinarySkip(`
import { createAPIClient } from './api';

export default createAPIClient() satisfies object;
`);

    await expectOrdinarySkip(`
import { createAPIClient } from './api';

declare const apiOptions: any;
const api = (createAPIClient(apiOptions) as Record<string, unknown>);
export { api };
`);
  });
});
