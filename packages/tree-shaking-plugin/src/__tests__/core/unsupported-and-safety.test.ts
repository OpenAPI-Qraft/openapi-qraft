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

    const silentResult = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(silentResult?.code).toContain('const api = createAPIClient();');
    expect(silentResult?.code).toContain('console.log(api);');
    expect(silentResult?.code).toContain('api_pets_getPets.useQuery();');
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
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();
const serviceName = 'pets';

api[serviceName].getPets.useQuery();
api.pets['getPets'].useQuery();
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
        code: 'unsupported-computed-access',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports and skips destructured client aliases', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();
const { pets } = api;

pets.getPets.useQuery();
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
        code: 'unsupported-destructured-client',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports and skips optional member chains', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

api?.pets?.getPets?.useQuery();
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
        code: 'unsupported-optional-chaining',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports optional-chaining bailout instead of unavailable generated source for optional chains', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

api?.pets?.getPets?.useQuery();
`;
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
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-optional-chaining',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports unsupported-callback bailout instead of unavailable generated source for unknown callbacks', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets.unsupportedCallback();
`;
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
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-callback',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports unsupported-client-reference instead of unavailable generated source for operation property reads', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets;
`;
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
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-client-reference',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports unsupported-client-reference instead of unavailable generated source for inline operation property reads', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

createAPIClient().pets.getPets;
`;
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
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-client-reference',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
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
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

const a = {};
const b = {};
const api = createAPIClient(a, b);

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
        },
      ],
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-factory-arity',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  it('reports unsupported-factory-arity instead of unavailable generated source for inline clients with unsupported arity', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const code = `
import { createAPIClient } from './api';

const a = {};
const b = {};

createAPIClient(a, b).pets.getPets.useQuery();
`;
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
      moduleAccess: {
        resolve: fixtureModuleAccess.resolve,
        load: async () => null,
      },
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, baseOptions)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'unsupported-factory-arity',
      }),
    });

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

    expect(result).toBeNull();
  });

  async function expectBailoutWithDiagnostics(
    code: string,
    expectedCode: string,
    extraFactoryOptions: { callbacks?: 'partial' } = {}
  ) {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const options = {
      entrypoints: [
        {
          kind: 'clientFactory' as const,
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
            ...extraFactoryOptions,
          },
          reactContext: {
            exportName: 'APIClientContext',
          },
        },
      ],
    };

    await expect(
      transformQraftTreeShaking(code, sourceFile, options)
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: expectedCode,
      }),
    });

    const offResult = await transformQraftTreeShaking(code, sourceFile, {
      ...options,
      diagnostics: 'off',
    });
    expect(offResult).toBeNull();
  }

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

  it('rewrites valid hook callbacks while leaving context-unsupported callbacks untransformed when diagnostics is off', async () => {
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

    const result = await transformQraftTreeShaking(code, sourceFile, {
      ...baseOptions,
      diagnostics: 'off',
    });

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

      const suppressed = await transformQraftTreeShaking(code, sourceFile, {
        ...baseOptions,
        diagnostics: 'off',
      });
      expect(suppressed).toBeNull();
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
      const fixture = await createFixture();
      const sourceFile = path.join(fixture, 'src/App.tsx');
      const fixtureModuleAccess = createFixtureModuleAccess(fixture);

      const result = await transformQraftTreeShaking(code, sourceFile, {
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
      });

      expect(result).toBeNull();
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

  it('reports and skips computed callback access', async () => {
    await expectBailoutWithDiagnostics(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets['useQuery']();
}
`,
      'unsupported-computed-access'
    );
  });

  it.each([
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
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

function f(api: any) {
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

    expect(result).toBeNull();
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
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

function f(createAPIClient: any) {
  const api = createAPIClient();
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

    expect(result).toBeNull();
  });
});
