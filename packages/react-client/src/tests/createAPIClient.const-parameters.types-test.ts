import type {
  OperationError,
  OperationInfiniteData,
  ServiceOperationEnsureInfiniteQueryDataOptions,
  ServiceOperationFetchInfiniteQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationImperativeInfiniteQueryOptions } from '@openapi-qraft/tanstack-query-react-types/imperative-query';
import { QueryClient } from '@tanstack/react-query';
import { requestFn } from '../index.js';
import { createAPIClient } from './fixtures/api/index.js';

/**
 * Tests for correct parameter usage
 */

// Create client with only QueryClient
const createBasicClient = () =>
  createAPIClient({
    queryClient: new QueryClient(),
  });

// Create client with a full set of parameters
const createFullClient = () =>
  createAPIClient({
    queryClient: new QueryClient(),
    requestFn: requestFn,
    baseUrl: 'https://example.com',
  });

// 1. Inline parameters
{
  const qraft = createBasicClient();

  // 1.1 Regular inline parameters
  qraft.files.getFiles.setQueryData(
    {
      query: { id__in: ['1', '2'] },
      header: {
        'x-monite-version': 'current',
      },
    },
    { query: { id__in: ['1'] } }
  );

  qraft.files.getFiles.getQueryData({
    query: { id__in: ['1'] },
    header: {
      'x-monite-version': 'current',
    },
  });

  // 1.2 Const inline parameters (as const)
  qraft.files.getFiles.setQueryData(
    {
      query: { id__in: ['1', '2'] },
      header: {
        'x-monite-version': 'current',
      },
    } as const,
    { query: { id__in: ['1'] } } as const
  );

  qraft.files.getFiles.getQueryData({
    query: { id__in: ['1'] },
    header: {
      'x-monite-version': 'current',
    },
  } as const);
}

// 2. External mutable parameters
{
  const qraft = createFullClient();

  const parameters = {
    query: { id__in: ['1', '2'] },
    header: {
      'x-monite-version': 'current',
    },
  };

  const data = { query: { id__in: ['1'] } };

  qraft.files.getFiles.setQueryData(parameters, data);
  qraft.files.getFiles.setInfiniteQueryData(parameters, (pages) => ({
    pages: [...(pages?.pages ?? []), data],
    pageParams: [...(pages?.pageParams ?? []), {}],
  }));
  qraft.files.getFiles.getQueryData(parameters);
  qraft.files.getFiles.useQuery(parameters);
  qraft.files.getFiles.useInfiniteQuery(parameters, {
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });
  qraft.files.getFiles.useSuspenseInfiniteQuery(parameters, {
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });
  void qraft.files.getFiles.fetchQuery({ parameters });
  void qraft.files.getFiles.fetchInfiniteQuery({
    parameters,
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });
  void qraft.files.getFiles({ parameters });
}

// 3. External const parameters (as const)
{
  const qraft = createFullClient();

  const parameters = {
    query: { id__in: ['1', '2'] },
    header: {
      'x-monite-version': 'current',
    },
  } as const;

  const data = { query: { id__in: ['1'] } } as const;
  const pageParam = {
    query: { id__in: ['1'] },
  } as const;

  // 3.1 getFiles methods
  qraft.files.getFiles.setQueryData(parameters, data);
  qraft.files.getFiles.setInfiniteQueryData(parameters, (pages) => ({
    pages: [...(pages?.pages ?? []), data],
    pageParams: [...(pages?.pageParams ?? []), {}],
  }));
  qraft.files.getFiles.getQueryData(parameters);
  qraft.files.getFiles.useQuery(parameters);
  qraft.files.getFiles.useInfiniteQuery(parameters, {
    initialPageParam: pageParam,
    getNextPageParam: () => pageParam,
    getPreviousPageParam: () => pageParam,
  });
  qraft.files.getFiles.useSuspenseInfiniteQuery(parameters, {
    initialPageParam: pageParam,
    getNextPageParam: () => pageParam,
    getPreviousPageParam: () => pageParam,
  });
  void qraft.files.getFiles.fetchQuery({ parameters });
  void qraft.files.getFiles.fetchInfiniteQuery({
    parameters,
    initialPageParam: pageParam,
    getNextPageParam: (lastPage) => {
      lastPage satisfies typeof qraft.files.getFiles.types.data;
      // @ts-expect-error - lastPage should not be never or any
      lastPage satisfies never;
      return pageParam;
    },
  });
  void qraft.files.getFiles.fetchInfiniteQuery({
    parameters,
    initialPageParam: pageParam,
    getNextPageParam: () => undefined,
    queryFn: (ctx) => {
      void (ctx.pageParam.query?.id__in satisfies
        | readonly string[]
        | undefined);
      // @ts-expect-error - pageParam should not be never or any
      ctx.pageParam satisfies never;
      return { query: { id__in: ['1'] } };
    },
  });
  void (qraft.files.getFiles.prefetchInfiniteQuery({
    parameters,
    initialPageParam: pageParam,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return pageParam;
    },
    queryFn: ({ pageParam: fnPageParam }) => {
      fnPageParam.query?.id__in satisfies readonly string[] | undefined;
      return { query: { id__in: ['1'] } };
    },
  }) satisfies Promise<void>);
  void (qraft.files.getFiles.ensureInfiniteQueryData({
    parameters,
    initialPageParam: pageParam,
    revalidateIfStale: true,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return pageParam;
    },
    queryFn: ({ pageParam: fnPageParam }) => {
      fnPageParam.query?.id__in satisfies readonly string[] | undefined;
      return { query: { id__in: ['1'] } };
    },
  }) satisfies Promise<
    OperationInfiniteData<
      typeof qraft.files.getFiles.types.data,
      typeof qraft.files.getFiles.types.parameters
    >
  >);
  void qraft.files.getFiles({ parameters });

  // 3.2 findAll methods
  void qraft.files.findAll.fetchQuery({ parameters });
  void qraft.files.findAll.fetchQuery();
  void qraft.files.findAll.fetchQuery({});

  qraft.files.findAll.useQuery();
  qraft.files.findAll.useInfiniteQuery(parameters, {
    initialPageParam: pageParam,
    getNextPageParam: () => pageParam,
    getPreviousPageParam: () => pageParam,
  });
  qraft.files.findAll.useSuspenseInfiniteQuery(parameters, {
    initialPageParam: pageParam,
    getNextPageParam: () => pageParam,
    getPreviousPageParam: () => pageParam,
  });
  void qraft.files.findAll.fetchInfiniteQuery({
    pages: 1,
    parameters,
    getNextPageParam: () => pageParam,
  });
  void qraft.files.findAll.fetchInfiniteQuery({
    pages: 1,
    getNextPageParam: () => pageParam,
  });
  void qraft.files.findAll.fetchInfiniteQuery({
    initialPageParam: pageParam,
    getNextPageParam: (lastPage) => {
      lastPage satisfies typeof qraft.files.findAll.types.data;
      // @ts-expect-error - lastPage should not be never or any
      lastPage satisfies never;
      return pageParam;
    },
  });
  // @ts-expect-error - getNextPageParam is required in TanStack Query 5.108.1+
  void qraft.files.findAll.fetchInfiniteQuery({});
  // @ts-expect-error - getNextPageParam is required in TanStack Query 5.108.1+
  void qraft.files.findAll.fetchInfiniteQuery();
}

// 4. Tests for useMutation
{
  const qraft = createFullClient();

  const parameters = { query: { all: true } } as const;
  qraft.files.deleteFiles.useMutation(parameters);
  void qraft.files.deleteFiles({ parameters });
}

/**
 * Tests for incorrect usage (type checking)
 */

// 5. Incorrect parameters
{
  const qraft = createBasicClient();

  qraft.files.getFiles.setQueryData(
    {
      // @ts-expect-error - OK, incorrect usage
      query: { id__in: [1, 2] },
      header: {
        // @ts-expect-error - OK, incorrect usage
        'x-monite-version': true,
      },
    },
    { query: { id__in: ['1'] } }
  );
  qraft.files.getFiles.getQueryData({
    // @ts-expect-error - OK, incorrect usage
    query: { id__in: [1, 2] },
    header: {
      // @ts-expect-error - OK, incorrect usage
      'x-monite-version': true,
    },
  });
  qraft.files.getFiles.setQueryData(
    {
      query: { id__in: ['1', '2'] },
      header: {
        'x-monite-version': 'current',
      },
    } as const,
    {
      query: {
        // @ts-expect-error - OK, incorrect usage
        id__in: [1],
      },
    } as const
  );

  const parameters = {
    query: { id__in: ['1', '2'] },
    header: { 'x-monite-version': '1.0.0' },
  } as const;

  // @ts-expect-error - OK, incorrect usage (not existing method)
  qraft.files.getFiles.useQuery(parameters);
  // @ts-expect-error - OK, incorrect usage (not existing method)
  qraft.files.getFiles.useInfiniteQuery(parameters, {
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });
  // @ts-expect-error - OK, incorrect usage (not existing method)
  void qraft.files.getFiles.fetchQuery({ parameters });
  // @ts-expect-error - OK, incorrect usage (not existing method)
  void qraft.files.getFiles.fetchInfiniteQuery({
    parameters,
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });
}

// 6. Incorrect method usage with parameters
{
  const qraft = createFullClient();

  const parameters = {
    query: { id__in: ['1', '2'] },
    header: { 'x-monite-version': '1.0.0' },
  } as const;

  // @ts-expect-error - OK, incorrect usage
  void qraft.files.getFiles.fetchInfiniteQuery({ parameters });
  // @ts-expect-error - OK, incorrect usage
  void qraft.files.getFiles.fetchInfiniteQuery({
    // initialPageParam: parameters, // OK, incorrect usage
    parameters,
    getNextPageParam: () => parameters,
  });

  // @ts-expect-error - OK, incorrect usage (not existing method)
  qraft.files.getFiles.useQuery();
  // @ts-expect-error - OK, incorrect usage (not existing method)
  qraft.files.getFiles.useInfiniteQuery();
  // @ts-expect-error - OK, incorrect usage (not existing method)
  void qraft.files.getFiles.fetchQuery({});
  // @ts-expect-error - OK, incorrect usage (not existing method)
  void qraft.files.getFiles.fetchInfiniteQuery({});
}

// 7. Additional incorrect usage checks
{
  const qraft = createFullClient();

  const parameters = { query: { id__in: ['1', '2'] } } as const;

  // @ts-expect-error - OK, incorrect usage
  void qraft.files.findAll.fetchInfiniteQuery({
    // getNextPageParam: () => parameters, // OK, incorrect usage
    pages: 1,
    parameters,
  });
}

// 8. Imperative query and infiniteQuery with const parameters (5.108.1+)
{
  const qraft = createFullClient();

  const constParameters = {
    query: { id__in: ['1', '2'] },
    header: { 'x-monite-version': '1.0.0' },
  } as const;

  void (qraft.files.getFiles.query({
    parameters: constParameters,
    staleTime: 'static',
    select: (data) => data.query?.id__in?.length ?? 0,
  }) satisfies Promise<number>);

  void qraft.files.findAll.query();
  void qraft.files.findAll.query({
    staleTime: 'static',
    select: (data) => data.data.length,
  });

  // @ts-expect-error - required parameters cannot be omitted for getFiles.query
  void qraft.files.getFiles.query();

  void (qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: {
      query: { id__in: ['1'] },
    } as const,
    pages: 2,
    staleTime: 'static',
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return undefined;
    },
    select: (data) => data.pages.length,
  }) satisfies Promise<number>);

  void qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: constParameters,
    getNextPageParam: () => undefined,
    queryFn: ({ pageParam }) => {
      pageParam.query?.id__in satisfies readonly string[] | undefined;
      return Promise.resolve({});
    },
  });

  // NoInfer prevents initialPageParam literal/partial keys from narrowing TPageParam
  void qraft.files.findAll.infiniteQuery({
    initialPageParam: {
      query: { id__in: ['1'] },
    } as const,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return {
        query: {
          id__in: ['2'],
        },
      };
    },
    queryFn: ({ pageParam }) => {
      pageParam.query?.id__in satisfies readonly string[] | undefined;
      return Promise.resolve({ data: [] });
    },
  });

  void qraft.files.findAll.infiniteQuery({
    initialPageParam: {},
    getNextPageParam: () => ({
      query: { id__in: ['2'] },
    }),
  });

  void qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: {
      query: { id__in: ['1'] },
    } as const,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      lastPageParam.query?.page satisfies string | undefined;
      return {
        query: {
          id__in: ['2'],
          page: '2',
        },
      };
    },
    queryFn: ({ pageParam }) => {
      pageParam.query?.page satisfies string | undefined;
      return Promise.resolve({});
    },
  });

  void qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: {},
    getNextPageParam: () => ({
      query: { page: '2' },
    }),
  });

  // @ts-expect-error - getNextPageParam is required in infiniteQuery
  void qraft.files.findAll.infiniteQuery();
  // @ts-expect-error - getNextPageParam is required in infiniteQuery
  void qraft.files.findAll.infiniteQuery({});
  // @ts-expect-error - getNextPageParam is required in infiniteQuery
  void qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: constParameters,
  });

  void (qraft.files.getFiles.infiniteQuery({
    parameters: constParameters,
    initialPageParam: {
      query: { id__in: ['1'] },
    } as const,
    getNextPageParam: () => undefined,
  }) satisfies Promise<
    OperationInfiniteData<
      typeof qraft.files.getFiles.types.data,
      typeof qraft.files.getFiles.types.parameters
    >
  >);

  const directPageParam = {
    query: { id__in: ['1'] },
  } as const;

  const directFetchInfiniteOptions: ServiceOperationFetchInfiniteQueryOptions<
    typeof qraft.files.getFiles.schema,
    typeof qraft.files.getFiles.types.data,
    typeof qraft.files.getFiles.types.parameters,
    typeof qraft.files.getFiles.types.parameters,
    OperationError<typeof qraft.files.getFiles.types.error>
  > = {
    parameters: constParameters,
    initialPageParam: directPageParam,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return directPageParam;
    },
  };

  const directEnsureInfiniteOptions: ServiceOperationEnsureInfiniteQueryDataOptions<
    typeof qraft.files.getFiles.schema,
    typeof qraft.files.getFiles.types.data,
    typeof qraft.files.getFiles.types.parameters,
    typeof qraft.files.getFiles.types.parameters,
    OperationError<typeof qraft.files.getFiles.types.error>
  > = {
    parameters: constParameters,
    initialPageParam: directPageParam,
    revalidateIfStale: true,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return directPageParam;
    },
  };

  const directImperativeInfiniteOptions: ServiceOperationImperativeInfiniteQueryOptions<
    typeof qraft.files.getFiles.schema,
    typeof qraft.files.getFiles.types.data,
    typeof qraft.files.getFiles.types.parameters,
    typeof qraft.files.getFiles.types.parameters,
    OperationError<typeof qraft.files.getFiles.types.error>
  > = {
    parameters: constParameters,
    initialPageParam: directPageParam,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return directPageParam;
    },
  };

  type NarrowGetFilesParameters = {
    header: { 'x-monite-version': '1.0.0' };
    query: { id__in: ('1' | '2')[]; page: 'p1' | 'p2' };
  };

  const directNarrowImperativeInfiniteOptions: ServiceOperationImperativeInfiniteQueryOptions<
    typeof qraft.files.getFiles.schema,
    typeof qraft.files.getFiles.types.data,
    typeof qraft.files.getFiles.types.parameters,
    NarrowGetFilesParameters,
    OperationError<typeof qraft.files.getFiles.types.error>
  > = {
    parameters: constParameters,
    initialPageParam: { query: { page: 'p1' } },
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.page satisfies 'p1' | 'p2' | undefined;
      return { query: { page: 'p2' } };
    },
  };

  void (qraft.files.getFiles.infiniteQuery<NarrowGetFilesParameters>(
    directNarrowImperativeInfiniteOptions
  ) satisfies Promise<
    OperationInfiniteData<
      typeof qraft.files.getFiles.types.data,
      typeof qraft.files.getFiles.types.parameters
    >
  >);

  void [
    directFetchInfiniteOptions,
    directEnsureInfiniteOptions,
    directImperativeInfiniteOptions,
  ];
}
