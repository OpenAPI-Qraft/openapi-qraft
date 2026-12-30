import type { paths } from './fixtures/api/index.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { requestFn } from '../index.js';
import { createAPIClient as createNonQueryableAPIClient } from './fixtures/api/index.js';
import { createAPIClient } from './fixtures/queryable-write-operations-api/index.js';

const baseUrl = 'https://api.sandbox.monite.com/v1';

describe('Queryable write operations', () => {
  it('queries writable operations with a specific body for useQuery', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const { result } = renderHook(
      () =>
        qraft.approvalPolicies.patchApprovalPoliciesId.useQuery({
          header: {
            'x-monite-version': '1',
            'x-monite-entity-id': '2',
          },
          path: {
            approval_policy_id: '2',
          },
          body: {
            name: 'New Name',
            description: 'New Description',
          },
        }),
      {
        wrapper: (props) => (
          <QueryClientProvider client={queryClient} {...props} />
        ),
      }
    );

    await waitFor(() => {
      expect(result.current.data).toEqual({
        id: '2',
        name: 'New Name',
        description: 'New Description',
      });
    });
  });

  it('queries writable operations with a specific body for useQueries', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const parameters = {
      header: {
        'x-monite-version': '1',
        'x-monite-entity-id': '2',
      },
      path: {
        approval_policy_id: '2',
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    };

    const queryKeyParameters = {
      ...parameters,
      body: {
        name: 'Another Name',
        description: 'Another Description',
      },
    };

    const queryKey =
      qraft.approvalPolicies.patchApprovalPoliciesId.getQueryKey(
        queryKeyParameters
      );

    const { result } = renderHook(
      () =>
        qraft.approvalPolicies.patchApprovalPoliciesId.useQueries({
          queries: [{ parameters }, { queryKey }],
        }),
      {
        wrapper: (props) => (
          <QueryClientProvider client={queryClient} {...props} />
        ),
      }
    );

    await waitFor(() => {
      expect(result.current[0]?.data).toEqual({
        id: '2',
        name: 'New Name',
        description: 'New Description',
      });
      expect(result.current[1]?.data).toEqual({
        id: '2',
        name: 'Another Name',
        description: 'Another Description',
      });
    });
  });

  it('queries writable operations with a specific body for useSuspenseQueries', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const parameters = {
      header: {
        'x-monite-version': '1',
        'x-monite-entity-id': '2',
      },
      path: {
        approval_policy_id: '2',
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    };

    const queryKeyParameters = {
      ...parameters,
      body: {
        name: 'Another Name',
        description: 'Another Description',
      },
    };

    const queryKey =
      qraft.approvalPolicies.patchApprovalPoliciesId.getQueryKey(
        queryKeyParameters
      );

    const hook = () => {
      try {
        return qraft.approvalPolicies.patchApprovalPoliciesId.useSuspenseQueries(
          {
            queries: [{ parameters }, { queryKey }],
          }
        );
      } catch (error) {
        return error as Promise<void>;
      }
    };

    const { result: resultWithErrorPromise } = renderHook(hook, {
      wrapper: (props) => (
        <QueryClientProvider client={queryClient} {...props} />
      ),
    });

    expect(resultWithErrorPromise.current).toBeInstanceOf(Promise);
    await resultWithErrorPromise.current;

    const { result: resultWithData } = renderHook(hook, {
      wrapper: (props) => (
        <QueryClientProvider client={queryClient} {...props} />
      ),
    });

    if (resultWithData.current instanceof Promise) {
      throw new Error('Promise should be resolved');
    }

    expect(resultWithData.current[0].data).toEqual({
      id: '2',
      name: 'New Name',
      description: 'New Description',
    });
    expect(resultWithData.current[1].data).toEqual({
      id: '2',
      name: 'Another Name',
      description: 'Another Description',
    });
  });

  it('queries writable operations with a specific body for fetchQuery', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const result =
      await qraft.approvalPolicies.patchApprovalPoliciesId.fetchQuery({
        parameters: {
          header: {
            'x-monite-version': '1',
            'x-monite-entity-id': '2',
          },
          path: {
            approval_policy_id: '2',
          },
          body: {
            name: 'New Name',
            description: 'New Description',
          },
        },
      });

    await waitFor(() => {
      expect(result).toEqual({
        id: '2',
        name: 'New Name',
        description: 'New Description',
      });
    });
  });

  it('queries writable operations with a specific body for fetchInfiniteQuery', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const result =
      await qraft.approvalPolicies.patchApprovalPoliciesId.fetchInfiniteQuery({
        parameters: {
          header: {
            'x-monite-version': '1',
            'x-monite-entity-id': '2',
          },
          path: {
            approval_policy_id: '2',
          },
          body: {
            name: 'New Name',
            description: 'New Description',
          },
        },
        initialPageParam: {
          body: {
            trigger: true,
          },
        },
        getNextPageParam: () => undefined,
      });

    await waitFor(() => {
      expect(result).toEqual({
        pageParams: [{ body: { trigger: true } }],
        pages: [
          {
            id: '2',
            name: 'New Name',
            description: 'New Description',
            trigger: true,
          },
        ],
      });
    });
  });

  it('queries writable operations with a specific body for query', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const result = await qraft.approvalPolicies.patchApprovalPoliciesId.query({
      parameters: {
        header: {
          'x-monite-version': '1',
          'x-monite-entity-id': '2',
        },
        path: {
          approval_policy_id: '2',
        },
        body: {
          name: 'New Name',
          description: 'New Description',
        },
      },
    });

    expect(result).toEqual({
      id: '2',
      name: 'New Name',
      description: 'New Description',
    });
  });

  it('queries writable operations with a specific body for infiniteQuery', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const result =
      await qraft.approvalPolicies.patchApprovalPoliciesId.infiniteQuery({
        parameters: {
          header: {
            'x-monite-version': '1',
            'x-monite-entity-id': '2',
          },
          path: {
            approval_policy_id: '2',
          },
          body: {
            name: 'New Name',
            description: 'New Description',
          },
        },
        initialPageParam: {
          body: {
            trigger: true,
          },
        },
        getNextPageParam: () => undefined,
      });

    expect(result).toEqual({
      pageParams: [{ body: { trigger: true } }],
      pages: [
        {
          id: '2',
          name: 'New Name',
          description: 'New Description',
          trigger: true,
        },
      ],
    });
  });

  it('queries writable operations without body', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const { result } = renderHook(() => qraft.files.deleteFiles.useQuery(), {
      wrapper: (props) => (
        <QueryClientProvider client={queryClient} {...props} />
      ),
    });

    await waitFor(() => {
      expect(result.current.data).toEqual({});
    });
  });

  it('queries writable operations without body but with query params', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const { result } = renderHook(
      () =>
        qraft.files.deleteFiles.useQuery({
          query: { all: true },
        }),
      {
        wrapper: (props) => (
          <QueryClientProvider client={queryClient} {...props} />
        ),
      }
    );

    await waitFor(() => {
      expect(result.current.data).toEqual({ query: { all: 'true' } });
    });
  });

  it('supports mutation function', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const body = {
      name: 'New Name',
      description: 'New Description',
    };

    const result = await qraft.approvalPolicies.patchApprovalPoliciesId({
      parameters: {
        header: {
          'x-monite-version': '1',
        },
        path: {
          approval_policy_id: '2',
        },
      },
      body,
    });

    await waitFor(() => {
      expect(result.data).toEqual({
        id: '2',
        name: 'New Name',
        description: 'New Description',
      });
    });

    qraft.approvalPolicies.patchApprovalPoliciesId({
      parameters: {
        header: {
          'x-monite-version': '1',
        },
        path: {
          approval_policy_id: '2',
        },
        // @ts-expect-error - `body` should not be allowed
        body,
      },
      body,
    });

    qraft.approvalPolicies.patchApprovalPoliciesId({
      parameters: {
        header: {
          'x-monite-version': '1',
        },
        path: {
          approval_policy_id: '2',
        },
      },
    });
  });

  it('supports getQueryKey for writable operations', () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const params = {
      header: {
        'x-monite-version': '1',
        'x-monite-entity-id': '2',
      },
      path: {
        approval_policy_id: '2',
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    };

    const queryKey =
      qraft.approvalPolicies.patchApprovalPoliciesId.getQueryKey(params);

    queryKey satisfies [
      typeof qraft.approvalPolicies.patchApprovalPoliciesId.schema,
      paths['/approval_policies/{approval_policy_id}']['patch']['parameters'] & {
        body: paths['/approval_policies/{approval_policy_id}']['patch']['requestBody']['content']['application/json'];
      },
    ];

    // @ts-expect-error - must not be infinite
    queryKey satisfies [
      typeof qraft.approvalPolicies.patchApprovalPoliciesId.schema & {
        infinite: true;
      },
      paths['/approval_policies/{approval_policy_id}']['patch']['parameters'] & {
        body: paths['/approval_policies/{approval_policy_id}']['patch']['requestBody']['content']['application/json'];
      },
    ];
    // @ts-expect-error - must not be never
    queryKey satisfies never;

    expect(queryKey[1]).toEqual(params);
  });

  it('supports getInfiniteQueryKey for writable operations', () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const params = {
      header: {
        'x-monite-version': '1',
        'x-monite-entity-id': '2',
      },
      path: {
        approval_policy_id: '2',
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    };

    const infiniteQueryKey =
      qraft.approvalPolicies.patchApprovalPoliciesId.getInfiniteQueryKey(
        params
      );

    infiniteQueryKey satisfies [
      typeof qraft.approvalPolicies.patchApprovalPoliciesId.schema & {
        infinite: true;
      },
      paths['/approval_policies/{approval_policy_id}']['patch']['parameters'] & {
        body: paths['/approval_policies/{approval_policy_id}']['patch']['requestBody']['content']['application/json'];
      },
    ];
    // @ts-expect-error - must not be never
    infiniteQueryKey satisfies never;

    expect(infiniteQueryKey[1]).toEqual(params);
  });

  it('supports getQueryState for writable operations', () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const params = {
      header: {
        'x-monite-version': '1',
        'x-monite-entity-id': '2',
      },
      path: {
        approval_policy_id: '2',
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    } as const;

    const result = {
      name: 'John',
      description: 'Bio',
      id: '1',
    } as const;

    qraft.approvalPolicies.patchApprovalPoliciesId.setQueryData(params, result);

    const state =
      qraft.approvalPolicies.patchApprovalPoliciesId.getQueryState(params);

    expect(state?.fetchStatus).toBeDefined();
    expect(state?.data).toEqual(result);

    state?.data satisfies
      | undefined
      | paths['/approval_policies/{approval_policy_id}']['patch']['responses']['200']['content']['application/json'];
    // @ts-expect-error - must not be never
    state?.data satisfies never;
  });

  it('invokes writable operations directly with queryKey, extracting body and omitting queryKey from requestInfo', async () => {
    const mockRequestFn = vi.fn().mockResolvedValue({
      data: {
        id: '2',
        name: 'New Name',
        description: 'New Description',
      },
      response: new Response(),
    });
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn: mockRequestFn,
      baseUrl,
      queryClient,
    });

    const queryKey = qraft.approvalPolicies.patchApprovalPoliciesId.getQueryKey(
      {
        header: {
          'x-monite-version': '1',
          'x-monite-entity-id': '2',
        },
        path: {
          approval_policy_id: '2',
        },
        body: {
          name: 'New Name',
          description: 'New Description',
        },
      }
    );

    const controller = new AbortController();
    const response = await qraft.approvalPolicies.patchApprovalPoliciesId({
      queryKey,
      signal: controller.signal,
      meta: { source: 'test' },
    });

    response.data satisfies
      | undefined
      | paths['/approval_policies/{approval_policy_id}']['patch']['responses']['200']['content']['application/json'];

    expect(mockRequestFn).toHaveBeenCalledTimes(1);
    const [calledSchema, calledRequestInfo] = mockRequestFn.mock.calls[0]!;
    expect(calledSchema).toEqual(queryKey[0]);
    expect(calledRequestInfo).toEqual({
      baseUrl,
      signal: controller.signal,
      meta: { source: 'test' },
      parameters: {
        header: {
          'x-monite-version': '1',
          'x-monite-entity-id': '2',
        },
        path: {
          approval_policy_id: '2',
        },
      },
      body: {
        name: 'New Name',
        description: 'New Description',
      },
    });
    expect('queryKey' in calledRequestInfo).toBe(false);
    expect('body' in calledRequestInfo.parameters).toBe(false);
  });

  it('invokes writable operations with queryKey end-to-end and enforces type constraints', async () => {
    const queryClient = new QueryClient();
    const qraft = createAPIClient({
      requestFn,
      baseUrl,
      queryClient,
    });

    const patchQueryKey =
      qraft.approvalPolicies.patchApprovalPoliciesId.getQueryKey({
        header: {
          'x-monite-version': '1',
          'x-monite-entity-id': '2',
        },
        path: {
          approval_policy_id: '2',
        },
        body: {
          name: 'New Name',
          description: 'New Description',
        },
      });

    const patchResult = await qraft.approvalPolicies.patchApprovalPoliciesId({
      queryKey: patchQueryKey,
    });

    expect(patchResult.data).toEqual({
      id: '2',
      name: 'New Name',
      description: 'New Description',
    });

    const deleteQueryKey = qraft.files.deleteFiles.getQueryKey({
      query: { all: true },
    });

    const deleteResult = await qraft.files.deleteFiles({
      queryKey: deleteQueryKey,
    });

    expect(deleteResult.data).toEqual({ query: { all: 'true' } });

    const deleteWithoutArgs = await qraft.files.deleteFiles();
    expect(deleteWithoutArgs.data).toEqual({});

    const deleteWithExplicitClient = await qraft.files.deleteFiles(
      { queryKey: deleteQueryKey },
      requestFn
    );
    expect(deleteWithExplicitClient.data).toEqual({ query: { all: 'true' } });

    const mockNoBodyRequestFn = vi.fn().mockResolvedValue({
      data: { query: { all: 'true' } },
      response: new Response(),
    });
    const customBaseUrl = 'https://override.example.com/v2';
    await qraft.files.deleteFiles(
      {
        queryKey: deleteQueryKey,
        baseUrl: customBaseUrl,
      },
      mockNoBodyRequestFn
    );
    expect(mockNoBodyRequestFn).toHaveBeenCalledTimes(1);
    const [noBodySchema, noBodyRequestInfo] =
      mockNoBodyRequestFn.mock.calls[0]!;
    expect(noBodySchema).toEqual(deleteQueryKey[0]);
    expect(noBodyRequestInfo).toEqual({
      baseUrl: customBaseUrl,
      parameters: { query: { all: true } },
    });
    expect('body' in noBodyRequestInfo).toBe(false);
    expect('queryKey' in noBodyRequestInfo).toBe(false);

    // Type-level assertions (not executed at runtime)
    if (false as boolean) {
      await qraft.files.deleteFiles(
        { queryKey: deleteQueryKey },
        (schema, opts) => {
          const _params = opts.parameters;
          void _params;
          return requestFn(schema, opts);
        }
      );

      const postFilesKey = qraft.files.postFiles.getQueryKey({
        body: new FormData(),
      });
      await qraft.files.postFiles({ queryKey: postFilesKey }, requestFn);

      const deletePolicyKey =
        qraft.approvalPolicies.deleteApprovalPoliciesId.getQueryKey({
          header: { 'x-monite-version': '1' },
          path: { approval_policy_id: '2' },
        });
      await qraft.approvalPolicies.deleteApprovalPoliciesId(
        { queryKey: deletePolicyKey },
        requestFn
      );

      const infinitePatchQueryKey =
        qraft.approvalPolicies.patchApprovalPoliciesId.getInfiniteQueryKey({
          header: {
            'x-monite-version': '1',
            'x-monite-entity-id': '2',
          },
          path: {
            approval_policy_id: '2',
          },
          body: {
            name: 'New Name',
            description: 'New Description',
          },
        });
      await qraft.approvalPolicies.patchApprovalPoliciesId({
        // @ts-expect-error - infinite query keys must not be accepted in direct invoke
        queryKey: infinitePatchQueryKey,
      });

      const otherQueryKey =
        qraft.approvalPolicies.getApprovalPoliciesId.getQueryKey({
          header: { 'x-monite-version': '1' },
          path: { approval_policy_id: '2' },
        });

      await qraft.approvalPolicies.patchApprovalPoliciesId({
        // @ts-expect-error - queryKey from a different operation must be rejected
        queryKey: otherQueryKey,
      });

      const queryKeyWithBody = {
        queryKey: patchQueryKey,
        body: { name: 'Conflict', description: 'Conflict' },
      };
      // @ts-expect-error - queryKey and body cannot be passed together
      await qraft.approvalPolicies.patchApprovalPoliciesId(queryKeyWithBody);

      const queryKeyWithParameters = {
        queryKey: patchQueryKey,
        parameters: {
          header: { 'x-monite-version': '1' },
          path: { approval_policy_id: '2' },
        },
      };
      await qraft.approvalPolicies.patchApprovalPoliciesId(
        // @ts-expect-error - queryKey and parameters cannot be passed together
        queryKeyWithParameters
      );

      const nonQueryableQraft = createNonQueryableAPIClient({
        requestFn,
        baseUrl,
        queryClient,
      });
      await nonQueryableQraft.approvalPolicies.patchApprovalPoliciesId({
        // @ts-expect-error - non-queryable write operations must not accept queryKey
        queryKey: patchQueryKey,
      });
    }
  });
});
