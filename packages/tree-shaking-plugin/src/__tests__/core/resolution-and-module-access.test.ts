import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { transformQraftTreeShaking as transformQraftTreeShakingImpl } from '../../core.js';
import {
  createQraftModuleAccess,
  createUserResolverStrategy,
  createUserSourceLoaderStrategy,
} from '../../lib/resolvers/common.js';
import { createRollupLikeModuleAccess } from '../../lib/resolvers/rollup-like.js';
import { createGeneratedMetadataCache } from '../../lib/transform/generated-metadata.js';
import {
  createFixtureModuleAccess,
  PRECREATED_API_INDEX_TS,
} from './fixtures.js';
import {
  createFixture,
  createTransformState,
  transformQraftTreeShaking,
} from './harness.js';

describe('transformQraftTreeShaking resolution and module access', () => {
  it('throws by default when a configured transform candidate cannot load generated source', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );

    await expect(
      transformQraftTreeShaking(
        `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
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
            resolve: async () => '/virtual/api/index.ts',
            load: async () => null,
          },
        }
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
        moduleAccessTrace: expect.arrayContaining([
          expect.objectContaining({
            kind: 'resolve',
            target: './api',
            stages: expect.arrayContaining([
              expect.objectContaining({
                name: 'user',
                result: 'hit',
                value: '/virtual/api/index.ts',
              }),
            ]),
          }),
          expect.objectContaining({
            kind: 'load',
            target: '/virtual/api/index.ts',
            stages: expect.arrayContaining([
              expect.objectContaining({
                name: 'user',
                result: 'miss',
              }),
            ]),
          }),
        ]),
      }),
    });
  });

  it('scopes unresolved entrypoint trace to that entrypoint', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );

    await expect(
      transformQraftTreeShaking(
        `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
`,
        sourceFile,
        {
          entrypoints: [
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createUnusedAPIClient',
                moduleSpecifier: './unused-api',
              },
            },
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createAPIClient',
                moduleSpecifier: './api',
              },
            },
          ],
          moduleAccess: {
            resolve: async (specifier) =>
              specifier === './unused-api'
                ? '/virtual/unused-api/index.ts'
                : '/virtual/api/index.ts',
            load: async () => null,
          },
        }
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
        entrypointKey: JSON.stringify([
          'generatedFactory',
          'createAPIClient',
          './api',
          './api',
          './services',
          'Service',
          '',
          '',
          '',
          'all',
        ]),
        moduleAccessTrace: expect.not.arrayContaining([
          expect.objectContaining({
            target: './unused-api',
          }),
          expect.objectContaining({
            target: '/virtual/unused-api/index.ts',
          }),
        ]),
      }),
    });
  });

  it('replays cached null resolve and load trace for later unresolved diagnostics', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );
    const resolve = vi.fn(async () => null);
    const load = vi.fn(async () => null);
    const moduleAccess = createQraftModuleAccess(
      [createUserResolverStrategy(resolve)],
      [createUserSourceLoaderStrategy(load)]
    );

    await expect(
      transformQraftTreeShakingImpl(
        `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
`,
        sourceFile,
        {
          entrypoints: [
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createUnusedAPIClient',
                moduleSpecifier: './api',
              },
            },
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createAPIClient',
                moduleSpecifier: './api',
              },
            },
          ],
        },
        moduleAccess,
        undefined,
        createGeneratedMetadataCache(),
        {}
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
        entrypointKey: JSON.stringify([
          'generatedFactory',
          'createAPIClient',
          './api',
          './api',
          './services',
          'Service',
          '',
          '',
          '',
          'all',
        ]),
        moduleAccessTrace: expect.arrayContaining([
          expect.objectContaining({
            kind: 'resolve',
            target: './api',
            stages: expect.arrayContaining([
              expect.objectContaining({
                name: 'user',
                result: 'miss',
              }),
            ]),
          }),
        ]),
      }),
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(load).not.toHaveBeenCalled();
  });

  it('replays cached null load trace for later unresolved diagnostics', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );
    const resolve = vi.fn(async () => '/virtual/api/index.ts');
    const load = vi.fn(async () => null);
    const moduleAccess = createQraftModuleAccess(
      [createUserResolverStrategy(resolve)],
      [createUserSourceLoaderStrategy(load)]
    );

    await expect(
      transformQraftTreeShakingImpl(
        `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
`,
        sourceFile,
        {
          entrypoints: [
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createUnusedAPIClient',
                moduleSpecifier: './api',
              },
            },
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createAPIClient',
                moduleSpecifier: './api',
              },
            },
          ],
        },
        moduleAccess,
        undefined,
        createGeneratedMetadataCache(),
        {}
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
        entrypointKey: JSON.stringify([
          'generatedFactory',
          'createAPIClient',
          './api',
          './api',
          './services',
          'Service',
          '',
          '',
          '',
          'all',
        ]),
        moduleAccessTrace: expect.arrayContaining([
          expect.objectContaining({
            kind: 'resolve',
            target: './api',
            stages: expect.arrayContaining([
              expect.objectContaining({
                name: 'user',
                result: 'hit',
                value: '/virtual/api/index.ts',
              }),
            ]),
          }),
          expect.objectContaining({
            kind: 'load',
            target: '/virtual/api/index.ts',
            stages: expect.arrayContaining([
              expect.objectContaining({
                name: 'user',
                result: 'miss',
              }),
            ]),
          }),
        ]),
      }),
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('throws by default when a usage-before-declaration local client cannot load generated source', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );

    await expect(
      transformQraftTreeShaking(
        `
import { createAPIClient } from './api';

export function App() {
  return api.pets.getPets.useQuery();
}

const api = createAPIClient();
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
            resolve: async () => '/virtual/api/index.ts',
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

  it('skips unresolved transform candidates when diagnostics is off', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await expect(
        transformQraftTreeShaking(
          `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
`,
          sourceFile,
          {
            diagnostics: 'off',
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
              resolve: async () => '/virtual/api/index.ts',
              load: async () => null,
            },
          }
        )
      ).resolves.toBeNull();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('throws by default when a configured precreated transform candidate cannot resolve generated source', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );

    await expect(
      transformQraftTreeShaking(
        `
import { APIClient } from './client';
APIClient.pets.getPets.useQuery();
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
          moduleAccess: {
            resolve: async (specifier) =>
              specifier === './client' ? '/virtual/client.ts' : null,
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

  it('skips unresolved precreated transform candidates when diagnostics is off', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await expect(
        transformQraftTreeShaking(
          `
import { APIClient } from './client';
APIClient.pets.getPets.useQuery();
`,
          sourceFile,
          {
            diagnostics: 'off',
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
            moduleAccess: {
              resolve: async (specifier) =>
                specifier === './client' ? '/virtual/client.ts' : null,
              load: async () => null,
            },
          }
        )
      ).resolves.toBeNull();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('warns and skips unresolved transform candidates when diagnostics is warn', async () => {
    const sourceFile = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), 'qraft-tree-shaking-')),
      'src/App.tsx'
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await expect(
        transformQraftTreeShaking(
          `
import { createAPIClient } from './api';
createAPIClient().pets.getPets.useQuery();
`,
          sourceFile,
          {
            diagnostics: 'warn',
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
              resolve: async () => '/virtual/api/index.ts',
              load: async () => null,
            },
          }
        )
      ).resolves.toBeNull();

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('entrypoint-source-unavailable')
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('resolve "./api" from "')
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('  user: hit /virtual/api/index.ts')
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('load "/virtual/api/index.ts":')
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('  user: miss')
      );
    } finally {
      warn.mockRestore();
    }
  });

  it('uses explicit module access when creating a transform state', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);
    const load = vi.fn(fixtureModuleAccess.load);

    const state = await createTransformState(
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
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      },
      {
        resolve: fixtureModuleAccess.resolve,
        load,
      }
    );

    expect(state.clients).toHaveLength(1);
    expect(state.namedUsages).toHaveLength(1);
    expect(load).toHaveBeenCalledWith(path.join(fixture, 'src/api/index.ts'));
  });

  it('optimizes when generated source is available only through exact resolved ids', async () => {
    const sourceFile = '/virtual/src/App.tsx';
    const factoryId = '/virtual/src/api/index.ts?generated#factory';
    const resolve = vi.fn(async (specifier: string) => {
      if (specifier === './api') return factoryId;
      return null;
    });
    const load = vi.fn(async (id: string) => {
      if (id === factoryId) return PRECREATED_API_INDEX_TS;
      return null;
    });

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient({
  requestFn: async () => new Response(),
  baseUrl: 'https://api.example.com',
});

export function App() {
  return api.pets.getPets();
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
        moduleAccess: {
          resolve,
          load,
        },
      }
    );

    expect(result?.code).toContain(
      'import { getPets } from "./api/services/PetsService";'
    );
    expect(result?.code).not.toContain('?generated');
    expect(resolve).not.toHaveBeenCalledWith(
      './services/index',
      expect.anything()
    );
    expect(load.mock.calls.map(([id]) => id)).toEqual([factoryId]);
  });

  it('falls back to bundler native resolution and fs loading when user moduleAccess misses', async () => {
    const fixture = await createFixture({ apiDirName: 'generated-api' });
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const factoryFile = path.join(fixture, 'src/generated-api/index.ts');

    const code = `
import { createAPIClient } from './generated-api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets.useQuery();
}
`;
    await fs.writeFile(sourceFile, code);

    const userResolve = vi.fn(async () => null);
    const nativeResolve = vi.fn(async (specifier: string) =>
      specifier === './generated-api'
        ? { id: factoryFile, external: false }
        : null
    );
    const userLoad = vi.fn(async () => null);
    const readFile = vi.fn((filePath: string, encoding: 'utf8') =>
      fs.readFile(filePath, encoding)
    );
    const moduleAccess = createRollupLikeModuleAccess(
      { resolve: nativeResolve, fs: { readFile } },
      { resolve: userResolve, load: userLoad }
    );

    const result = await transformQraftTreeShakingImpl(
      code,
      sourceFile,
      {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './generated-api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      },
      moduleAccess,
      undefined,
      createGeneratedMetadataCache(),
      {}
    );

    expect(userResolve).toHaveBeenCalledWith('./generated-api', sourceFile);
    expect(nativeResolve).toHaveBeenCalledWith('./generated-api', sourceFile, {
      skipSelf: true,
    });
    expect(userLoad).toHaveBeenCalledWith(factoryFile);
    expect(readFile).toHaveBeenCalledWith(factoryFile, 'utf8');
    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./generated-api/services/PetsService";
      import { APIClientContext } from "./generated-api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('does not read generated modules from the filesystem when moduleAccess.load returns null', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureResolver = createFixtureModuleAccess(fixture).resolve;
    const readFileSpy = vi.spyOn(fs, 'readFile');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const load = vi.fn(async () => null);

    try {
      const result = await transformQraftTreeShakingImpl(
        `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets.useQuery();
}
`,
        sourceFile,
        {
          diagnostics: 'off',
          entrypoints: [
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createAPIClient',
                moduleSpecifier: './api',
              },
            },
          ],
        },
        {
          resolve: fixtureResolver,
          load,
        },
        undefined,
        createGeneratedMetadataCache(),
        {}
      );

      expect(result).toBeNull();
      expect(warn).not.toHaveBeenCalled();
      expect(load).toHaveBeenCalledWith(path.join(fixture, 'src/api/index.ts'));
      expect(readFileSpy).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      readFileSpy.mockRestore();
    }
  });

  it('does not match a same-named import that resolves to a different module', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    // Write an unrelated module that exports a same-named symbol but is NOT
    // configured as a factory.
    const otherFile = path.join(fixture, 'src/other.ts');
    await fs.writeFile(
      otherFile,
      `export function createAPIClient() { return { ping: () => 'pong' }; }\n`
    );

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './other';

const lookalike = createAPIClient();

lookalike.pets.getPets.useQuery();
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

  it('throws by default when a configured factory import specifier cannot be resolved', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    await expect(
      transformQraftTreeShaking(
        `
import { createAPIClient } from 'unresolvable-module';

const api = createAPIClient();

api.pets.getPets.useQuery();
`,
        sourceFile,
        {
          entrypoints: [
            {
              kind: 'clientFactory',
              factory: {
                exportName: 'createAPIClient',
                moduleSpecifier: 'unresolvable-module',
              },
            },
          ],
          resolve: () => null,
        }
      )
    ).rejects.toMatchObject({
      name: 'QraftTreeShakeError',
      reason: expect.objectContaining({
        code: 'entrypoint-source-unavailable',
      }),
    });
  });

  it('skips an unresolved configured factory import specifier when diagnostics is off', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await expect(
        transformQraftTreeShaking(
          `
import { createAPIClient } from 'unresolvable-module';

const api = createAPIClient();

api.pets.getPets.useQuery();
`,
          sourceFile,
          {
            diagnostics: 'off',
            entrypoints: [
              {
                kind: 'clientFactory',
                factory: {
                  exportName: 'createAPIClient',
                  moduleSpecifier: 'unresolvable-module',
                },
              },
            ],
            resolve: () => null,
          }
        )
      ).resolves.toBeNull();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('does not report unrelated unresolved same-named precreated imports', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { APIClient } from './other-client';

APIClient.pets.getPets.useQuery();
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
        resolve: () => null,
      }
    );

    expect(result).toBeNull();
  });

  it('skips when entrypoints are empty', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets.useQuery();
`,
      sourceFile,
      { entrypoints: [] }
    );

    expect(result).toBeNull();
  });
});
