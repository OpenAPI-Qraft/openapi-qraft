import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createFixtureModuleAccess,
  getContextFixtureFiles,
  PETS_SERVICE_TS,
  PRECREATED_BASE_FILES,
  SERVICES_INDEX_TS,
  writeFixtureFiles,
} from './fixtures.js';
import {
  createFixture,
  createTransformState,
  transformQraftTreeShaking,
} from './harness.js';

describe('transformQraftTreeShaking clientFactory entrypoints', () => {
  it('collects named and inline usages in one transform state', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const fixtureModuleAccess = createFixtureModuleAccess(fixture);

    const state = await createTransformState(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  api.pets.getPets.useQuery();
  createAPIClient({ queryClient: {} }).pets.findPetsByStatus.invalidateQueries();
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
      fixtureModuleAccess
    );

    expect(state.namedUsages).toHaveLength(1);
    expect(state.inlineUsages).toHaveLength(1);
  });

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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey as _getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        getQueryKey
      };
      const api_pets_getPets = createApiPetsGetPetsClient(callbacksOrOptions);
      api_pets_getPets.getQueryKey();
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey: _getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('reuses declaration-level type imports for named partial wrapper helpers', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import type { CreateAPIClientOptions } from '@openapi-qraft/react';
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import type { CreateAPIClientOptions } from '@openapi-qraft/react';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey as _getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        getQueryKey
      };
      const api_pets_getPets = createApiPetsGetPetsClient(callbacksOrOptions);
      api_pets_getPets.getQueryKey();
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey: _getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('preserves spread callbacks-or-options arguments for named partial wrapper clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const arrayedOptions = [{ getQueryKey }] as const;
const api = createAPIClient(...arrayedOptions);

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

    expect(result?.code ?? '').toContain(
      'const api_pets_getPets = createApiPetsGetPetsClient(...arrayedOptions);'
    );
    expect(result?.code ?? '').toContain('api_pets_getPets.getQueryKey();');
    expect(result?.code ?? '').not.toContain(
      'createAPIClient(...arrayedOptions)'
    );
  });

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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicClientMethodsServices } from "@openapi-qraft/react";
      import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
      import { APIClientContext } from "./api";
      import { useQuery as _useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        useQuery
      };
      const api_pets_getPets = createApiPetsGetPetsClient(callbacksOrOptions);
      export function App() {
        return api_pets_getPets.useQuery();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          useQuery: _useQuery
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), APIClientContext)) as never;
      }"
    `);
  });

  it('wraps partial generated factory options calls for non-hook callbacks when reactContext is configured', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const queryClientOptions = { queryClient: {} };
const api = createAPIClient(queryClientOptions);

api.pets.getPets.getQueryData();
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicClientMethodsServices } from "@openapi-qraft/react";
      import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
      import { APIClientContext } from "./api";
      import { getQueryData } from "@openapi-qraft/react/callbacks/getQueryData";
      import { getPets } from "./api/services/PetsService";
      const queryClientOptions = {
        queryClient: {}
      };
      const api_pets_getPets = createApiPetsGetPetsClient(queryClientOptions);
      api_pets_getPets.getQueryData();
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryData
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), APIClientContext)) as never;
      }"
    `);
  });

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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const options = {
        queryClient: {}
      };
      const api_pets_getPets = qraftAPIClient(getPets, {
        getQueryKey
      }, options);
      api_pets_getPets.getQueryKey();"
    `);
  });

  it('guards nullish callbacks-or-options wrapper inputs before runtime option checks', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient(undefined);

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

    expect(result?.code).toContain(
      'callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined'
    );
    expect(result?.code).toContain(
      'typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions'
    );
    expect(result?.code).toContain(
      'typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions'
    );
    expect(result?.code).not.toContain(
      'callbacksOrOptions && "requestFn" in callbacksOrOptions'
    );
    const unsafeGuard = 'return ' + '"requestFn" in callbacksOrOptions ?';
    expect(result?.code).not.toContain(unsafeGuard);
  });

  it('wraps inline one-arg partial generated factory calls without context', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = {
  getQueryKey: () => ['from-inline-runtime'],
};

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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        getQueryKey: () => ['from-inline-runtime']
      };
      export function App() {
        return createApiPetsGetPetsClient(callbacksOrOptions).getQueryKey();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('wraps inline two-arg partial generated factory calls without forwarding callbacks', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = {
  queryClient: {},
};
const callbacks = {
  getQueryKey: () => ['from-second-argument'],
};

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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        queryClient: {}
      };
      const callbacks = {
        getQueryKey: () => ['from-second-argument']
      };
      export function App() {
        return createApiPetsGetPetsClient(callbacksOrOptions).getQueryKey();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('preserves spread callbacks-or-options arguments for inline partial wrapper clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const arrayedOptions = [{ getQueryKey }] as const;

export function App() {
  return createAPIClient(...arrayedOptions).pets.getPets.getQueryKey();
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

    expect(result?.code ?? '').toContain(
      'return createApiPetsGetPetsClient(...arrayedOptions).getQueryKey();'
    );
    expect(result?.code ?? '').not.toContain(
      'createAPIClient(...arrayedOptions)'
    );
  });

  it('uses a React wrapper for inline partial hook callbacks without forcing qraftAPIClient import', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = {
  useQuery: () => ['from-inline-runtime'],
};

export function App() {
  return createAPIClient(callbacksOrOptions).pets.getPets.useQuery();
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicClientMethodsServices } from "@openapi-qraft/react";
      import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
      import { APIClientContext } from "./api";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        useQuery: () => ['from-inline-runtime']
      };
      export function App() {
        return createApiPetsGetPetsClient(callbacksOrOptions).useQuery();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          useQuery
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), APIClientContext)) as never;
      }"
    `);
  });

  it('preserves runtime options per non-partial inline call site for the same operation callback', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const optionsA = { requestFn: async () => new Response('A') };
const optionsB = { requestFn: async () => new Response('B') };

export function App() {
  createAPIClient(optionsA).pets.getPets.getQueryKey();
  createAPIClient(optionsB).pets.getPets.getQueryKey();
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
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const optionsA = {
        requestFn: async () => new Response('A')
      };
      const optionsB = {
        requestFn: async () => new Response('B')
      };
      export function App() {
        qraftAPIClient(getPets, {
          getQueryKey
        }, optionsA).getQueryKey();
        qraftAPIClient(getPets, {
          getQueryKey
        }, optionsB).getQueryKey();
      }"
    `);
  });

  it('preserves first runtime argument per partial inline wrapper call site for the same operation callback', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptionsA = { requestFn: async () => new Response('A') };
const callbacksOrOptionsB = { requestFn: async () => new Response('B') };

export function App() {
  createAPIClient(callbacksOrOptionsA).pets.getPets.getQueryKey();
  createAPIClient(callbacksOrOptionsB).pets.getPets.getQueryKey();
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptionsA = {
        requestFn: async () => new Response('A')
      };
      const callbacksOrOptionsB = {
        requestFn: async () => new Response('B')
      };
      export function App() {
        createApiPetsGetPetsClient(callbacksOrOptionsA).getQueryKey();
        createApiPetsGetPetsClient(callbacksOrOptionsB).getQueryKey();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('preserves mixed partial inline calls when arg call comes before zero-arg call', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = { requestFn: async () => new Response('A') };

export function App() {
  createAPIClient(callbacksOrOptions).pets.getPets.getQueryKey();
  createAPIClient().pets.getPets.getQueryKey();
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        requestFn: async () => new Response('A')
      };
      export function App() {
        createApiPetsGetPetsClient(callbacksOrOptions).getQueryKey();
        qraftAPIClient(getPets, {
          getQueryKey
        }).getQueryKey();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('preserves mixed partial inline calls when zero-arg call comes before arg call', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = { requestFn: async () => new Response('A') };

export function App() {
  createAPIClient().pets.getPets.getQueryKey();
  createAPIClient(callbacksOrOptions).pets.getPets.getQueryKey();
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientServices } from "@openapi-qraft/react";
      import { type APIBasicClientServices } from "@openapi-qraft/react";
      import { type APIUtilityClientServices } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        requestFn: async () => new Response('A')
      };
      export function App() {
        qraftAPIClient(getPets, {
          getQueryKey
        }).getQueryKey();
        createApiPetsGetPetsClient(callbacksOrOptions).getQueryKey();
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          getQueryKey
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftAPIClient(getPets, createApiPetsGetPetsCallbacks() as never)) as never;
      }"
    `);
  });

  it('aliases wrapper type imports when local type bindings collide', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

type CreateAPIClientOptions = { local: true };
type APIQueryClientServices = { local: true };
type APIUtilityClientServices = { local: true };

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

    expect(result?.code).toContain(
      'import { type CreateAPIClientOptions as _CreateAPIClientOptions } from "@openapi-qraft/react";'
    );
    expect(result?.code).toContain(
      'import { type APIQueryClientServices as _APIQueryClientServices } from "@openapi-qraft/react";'
    );
    expect(result?.code).toContain(
      'import { type APIUtilityClientServices as _APIUtilityClientServices } from "@openapi-qraft/react";'
    );
    expect(result?.code).toContain(
      'callbacksOrOptions: _CreateAPIClientOptions | {} | null | undefined'
    );
    expect(result?.code).toContain(
      '_APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | _APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>'
    );
  });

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
      expression: {
        type: 'Identifier',
        name: 'callbacksOrOptions',
      },
    });
    expect(state.clients[0]?.mode).toMatchObject({
      type: 'callbacksOrOptions',
      callbacksOrOptionsExpression: {
        type: 'Identifier',
        name: 'callbacksOrOptions',
      },
    });
  });

  it('ignores non-partial two-arg inline roots while reporting unsupported arity', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const apiIndex = path.join(fixture, 'src/api/index.ts');
    const code = `
import { createAPIClient } from './api';

createAPIClient({ queryClient: {} }, { getQueryKey }).pets.getPets.getQueryKey();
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
        async load(id: string) {
          if (id === apiIndex) {
            return `
export function createAPIClient() {
  return {};
}
`;
          }

          return null;
        },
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

  it('imports an operation directly for a context API client', async () => {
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
      export function App() {
        return api_pets_getPets.useQuery();
      }"
      `);
  });

  it('aliases wrapper context imports when the configured context local name is already occupied', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { APIClientContext } from './other-context';
import { createAPIClient } from './api';

const callbacksOrOptions = { useQuery };
const api = createAPIClient(callbacksOrOptions);

export function App() {
  return api.pets.getPets.useQuery(APIClientContext);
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { APIClientContext } from './other-context';
      import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { type CreateAPIClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicQueryClientOptions } from "@openapi-qraft/react";
      import { type CreateAPIBasicClientOptions } from "@openapi-qraft/react";
      import { type APIQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicQueryClientMethodsServices } from "@openapi-qraft/react";
      import { type APIBasicClientMethodsServices } from "@openapi-qraft/react";
      import { type APIQueryClientHooksServices } from "@openapi-qraft/react";
      import { APIClientContext as _APIClientContext } from "./api";
      import { useQuery as _useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const callbacksOrOptions = {
        useQuery
      };
      const api_pets_getPets = createApiPetsGetPetsClient(callbacksOrOptions);
      export function App() {
        return api_pets_getPets.useQuery(APIClientContext);
      }
      function createApiPetsGetPetsCallbacks() {
        return {
          useQuery: _useQuery
        } as const;
      }
      type CreateApiPetsGetPetsCallbacks = ReturnType<typeof createApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIQueryClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicQueryClientOptions): APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIBasicClientOptions): APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;
      function createApiPetsGetPetsClient(callbacksOrOptions: CreateAPIClientOptions | {} | null | undefined): APIQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientMethodsServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIQueryClientHooksServices<typeof getPets, CreateApiPetsGetPetsCallbacks> {
        return (typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions ? qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), callbacksOrOptions as never) : qraftReactAPIClient(getPets, createApiPetsGetPetsCallbacks(), _APIClientContext)) as never;
      }"
    `);
  });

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

    expect(result?.code).toContain('type CreateApiPetsGetPetsCallbacks = {');
    expect(result?.code).toContain('occupied: true;');
    expect(result?.code).toContain(
      'type CreateApiPetsGetPetsCallbacks2 = ReturnType<typeof createApiPetsGetPetsCallbacks>'
    );
    expect(result?.code).toContain(
      'APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks2>'
    );
  });

  it('uses explicit public service and context module specifiers for a generated factory', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const apiIndex = path.join(fixture, 'src/api/index.ts');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from '@api/internal/my-api';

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
              moduleSpecifier: '@api/internal/my-api',
            },
            services: {
              moduleSpecifierBase: '@api/my-api',
            },
            reactContext: {
              exportName: 'APIClientContext',
              moduleSpecifier: '@api/my-api',
            },
          },
        ],
        async resolve(specifier) {
          if (specifier === '@api/internal/my-api') return apiIndex;
          return null;
        },
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "@api/my-api/services/PetsService";
      import { APIClientContext } from "@api/my-api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
      `);
  });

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

  it('treats zero-arg generated factory calls without configured reactContext as no-options clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  return api.pets.getPets.useIsFetching();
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
      import { useIsFetching } from "@openapi-qraft/react/callbacks/useIsFetching";
      import { getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        useIsFetching
      });
      export function App() {
        return api_pets_getPets.useIsFetching();
      }"
    `);
  });

  it('rewrites zero-arg context-free callbacks without runtime input', async () => {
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

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        getQueryKey
      });
      api_pets_getPets.getQueryKey();"
    `);
  });

  it('documents a misconfigured factory that receives services as an argument when services.moduleSpecifierBase is configured', async () => {
    const fixture = await fs.mkdtemp(
      path.join(os.tmpdir(), 'qraft-tree-shaking-')
    );
    await writeFixtureFiles(fixture, {
      'src/api/createAPIClient.ts': `
import { qraftAPIClient } from '@openapi-qraft/react';
import { getQueryKey } from '@openapi-qraft/react/callbacks/index';

const defaultCallbacks = { getQueryKey } as const;

export function createAPIClient(services, callbacks = defaultCallbacks) {
  return qraftAPIClient(services, callbacks);
}
`,
      'src/api/services/index.ts': SERVICES_INDEX_TS,
      'src/api/services/PetsService.ts': PETS_SERVICE_TS,
      'src/api/services/StoresService.ts': `
export const storesService = {} as const;
`,
    });
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api/createAPIClient';
import { services } from './api/services/index';

const api = createAPIClient(services);

export function App() {
  return api.pets.getPets.getQueryKey();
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
              moduleSpecifier: './api/createAPIClient',
            },
            services: {
              moduleSpecifierBase: './api',
            },
          },
        ],
      }
    );

    // This documents unsupported user configuration, not recommended output.
    // The transform treats a single createAPIClient argument as runtime options,
    // so external-services factories can produce semantically invalid rewrites.
    expect(result?.code).toMatchInlineSnapshot(`
      "import { services } from './api/services/index';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        getQueryKey
      }, services);
      export function App() {
        return api_pets_getPets.getQueryKey();
      }"
    `);
  });

  it('documents a misconfigured factory that receives an operation argument when services.moduleSpecifierBase is configured', async () => {
    const fixture = await fs.mkdtemp(
      path.join(os.tmpdir(), 'qraft-tree-shaking-')
    );
    await writeFixtureFiles(fixture, {
      'src/api/createAPIClient.ts': `
import { qraftAPIClient } from '@openapi-qraft/react';
import { getQueryKey } from '@openapi-qraft/react/callbacks/index';

const defaultCallbacks = { getQueryKey } as const;

export function createAPIClient(operation, callbacks = defaultCallbacks) {
  return qraftAPIClient(operation, callbacks);
}
`,
      'src/api/services/PetsService.ts': PETS_SERVICE_TS,
    });
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api/createAPIClient';
import { getPets } from './api/services/PetsService';

const api = createAPIClient(getPets);

export function App() {
  return api.pets.getPets.getQueryKey();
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
              moduleSpecifier: './api/createAPIClient',
            },
            services: {
              moduleSpecifierBase: './api',
            },
          },
        ],
      }
    );

    // This documents unsupported user configuration, not recommended output.
    // The transform treats a single createAPIClient argument as runtime options,
    // so external-operation factories can produce semantically invalid rewrites.
    expect(result?.code).toMatchInlineSnapshot(`
      "import { getPets } from './api/services/PetsService';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets as _getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(_getPets, {
        getQueryKey
      }, getPets);
      export function App() {
        return api_pets_getPets.getQueryKey();
      }"
    `);
  });

  it('aliases an imported operation when a local binding uses the same name', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();
// These bindings intentionally collide with generated names.
const getPets = async () => {};
const _getPets = async () => {};
const api_pets_getPets = () => {};
const _api_pets_getPets = () => {};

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
      import { getPets as _getPets2 } from "./api/services/PetsService";
      import { APIClientContext } from "./api";
      const _api_pets_getPets2 = qraftReactAPIClient(_getPets2, {
        useQuery
      }, APIClientContext);
      // These bindings intentionally collide with generated names.
      const getPets = async () => {};
      const _getPets = async () => {};
      const api_pets_getPets = () => {};
      const _api_pets_getPets = () => {};
      export function App() {
        return _api_pets_getPets2.useQuery();
      }"
      `);
  });

  it('does not alias a top-level generated client because of an inner scope binding', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

function helper() {
  const api_pets_getPets = () => {};
  return api_pets_getPets;
}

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
      function helper() {
        const api_pets_getPets = () => {};
        return api_pets_getPets;
      }
      export function App() {
        return api_pets_getPets.useQuery();
      }"
      `);
  });

  it('imports a configured custom reactContext export name from the factory module when reactContext.moduleSpecifier is omitted', async () => {
    const fixture = await createFixture({
      contextName: 'MyAPIContext',
      contextModule: './MyAPIContext',
    });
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
            reactContext: {
              exportName: 'MyAPIContext',
            },
          },
        ],
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      import { MyAPIContext } from "./api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, MyAPIContext);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('uses configured reactContext exportName instead of inferring an internal alias from qraftReactAPIClient', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    await writeFixtureFiles(fixture, {
      ...getContextFixtureFiles('APIClientContext', './APIClientContext', true),
      'src/api/index.ts': `
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { qraftReactAPIClient } from '@openapi-qraft/react';
import { APIClientContext as InternalContext } from './APIClientContext';
import { services } from './services/index';

export { APIClientContext } from './APIClientContext';

export function createAPIClient(options?: {
  baseUrl?: string;
  queryClient?: unknown;
  requestFn?: (...args: unknown[]) => Promise<unknown>;
}) {
  if (options) {
    if ('requestFn' in options) {
      return qraftReactAPIClient(services, allCallbacks, options);
    }
    if ('queryClient' in options) {
      return qraftReactAPIClient(services, allCallbacks, options);
    }
  }
  return qraftReactAPIClient(services, allCallbacks, InternalContext);
}
`,
    });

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
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('supports an explicit context module for the generated factory', async () => {
    const fixture = await createFixture({
      contextName: 'MyAPIContext',
      contextModule: '@my-org/api/context',
      importContext: false,
    });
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
            reactContext: {
              exportName: 'MyAPIContext',
              moduleSpecifier: './api/MyAPIContext',
            },
          },
        ],
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      import { MyAPIContext } from "./api/MyAPIContext";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, MyAPIContext);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('groups callbacks per operation and imports operationInvokeFn directly', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient({});

api.pets.getPets.getQueryKey({});
api.pets.getPets();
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
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      import { operationInvokeFn } from "@openapi-qraft/react/callbacks/operationInvokeFn";
      const api_pets_getPets = qraftAPIClient(getPets, {
        getQueryKey,
        operationInvokeFn
      }, {});
      api_pets_getPets.getQueryKey({});
      api_pets_getPets();"
    `);
  });

  it('uses qraftAPIClient for hook callbacks on explicit runtime options clients without configured context', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const requestOptions = { requestFn: async () => new Response() };
const api = createAPIClient(requestOptions);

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
      const requestOptions = {
        requestFn: async () => new Response()
      };
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery
      }, requestOptions);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('uses qraftAPIClient for hook callbacks on inline explicit runtime options clients without configured context', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const requestOptions = { requestFn: async () => new Response() };

export function App() {
  return createAPIClient(requestOptions).pets.getPets.useQuery();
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
      const requestOptions = {
        requestFn: async () => new Response()
      };
      export function App() {
        return qraftAPIClient(getPets, {
          useQuery
        }, requestOptions).useQuery();
      }"
    `);
  });

  it('does not shift inline rewrites when an earlier inline operation is unsupported', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const requestOptions = { requestFn: async () => new Response() };

export function App() {
  createAPIClient(requestOptions).pets.getPets.useUnknown();
  return createAPIClient(requestOptions).pets.getPets.useQuery();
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
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { createAPIClient } from './api';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const requestOptions = {
        requestFn: async () => new Response()
      };
      export function App() {
        createAPIClient(requestOptions).pets.getPets.useUnknown();
        return qraftAPIClient(getPets, {
          useQuery
        }, requestOptions).useQuery();
      }"
    `);
  });

  it('uses qraftAPIClient for hook callbacks on explicit runtime options clients with configured context', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const requestOptions = { requestFn: async () => new Response() };
const api = createAPIClient(requestOptions);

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
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const requestOptions = {
        requestFn: async () => new Response()
      };
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery
      }, requestOptions);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
      `);
  });

  it('rewrites context-free callbacks from zero-arg createAPIClient calls', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

function App() {
  void createAPIClient().pets.findPetsByStatus.getQueryKey();
  const utilityClient = createAPIClient();
  void utilityClient.pets.findPetsByStatus.getQueryKey();
  api.pets.findPetsByStatus.getQueryKey();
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
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { findPetsByStatus } from "./api/services/PetsService";
      const api_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
        getQueryKey
      });
      function App() {
        void qraftAPIClient(findPetsByStatus, {
          getQueryKey
        }).getQueryKey();
        const utilityClient_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
          getQueryKey
        });
        void utilityClient_pets_findPetsByStatus.getQueryKey();
        api_pets_findPetsByStatus.getQueryKey();
      }"
      `);
  });

  it('transforms factory imported via a barrel when the module config points to the direct file', async () => {
    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), 'qraft-tree-shaking-')
    );
    await writeFixtureFiles(root, {
      ...PRECREATED_BASE_FILES,
      'src/api-barrel.ts': `export { createAPIClient } from './api';`,
    });
    const sourceFile = path.join(root, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api-barrel';

const api = createAPIClient({ queryClient: {} });
api.pets.getPets.invalidateQueries();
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
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      import { getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        invalidateQueries
      }, {
        queryClient: {}
      });
      api_pets_getPets.invalidateQueries();"
    `);
  });

  it('transforms zero-arg and options calls to a no-context factory', async () => {
    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), 'qraft-tree-shaking-')
    );
    await writeFixtureFiles(root, {
      ...PRECREATED_BASE_FILES,
    });
    const sourceFile = path.join(root, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const apiUtility = createAPIClient();
const apiWithClient = createAPIClient({ queryClient: {} });

apiUtility.pets.getPets.getQueryKey();
apiWithClient.pets.getPets.invalidateQueries();
apiWithClient.pets.getPets.setQueryData(undefined, () => undefined);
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
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      import { setQueryData } from "@openapi-qraft/react/callbacks/setQueryData";
      const apiUtility_pets_getPets = qraftAPIClient(getPets, {
        getQueryKey
      });
      const apiWithClient_pets_getPets = qraftAPIClient(getPets, {
        invalidateQueries,
        setQueryData
      }, {
        queryClient: {}
      });
      apiUtility_pets_getPets.getQueryKey();
      apiWithClient_pets_getPets.invalidateQueries();
      apiWithClient_pets_getPets.setQueryData(undefined, () => undefined);"
    `);
  });

  it('keeps APIClientContext when context-free and contextful callbacks share one client', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  api.pets.findPetsByStatus.getQueryKey();
  api.pets.getPets.useQuery();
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
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { findPetsByStatus } from "./api/services/PetsService";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      import { APIClientContext } from "./api";
      const api_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
        getQueryKey
      });
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        api_pets_findPetsByStatus.getQueryKey();
        api_pets_getPets.useQuery();
      }"
    `);
  });

  it('groups getQueryKey and useQuery on the same context client operation into qraftReactAPIClient', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  const queryKey = api.pets.getPets.getQueryKey();
  const query = api.pets.getPets.useQuery();
  return { queryKey, query };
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
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPets } from "./api/services/PetsService";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { APIClientContext } from "./api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        getQueryKey,
        useQuery
      }, APIClientContext);
      export function App() {
        const queryKey = api_pets_getPets.getQueryKey();
        const query = api_pets_getPets.useQuery();
        return {
          queryKey,
          query
        };
      }"
    `);
  });

  it('creates separate optimized clients for multiple operations across services', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

api.pets.getPets.useQuery();
api.pets.createPet.useMutation();
api.stores.getStores.useQuery();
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
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { createPet } from "./api/services/PetsService";
      import { getStores } from "./api/services/StoresService";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      const api_pets_createPet = qraftReactAPIClient(createPet, {
        useMutation
      }, APIClientContext);
      const api_stores_getStores = qraftReactAPIClient(getStores, {
        useQuery
      }, APIClientContext);
      api_pets_getPets.useQuery();
      api_pets_createPet.useMutation();
      api_stores_getStores.useQuery();"
    `);
  });

  it('handles the same operation called via named and inline clients in the same scope', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, APIClientContext } from './api';
import { useContext } from 'react';

const api = createAPIClient();

function App() {
  const apiContext = useContext(APIClientContext);

  api.pets.getPets.useQuery();
  createAPIClient(apiContext!).pets.getPets.invalidateQueries();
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
      "import { APIClientContext } from './api';
      import { useContext } from 'react';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      function App() {
        const apiContext = useContext(APIClientContext);
        api_pets_getPets.useQuery();
        qraftAPIClient(getPets, {
          invalidateQueries
        }, apiContext!).invalidateQueries();
      }"
    `);
  });

  // Synthetic transform-shape coverage: this does not assert that `{ useQuery }`
  // is a valid generated-client runtime options object. It verifies that a
  // single expression argument keeps callback import/alias wiring stable.
  it('optimizes synthetic one-arg object literals without validating options shape', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';
import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';

const api = createAPIClient({ useQuery });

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
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { useQuery as _useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery: _useQuery
      }, {
        useQuery
      });
      api_pets_getPets.useQuery();"
    `);
  });

  it('recognizes a custom factory name imported via a bare module specifier', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const apiIndex = path.join(fixture, 'src/api/index.ts');

    const result = await transformQraftTreeShaking(
      `
import { createMyAPIClient } from '@api/my-api';

const api = createMyAPIClient();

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
              exportName: 'createMyAPIClient',
              moduleSpecifier: '@api/my-api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
        async resolve(specifier) {
          if (specifier === '@api/my-api') return apiIndex;
          return null;
        },
      }
    );

    expect(result?.code).toMatchInlineSnapshot(`
      "import { qraftReactAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "@api/my-api/services/PetsService";
      import { APIClientContext } from "@api/my-api";
      const api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
      `);
  });

  it('supports two factory functions that share the same generated services', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, createExtraAPIClient } from './api';

const api = createAPIClient();
const extraApi = createExtraAPIClient();

export function App() {
  api.pets.getPets.useQuery();
  extraApi.pets.getPets.useQuery();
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
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createExtraAPIClient',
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
      const extraApi_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        api_pets_getPets.useQuery();
        extraApi_pets_getPets.useQuery();
      }"
    `);
  });

  it('rewrites representative suspense and infinite hook callbacks for context clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const reactApi = createAPIClient();

export function App() {
  reactApi.pets.getPets.useSuspenseQuery();
  reactApi.pets.findPetsByStatus.useInfiniteQuery();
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
      import { useSuspenseQuery } from "@openapi-qraft/react/callbacks/useSuspenseQuery";
      import { getPets } from "./api/services/PetsService";
      import { APIClientContext } from "./api";
      import { useInfiniteQuery } from "@openapi-qraft/react/callbacks/useInfiniteQuery";
      import { findPetsByStatus } from "./api/services/PetsService";
      const reactApi_pets_getPets = qraftReactAPIClient(getPets, {
        useSuspenseQuery
      }, APIClientContext);
      const reactApi_pets_findPetsByStatus = qraftReactAPIClient(findPetsByStatus, {
        useInfiniteQuery
      }, APIClientContext);
      export function App() {
        reactApi_pets_getPets.useSuspenseQuery();
        reactApi_pets_findPetsByStatus.useInfiniteQuery();
      }"
    `);
  });

  it('emits CreateAPIClientOptions union overload and empty fallback callbacks type for non-utility partial wrappers', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const callbacksOrOptions = { invalidateQueries };
const api = createAPIClient(callbacksOrOptions);

export function run() {
  return api.pets.getPets.invalidateQueries();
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

    const code = result?.code ?? '';
    const unionOverload =
      'function createApiPetsGetPetsClient(options: CreateAPIClientOptions): APIQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicQueryClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks> | APIBasicClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>;';
    const fallbackOverload =
      'function createApiPetsGetPetsClient(callbacksOrOptions: {} | null | undefined): APIUtilityClientServices<typeof getPets, {}>;';

    expect(code).toContain(unionOverload);
    expect(code).toContain(fallbackOverload);
    expect(code.indexOf(unionOverload)).toBeLessThan(
      code.indexOf(fallbackOverload)
    );
    expect(code).toContain(
      'typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "requestFn" in callbacksOrOptions'
    );
    expect(code).toContain(
      'typeof callbacksOrOptions === "object" && callbacksOrOptions !== null && "queryClient" in callbacksOrOptions'
    );
  });

  it('avoids inner-scope variable names that shadow the generated helper when the client is used inside that scope', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  const api_pets_getPets = () => 'shadowed';
  return [api_pets_getPets(), api.pets.getPets.useQuery()];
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
      const _api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        const api_pets_getPets = () => 'shadowed';
        return [api_pets_getPets(), _api_pets_getPets.useQuery()];
      }"
    `);
  });

  it('avoids block-scope variable names that shadow the generated helper after an unshadowed call in the same function', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient();

export function App() {
  const first = api.pets.getPets.useQuery();
  {
    const api_pets_getPets = () => 'shadowed';
    return [first, api_pets_getPets(), api.pets.getPets.useQuery()];
  }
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
      const _api_pets_getPets = qraftReactAPIClient(getPets, {
        useQuery
      }, APIClientContext);
      export function App() {
        const first = _api_pets_getPets.useQuery();
        {
          const api_pets_getPets = () => 'shadowed';
          return [first, api_pets_getPets(), _api_pets_getPets.useQuery()];
        }
      }"
    `);
  });

  it('avoids duplicate partial wrapper helper names across colliding client names and reallocation', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

declare const firstOptions: any;
declare const secondOptions: any;

const api = createAPIClient(firstOptions);
const api_ = createAPIClient(secondOptions);

export function App() {
  const first = api.pets.getPets.useQuery();
  {
    const api_pets_getPets = () => 'shadowed';
    return [
      first,
      api_pets_getPets(),
      api.pets.getPets.getQueryKey(),
      api_.pets.getPets.fetchQuery(),
    ];
  }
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

    const code = result?.code ?? '';
    expect(code).toContain('function createApiPetsGetPetsCallbacks()');
    expect(code).toContain('function _createApiPetsGetPetsCallbacks()');
    expect(code).toContain(
      'const _api_pets_getPets = createApiPetsGetPetsClient(firstOptions);'
    );
    expect(code).toContain(
      'const api__pets_getPets = _createApiPetsGetPetsClient(secondOptions);'
    );
  });
});
