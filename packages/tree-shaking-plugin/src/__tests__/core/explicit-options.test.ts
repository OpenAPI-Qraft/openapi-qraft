import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFixture, transformQraftTreeShaking } from './harness.js';

describe('transformQraftTreeShaking explicit options clients', () => {
  it('splits context client across sibling components while aliasing explicit options client in onMutate', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, APIClientContext } from './api';
import { useContext } from 'react';

const api = createAPIClient();

function PetUpdateItem({ petId }: { petId: number }) {
  return api.pets.updatePet.useIsMutating(api.pets.updatePet.getMutationKey());
}

function PetUpdateForm({ petId }: { petId: number }) {
  const apiContext = useContext(APIClientContext);
  const petParams = { path: { petId } };

  api.pets.updatePet.useMutation(undefined, {
    mutationKey: api.pets.updatePet.getMutationKey(),
    async onMutate(variables) {
      const getQueryData = () => api.pets.updatePet.getMutationKey();
      const apiClient_pets_getPetById = () => null;
      const apiClient = createAPIClient(apiContext!);

      await apiClient.pets.getPetById.cancelQueries({ parameters: petParams });
      const prevPet = apiClient.pets.getPetById.getQueryData(petParams);

      apiClient.pets.getPetById.setQueryData(petParams, (old) => ({
        ...old,
        ...variables.body,
      }));

      return { prevPet, getQueryData, apiClient_pets_getPetById };
    },
  });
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
      import { useIsMutating } from "@openapi-qraft/react/callbacks/useIsMutating";
      import { updatePet } from "./api/services/PetsService";
      import { getMutationKey } from "@openapi-qraft/react/callbacks/getMutationKey";
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { cancelQueries } from "@openapi-qraft/react/callbacks/cancelQueries";
      import { getPetById } from "./api/services/PetsService";
      import { getQueryData as _getQueryData } from "@openapi-qraft/react/callbacks/getQueryData";
      import { setQueryData } from "@openapi-qraft/react/callbacks/setQueryData";
      const api_pets_updatePet = qraftReactAPIClient(updatePet, {
        useIsMutating,
        getMutationKey
      }, APIClientContext);
      const _api_pets_updatePet = qraftReactAPIClient(updatePet, {
        useMutation,
        getMutationKey
      }, APIClientContext);
      function PetUpdateItem({
        petId
      }: {
        petId: number;
      }) {
        return api_pets_updatePet.useIsMutating(api_pets_updatePet.getMutationKey());
      }
      function PetUpdateForm({
        petId
      }: {
        petId: number;
      }) {
        const apiContext = useContext(APIClientContext);
        const petParams = {
          path: {
            petId
          }
        };
        _api_pets_updatePet.useMutation(undefined, {
          mutationKey: _api_pets_updatePet.getMutationKey(),
          async onMutate(variables) {
            const getQueryData = () => _api_pets_updatePet.getMutationKey();
            const apiClient_pets_getPetById = () => null;
            const _apiClient_pets_getPetById = qraftAPIClient(getPetById, {
              cancelQueries,
              getQueryData: _getQueryData,
              setQueryData
            }, apiContext!);
            await _apiClient_pets_getPetById.cancelQueries({
              parameters: petParams
            });
            const prevPet = _apiClient_pets_getPetById.getQueryData(petParams);
            _apiClient_pets_getPetById.setQueryData(petParams, old => ({
              ...old,
              ...variables.body
            }));
            return {
              prevPet,
              getQueryData,
              apiClient_pets_getPetById
            };
          }
        });
      }"
    `);
  });

  it('optimizes inline explicit options clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, APIClientContext } from './api';
import { useContext } from 'react';

function PetUpdateForm() {
  const apiContext = useContext(APIClientContext);

  createAPIClient(apiContext!).pets.getPetById.setQueryData(
    { path: { petId: 1 } },
    { id: 1 }
  );

  createAPIClient(apiContext!).pets.findPetsByStatus.invalidateQueries();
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
      import { setQueryData } from "@openapi-qraft/react/callbacks/setQueryData";
      import { getPetById } from "./api/services/PetsService";
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      import { findPetsByStatus } from "./api/services/PetsService";
      function PetUpdateForm() {
        const apiContext = useContext(APIClientContext);
        qraftAPIClient(getPetById, {
          setQueryData
        }, apiContext!).setQueryData({
          path: {
            petId: 1
          }
        }, {
          id: 1
        });
        qraftAPIClient(findPetsByStatus, {
          invalidateQueries
        }, apiContext!).invalidateQueries();
      }"
      `);
  });

  it('optimizes mutation callbacks across onMutate, onError, and onSuccess', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, APIClientContext } from './api';
import { useContext } from 'react';

const api = createAPIClient();

function PetUpdateForm({ petId }: { petId: number }) {
  const apiContext = useContext(APIClientContext);
  const petParams = { path: { petId } };

  const onUpdate = () => {};

  api.pets.updatePet.useMutation(undefined, {
    async onMutate(variables) {
      const miniQraft = createAPIClient(apiContext!);
      miniQraft.pets.getPetById.getQueryKey();
      await miniQraft.pets.getPetById.cancelQueries({
        parameters: petParams,
      });

      const prevPet = miniQraft.pets.getPetById.getQueryData(petParams);

      miniQraft.pets.getPetById.setQueryData(petParams, (oldData) => ({
        ...oldData,
        ...variables.body,
      }));

      return { prevPet };
    },
    async onError(_error, _variables, context) {
      if (context?.prevPet) {
        createAPIClient(apiContext!).pets.getPetById.setQueryData(
          petParams,
          context.prevPet
        );
      }
    },
    async onSuccess(updatedPet) {
      const miniQraft = createAPIClient(apiContext!);
      miniQraft.pets.getPetById.setQueryData(petParams, updatedPet);
      miniQraft.pets.findPetsByStatus.getQueryKey();
      await miniQraft.pets.findPetsByStatus.invalidateQueries();
      onUpdate();
    },
  });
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
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { updatePet } from "./api/services/PetsService";
      import { getQueryKey } from "@openapi-qraft/react/callbacks/getQueryKey";
      import { getPetById } from "./api/services/PetsService";
      import { cancelQueries } from "@openapi-qraft/react/callbacks/cancelQueries";
      import { getQueryData } from "@openapi-qraft/react/callbacks/getQueryData";
      import { setQueryData } from "@openapi-qraft/react/callbacks/setQueryData";
      import { findPetsByStatus } from "./api/services/PetsService";
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      const api_pets_updatePet = qraftReactAPIClient(updatePet, {
        useMutation
      }, APIClientContext);
      function PetUpdateForm({
        petId
      }: {
        petId: number;
      }) {
        const apiContext = useContext(APIClientContext);
        const petParams = {
          path: {
            petId
          }
        };
        const onUpdate = () => {};
        api_pets_updatePet.useMutation(undefined, {
          async onMutate(variables) {
            const miniQraft_pets_getPetById = qraftAPIClient(getPetById, {
              getQueryKey,
              cancelQueries,
              getQueryData,
              setQueryData
            }, apiContext!);
            miniQraft_pets_getPetById.getQueryKey();
            await miniQraft_pets_getPetById.cancelQueries({
              parameters: petParams
            });
            const prevPet = miniQraft_pets_getPetById.getQueryData(petParams);
            miniQraft_pets_getPetById.setQueryData(petParams, oldData => ({
              ...oldData,
              ...variables.body
            }));
            return {
              prevPet
            };
          },
          async onError(_error, _variables, context) {
            if (context?.prevPet) {
              qraftAPIClient(getPetById, {
                setQueryData
              }, apiContext!).setQueryData(petParams, context.prevPet);
            }
          },
          async onSuccess(updatedPet) {
            const miniQraft_pets_getPetById = qraftAPIClient(getPetById, {
              setQueryData
            }, apiContext!);
            const miniQraft_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
              getQueryKey,
              invalidateQueries
            }, apiContext!);
            miniQraft_pets_getPetById.setQueryData(petParams, updatedPet);
            miniQraft_pets_findPetsByStatus.getQueryKey();
            await miniQraft_pets_findPetsByStatus.invalidateQueries();
            onUpdate();
          }
        });
      }"
    `);
  });

  it('aliases generated names for explicit options clients inside nested function scopes', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient, APIClientContext } from './api';
import { useContext } from 'react';

const api = createAPIClient();

function PetUpdateForm({ petId }: { petId: number }) {
  const apiContext = useContext(APIClientContext);
  const petParams = { path: { petId } };

  api.pets.updatePet.useMutation(undefined, {
    async onMutate(variables) {
      // These bindings intentionally collide with generated names in this callback scope.
      const getQueryData = () => null;
      const _getQueryData = () => null;
      const apiClient_pets_getPetById = () => null;
      const _apiClient_pets_getPetById = () => null;
      const apiClient = createAPIClient(apiContext!);

      function syncPetPreview() {
        // This binding intentionally collides with the optimized client name from the outer scope.
        const _apiClient_pets_getPetById2 = () => null;
        const apiClient = createAPIClient(apiContext!);

        apiClient.pets.getPetById.setQueryData(petParams, variables.body);
      }

      await apiClient.pets.getPetById.cancelQueries({ parameters: petParams });
      const prevPet = apiClient.pets.getPetById.getQueryData(petParams);

      apiClient.pets.getPetById.setQueryData(petParams, (old) => ({
        ...old,
        ...variables.body,
      }));

      syncPetPreview();

      return { prevPet };
    },
  });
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
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { updatePet } from "./api/services/PetsService";
      import { setQueryData } from "@openapi-qraft/react/callbacks/setQueryData";
      import { getPetById } from "./api/services/PetsService";
      import { cancelQueries } from "@openapi-qraft/react/callbacks/cancelQueries";
      import { getQueryData as _getQueryData2 } from "@openapi-qraft/react/callbacks/getQueryData";
      const api_pets_updatePet = qraftReactAPIClient(updatePet, {
        useMutation
      }, APIClientContext);
      function PetUpdateForm({
        petId
      }: {
        petId: number;
      }) {
        const apiContext = useContext(APIClientContext);
        const petParams = {
          path: {
            petId
          }
        };
        api_pets_updatePet.useMutation(undefined, {
          async onMutate(variables) {
            // These bindings intentionally collide with generated names in this callback scope.
            const getQueryData = () => null;
            const _getQueryData = () => null;
            const apiClient_pets_getPetById = () => null;
            const _apiClient_pets_getPetById = () => null;
            const _apiClient_pets_getPetById4 = qraftAPIClient(getPetById, {
              cancelQueries,
              getQueryData: _getQueryData2,
              setQueryData
            }, apiContext!);
            function syncPetPreview() {
              // This binding intentionally collides with the optimized client name from the outer scope.
              const _apiClient_pets_getPetById2 = () => null;
              const _apiClient_pets_getPetById3 = qraftAPIClient(getPetById, {
                setQueryData
              }, apiContext!);
              _apiClient_pets_getPetById3.setQueryData(petParams, variables.body);
            }
            await _apiClient_pets_getPetById4.cancelQueries({
              parameters: petParams
            });
            const prevPet = _apiClient_pets_getPetById4.getQueryData(petParams);
            _apiClient_pets_getPetById4.setQueryData(petParams, old => ({
              ...old,
              ...variables.body
            }));
            syncPetPreview();
            return {
              prevPet
            };
          }
        });
      }"
    `);
  });

  it('preserves void and await prefixes for named and inline client calls', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const apiOptions = { queryClient: {} };

async function run() {
  const api = createAPIClient(apiOptions);
  void api.pets.findPetsByStatus.invalidateQueries();
  await api.pets.findPetsByStatus.invalidateQueries();
  void createAPIClient(apiOptions).pets.findPetsByStatus.invalidateQueries();
  await createAPIClient(apiOptions).pets.findPetsByStatus.invalidateQueries();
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
      import { invalidateQueries } from "@openapi-qraft/react/callbacks/invalidateQueries";
      import { findPetsByStatus } from "./api/services/PetsService";
      const apiOptions = {
        queryClient: {}
      };
      async function run() {
        const api_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
          invalidateQueries
        }, apiOptions);
        void api_pets_findPetsByStatus.invalidateQueries();
        await api_pets_findPetsByStatus.invalidateQueries();
        void qraftAPIClient(findPetsByStatus, {
          invalidateQueries
        }, apiOptions).invalidateQueries();
        await qraftAPIClient(findPetsByStatus, {
          invalidateQueries
        }, apiOptions).invalidateQueries();
      }"
    `);
  });

  it('rewrites fetch, prefetch, and ensure callbacks for explicit options clients', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const queryClientOptions = { queryClient: {} };
const optionsApi = createAPIClient(queryClientOptions);

async function loadPets() {
  await optionsApi.pets.getPets.fetchQuery();
  await optionsApi.pets.findPetsByStatus.prefetchQuery();
  return optionsApi.pets.getPetById.ensureQueryData({ parameters: { petId: 1 } });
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
      import { fetchQuery } from "@openapi-qraft/react/callbacks/fetchQuery";
      import { getPets } from "./api/services/PetsService";
      import { prefetchQuery } from "@openapi-qraft/react/callbacks/prefetchQuery";
      import { findPetsByStatus } from "./api/services/PetsService";
      import { ensureQueryData } from "@openapi-qraft/react/callbacks/ensureQueryData";
      import { getPetById } from "./api/services/PetsService";
      const queryClientOptions = {
        queryClient: {}
      };
      const optionsApi_pets_getPets = qraftAPIClient(getPets, {
        fetchQuery
      }, queryClientOptions);
      const optionsApi_pets_findPetsByStatus = qraftAPIClient(findPetsByStatus, {
        prefetchQuery
      }, queryClientOptions);
      const optionsApi_pets_getPetById = qraftAPIClient(getPetById, {
        ensureQueryData
      }, queryClientOptions);
      async function loadPets() {
        await optionsApi_pets_getPets.fetchQuery();
        await optionsApi_pets_findPetsByStatus.prefetchQuery();
        return optionsApi_pets_getPetById.ensureQueryData({
          parameters: {
            petId: 1
          }
        });
      }"
    `);
  });

  it('rewrites useQuery for explicit requestFn and baseUrl options without queryClient', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const requestFn = async () => ({ data: undefined, error: undefined });
const apiOptions = {
  requestFn,
  baseUrl: 'https://api.example.com',
};
const api = createAPIClient(apiOptions);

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
      const requestFn = async () => ({
        data: undefined,
        error: undefined
      });
      const apiOptions = {
        requestFn,
        baseUrl: 'https://api.example.com'
      };
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery
      }, apiOptions);
      export function App() {
        return api_pets_getPets.useQuery();
      }"
    `);
  });

  it('keeps distinct options and declarations for block-scoped shadowed clients in the same function', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

export function App(firstOptions: any, secondOptions: any) {
  const api = createAPIClient(firstOptions);
  const first = api.pets.getPets.useQuery();
  {
    const api = createAPIClient(secondOptions);
    const second = api.pets.getPets.useQuery();
    return [first, second];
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
      "import { qraftAPIClient } from "@openapi-qraft/react";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { getPets } from "./api/services/PetsService";
      export function App(firstOptions: any, secondOptions: any) {
        const api_pets_getPets = qraftAPIClient(getPets, {
          useQuery
        }, firstOptions);
        const first = api_pets_getPets.useQuery();
        {
          const api_pets_getPets = qraftAPIClient(getPets, {
            useQuery
          }, secondOptions);
          const second = api_pets_getPets.useQuery();
          return [first, second];
        }
      }"
    `);
  });

  it('splits explicit options containing pure unary expressions and function expressions across operations', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');

    const result = await transformQraftTreeShaking(
      `
import { createAPIClient } from './api';

const api = createAPIClient({
  retry: -1,
  timeout: void 0,
  requestFn: (schema: any, requestInfo: any) => fetch(requestInfo),
});

export function App() {
  const first = api.pets.getPets.useQuery();
  const second = api.pets.getPetById.useQuery({ path: { petId: 1 } });
  return [first, second];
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
      import { getPetById } from "./api/services/PetsService";
      const api_pets_getPets = qraftAPIClient(getPets, {
        useQuery
      }, {
        retry: -1,
        timeout: void 0,
        requestFn: (schema: any, requestInfo: any) => fetch(requestInfo)
      });
      const api_pets_getPetById = qraftAPIClient(getPetById, {
        useQuery
      }, {
        retry: -1,
        timeout: void 0,
        requestFn: (schema: any, requestInfo: any) => fetch(requestInfo)
      });
      export function App() {
        const first = api_pets_getPets.useQuery();
        const second = api_pets_getPetById.useQuery({
          path: {
            petId: 1
          }
        });
        return [first, second];
      }"
    `);
  });
});
