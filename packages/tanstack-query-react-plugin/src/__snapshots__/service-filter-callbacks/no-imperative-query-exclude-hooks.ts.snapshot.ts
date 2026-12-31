import type { paths } from "../openapi.js";
import type { DeepReadonly, InvalidateQueryFilters, IsFetchingQueryFilters, IsMutatingMutationFilters, MutationFiltersByMutationKey, MutationFiltersByParameters, MutationVariables, OperationError, OperationInfiniteData, PartialParameters, QueryFiltersByParameters, QueryFiltersByQueryKey, QueryFnOptions, QueryFnOptionsByParameters, QueryFnOptionsByQueryKey, RequestFnResponse, ServiceOperationEnsureInfiniteQueryDataOptions, ServiceOperationEnsureQueryDataOptions, ServiceOperationFetchInfiniteQueryOptions, ServiceOperationFetchInfiniteQueryVoidOption, ServiceOperationFetchQueryOptions, ServiceOperationInfiniteQueryFilterInput, ServiceOperationInfiniteQueryKey, ServiceOperationInfiniteQueryOptionsDefinedInput, ServiceOperationInfiniteQueryOptionsUndefinedInput, ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput, ServiceOperationMutationCacheBase, ServiceOperationMutationFilterResult, ServiceOperationMutationFnClientOptions, ServiceOperationMutationFnOptions, ServiceOperationMutationKey, ServiceOperationMutationOptionsInput, ServiceOperationQueryFilterResult, ServiceOperationQueryFnClientOptions, ServiceOperationQueryKey, ServiceOperationQueryOptionsDefinedInput, ServiceOperationQueryOptionsUndefinedInput, ServiceOperationQueryOptionsUnusedSkipTokenInput, ServiceOperationRegularQueryFilterInput, ServiceOperationTaggedInfiniteQueryKey, ServiceOperationTaggedQueryKey, QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";
import type { CancelOptions, DefinedInitialDataInfiniteOptions, DefinedInitialDataOptions, InvalidateOptions, Mutation, QueryFunction, QueryState, RefetchOptions, ResetOptions, SetDataOptions, UndefinedInitialDataInfiniteOptions, UndefinedInitialDataOptions, UnusedSkipTokenInfiniteOptions, UnusedSkipTokenOptions, Updater, UseMutationOptions } from "@tanstack/react-query";

export interface ItemsService {
    listItems: {
        /**/
        <TMeta extends Record<string, any>, TSignal extends AbortSignal = AbortSignal>(options: QueryFnOptionsByQueryKey<ListItemsSchema, ListItemsParameters, TMeta, TSignal> | (QueryFnOptionsByParameters<ListItemsParameters, TMeta, TSignal> | QueryFnOptions<TMeta, TSignal> | void), client?: (schema: ListItemsSchema, options: ServiceOperationQueryFnClientOptions<ListItemsParameters, TMeta, TSignal>) => Promise<RequestFnResponse<ListItemsData, OperationError<ListItemsError>>>): Promise<RequestFnResponse<ListItemsData, OperationError<ListItemsError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options without parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions();
         * const { data } = useQuery(options);
         * ```
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions({
         *     query: {
         *         cursor: cursor
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = ListItemsData>(parameters: ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options: ServiceOperationQueryOptionsDefinedInput<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>, TData>): DefinedInitialDataOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options without parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions();
         * const { data } = useQuery(options);
         * ```
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions({
         *     query: {
         *         cursor: cursor
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = ListItemsData>(parameters: ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options?: ServiceOperationQueryOptionsUnusedSkipTokenInput<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>, TData>): UnusedSkipTokenOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options without parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions();
         * const { data } = useQuery(options);
         * ```
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.listItems.queryOptions({
         *     query: {
         *         cursor: cursor
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = ListItemsData>(parameters: ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options?: ServiceOperationQueryOptionsUndefinedInput<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>, TData>): UndefinedInitialDataOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>>;
        /**
         * Creates type-safe TanStack Query infinite query options (`queryKey` and `queryFn`) for use with `useInfiniteQuery`, `useSuspenseInfiniteQuery`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryOptions|`infiniteQueryOptions(...)` documentation}
         *
         * @example Infinite query options
         * ```ts
         * const options = qraft.items.listItems.infiniteQueryOptions(undefined, {
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * });
         * const { data, fetchNextPage } = useInfiniteQuery(options);
         * ```
         */
        infiniteQueryOptions<TPageParam extends ListItemsParameters = ListItemsParameters, TData = OperationInfiniteData<ListItemsData, ListItemsParameters>>(parameters: ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options: ServiceOperationInfiniteQueryOptionsDefinedInput<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>, TData>): DefinedInitialDataInfiniteOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>, PartialParameters<DeepReadonly<TPageParam>>> & {
            queryFn?: QueryFunction<ListItemsData, ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>, PartialParameters<DeepReadonly<TPageParam>>>;
        };
        /**
         * Creates type-safe TanStack Query infinite query options (`queryKey` and `queryFn`) for use with `useInfiniteQuery`, `useSuspenseInfiniteQuery`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryOptions|`infiniteQueryOptions(...)` documentation}
         *
         * @example Infinite query options
         * ```ts
         * const options = qraft.items.listItems.infiniteQueryOptions(undefined, {
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * });
         * const { data, fetchNextPage } = useInfiniteQuery(options);
         * ```
         */
        infiniteQueryOptions<TPageParam extends ListItemsParameters = ListItemsParameters, TData = OperationInfiniteData<ListItemsData, ListItemsParameters>>(parameters: ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options: ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>, TData>): UnusedSkipTokenInfiniteOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>, PartialParameters<DeepReadonly<TPageParam>>>;
        /**
         * Creates type-safe TanStack Query infinite query options (`queryKey` and `queryFn`) for use with `useInfiniteQuery`, `useSuspenseInfiniteQuery`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryOptions|`infiniteQueryOptions(...)` documentation}
         *
         * @example Infinite query options
         * ```ts
         * const options = qraft.items.listItems.infiniteQueryOptions(undefined, {
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * });
         * const { data, fetchNextPage } = useInfiniteQuery(options);
         * ```
         */
        infiniteQueryOptions<TPageParam extends ListItemsParameters = ListItemsParameters, TData = OperationInfiniteData<ListItemsData, ListItemsParameters>>(parameters: ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void), options: ServiceOperationInfiniteQueryOptionsUndefinedInput<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>, TData>): UndefinedInitialDataInfiniteOptions<ListItemsData, OperationError<ListItemsError>, TData, ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>, PartialParameters<DeepReadonly<TPageParam>>>;
        /**
         * Creates type-safe TanStack Query filters (`queryKey` and filter options) for matching regular queries of this operation in `queryClient` methods or hooks.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryFilter|`queryFilter(...)` documentation}
         * @example Match all regular queries for this operation
         * ```ts
         * await queryClient.invalidateQueries(qraft.items.listItems.queryFilter());
         * ```
         * @example Match regular queries with specific parameters
         * ```ts
         * await queryClient.invalidateQueries(qraft.items.listItems.queryFilter({
         *     parameters: {
         *         query: {
         *             cursor: cursor
         *         }
         *     }
         * }));
         * ```
         */
        queryFilter(filters?: ServiceOperationRegularQueryFilterInput<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>>): ServiceOperationQueryFilterResult<ListItemsSchema, false, ListItemsParameters>;
        /**
         * Creates type-safe TanStack Query filters (`queryKey` and filter options) for matching infinite queries of this operation in `queryClient` methods or hooks.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryFilter|`infiniteQueryFilter(...)` documentation}
         * @example Match all infinite queries for this operation
         * ```ts
         * await queryClient.invalidateQueries(qraft.items.listItems.infiniteQueryFilter());
         * ```
         * @example Match infinite queries with specific parameters
         * ```ts
         * await queryClient.invalidateQueries(qraft.items.listItems.infiniteQueryFilter({
         *     parameters: {
         *         query: {
         *             cursor: cursor
         *         }
         *     }
         * }));
         * ```
         */
        infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>>): ServiceOperationQueryFilterResult<ListItemsSchema, true, ListItemsParameters>;
        /**/
        getQueryKey(parameters: DeepReadonly<ListItemsParameters> | void): ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>;
        /**/
        getInfiniteQueryKey(parameters: DeepReadonly<ListItemsParameters> | void): ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>;
        /**
         * Performs an asynchronous data fetching operation, caches the result, and returns the fetched data.
         * Useful for imperative fetching outside of React components or when fresh data is needed on demand.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/fetchQuery|`fetchQuery(...)` documentation}
         * @example Fetch query without parameters
         * ```ts
         * const data = await qraft.items.listItems.fetchQuery()
         * ```
         * @example Fetch query with parameters
         * ```ts
         * const data = await qraft.items.listItems.fetchQuery({
         *     parameters: {
         *         query: {
         *             cursor: cursor
         *         }
         *     }
         * })
         * ```
         */
        fetchQuery(options: ServiceOperationFetchQueryOptions<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>> | void): Promise<ListItemsData>;
        /**
         * Preloads and caches data before it is needed.
         * Resolves when the request completes without returning the cached data.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/prefetchQuery|`prefetchQuery(...)` documentation}
         * @example Prefetch query without parameters
         * ```ts
         * await qraft.items.listItems.prefetchQuery()
         * ```
         * @example Prefetch query with parameters
         * ```ts
         * await qraft.items.listItems.prefetchQuery({
         *     parameters: {
         *         query: {
         *             cursor: cursor
         *         }
         *     }
         * })
         * ```
         */
        prefetchQuery(options: ServiceOperationFetchQueryOptions<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>> | void): Promise<void>;
        /**
         * Returns existing cached data if available, or fetches and caches it otherwise.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/ensureQueryData|`ensureQueryData(...)` documentation}
         * @example Ensure query data without parameters
         * ```ts
         * const data = await qraft.items.listItems.ensureQueryData()
         * ```
         * @example Ensure query data with parameters
         * ```ts
         * const data = await qraft.items.listItems.ensureQueryData({
         *     parameters: {
         *         query: {
         *             cursor: cursor
         *         }
         *     }
         * })
         * ```
         */
        ensureQueryData(options: ServiceOperationEnsureQueryDataOptions<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>> | void): Promise<ListItemsData>;
        /**
         * Performs an asynchronous paginated data fetching operation, caches the pages, and returns the result.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/fetchInfiniteQuery|`fetchInfiniteQuery(...)` documentation}
         *
         * @example Fetch Infinite Query
         * ```ts
         * const data = await qraft.items.listItems.fetchInfiniteQuery({
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * })
         *
         * console.log(data.pages);
         * ```
         */
        fetchInfiniteQuery<TPageParam extends ListItemsParameters = ListItemsParameters>(options: ServiceOperationFetchInfiniteQueryOptions<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>> | ServiceOperationFetchInfiniteQueryVoidOption): Promise<OperationInfiniteData<ListItemsData, ListItemsParameters>>;
        /**
         * Preloads and caches paginated data before it is needed.
         * Resolves when the request completes without returning the cached pages.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/prefetchInfiniteQuery|`prefetchInfiniteQuery(...)` documentation}
         *
         * @example Prefetch Infinite Query
         * ```ts
         * await qraft.items.listItems.prefetchInfiniteQuery({
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * })
         * ```
         */
        prefetchInfiniteQuery<TPageParam extends ListItemsParameters = ListItemsParameters>(options: ServiceOperationFetchInfiniteQueryOptions<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>> | ServiceOperationFetchInfiniteQueryVoidOption): Promise<void>;
        /**
         * Returns existing cached paginated data if available, or fetches and caches it otherwise.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/ensureInfiniteQueryData|`ensureInfiniteQueryData(...)` documentation}
         *
         * @example Ensure Infinite Query Data
         * ```ts
         * const data = await qraft.items.listItems.ensureInfiniteQueryData({
         *     initialPageParam: {
         *         query: {
         *             cursor: initialCursor
         *         }
         *     },
         *     getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => getNextPageParams(lastPage)
         * })
         *
         * console.log(data.pages);
         * ```
         */
        ensureInfiniteQueryData<TPageParam extends ListItemsParameters = ListItemsParameters>(options: ServiceOperationEnsureInfiniteQueryDataOptions<ListItemsSchema, ListItemsData, ListItemsParameters, NoInfer<TPageParam>, OperationError<ListItemsError>> | ServiceOperationFetchInfiniteQueryVoidOption): Promise<OperationInfiniteData<ListItemsData, ListItemsParameters>>;
        /**/
        getQueryData(parameters: ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void)): ListItemsData | undefined;
        /**/
        getInfiniteQueryData(parameters: ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void)): OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined;
        /**/
        getQueriesData<TInfinite extends boolean = false>(filters?: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>): TInfinite extends true ? Array<[
            queryKey: ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>,
            data: OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined
        ]> : Array<[
            queryKey: ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>,
            data: ListItemsData | undefined
        ]>;
        /**/
        getQueryState(parameters: ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters> | (DeepReadonly<ListItemsParameters> | void)): QueryState<ListItemsData, OperationError<ListItemsError>> | undefined;
        /**/
        getInfiniteQueryState(parameters: DeepReadonly<ListItemsParameters> | ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters> | void): QueryState<OperationInfiniteData<ListItemsData, ListItemsParameters>, OperationError<ListItemsError>> | undefined;
        /**/
        setQueryData(parameters: (DeepReadonly<ListItemsParameters> | undefined) | ServiceOperationQueryKey<ListItemsSchema, ListItemsParameters>, updater: Updater<ListItemsData | undefined, DeepReadonly<ListItemsData> | undefined>, options?: SetDataOptions): ListItemsData | undefined;
        /**/
        setInfiniteQueryData(parameters: (DeepReadonly<ListItemsParameters> | undefined) | ServiceOperationInfiniteQueryKey<ListItemsSchema, ListItemsParameters>, updater: Updater<OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined, DeepReadonly<OperationInfiniteData<ListItemsData, ListItemsParameters>> | undefined>, options?: SetDataOptions): OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined;
        /**/
        setQueriesData<TInfinite extends boolean = false>(filters: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>, updater: TInfinite extends true ? Updater<OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined, DeepReadonly<OperationInfiniteData<ListItemsData, ListItemsParameters>> | undefined> : Updater<ListItemsData | undefined, DeepReadonly<ListItemsData> | undefined>, options?: SetDataOptions): TInfinite extends true ? Array<[
            queryKey: ServiceOperationTaggedInfiniteQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>,
            data: OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined
        ]> : Array<[
            queryKey: ServiceOperationTaggedQueryKey<ListItemsSchema, ListItemsParameters, ListItemsData, OperationError<ListItemsError>>,
            data: ListItemsData | undefined
        ]>;
        /**/
        invalidateQueries<TInfinite extends boolean = false>(filters?: InvalidateQueryFilters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>, options?: InvalidateOptions): Promise<void>;
        /**/
        refetchQueries<TInfinite extends boolean = false>(filters?: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>, options?: RefetchOptions): Promise<void>;
        /**/
        cancelQueries<TInfinite extends boolean = false>(filters?: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>, options?: CancelOptions): Promise<void>;
        /**/
        removeQueries<TInfinite extends boolean = false>(filters?: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>): void;
        /**/
        resetQueries<TInfinite extends boolean = false>(filters?: QueryFiltersByParameters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>> | QueryFiltersByQueryKey<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>, options?: ResetOptions): Promise<void>;
        /**/
        isFetching<TInfinite extends boolean = false>(filters?: IsFetchingQueryFilters<ListItemsSchema, ListItemsData, TInfinite, ListItemsParameters, OperationError<ListItemsError>>): number;
        schema: ListItemsSchema;
        types: {
            parameters: ListItemsParameters;
            data: ListItemsData;
            error: ListItemsError;
        };
    };
    createItem: {
        /**/
        <TMeta extends Record<string, any>, TSignal extends AbortSignal = AbortSignal>(options: ServiceOperationMutationFnOptions<CreateItemBody, CreateItemParameters, TMeta, TSignal>, client?: (schema: CreateItemSchema, options: ServiceOperationMutationFnClientOptions<CreateItemBody, CreateItemParameters, TMeta, TSignal>) => Promise<RequestFnResponse<CreateItemData, OperationError<CreateItemError>>>): Promise<RequestFnResponse<CreateItemData, OperationError<CreateItemError>>>;
        /**
         * Creates type-safe TanStack Query mutation options (`mutationKey` and `mutationFn`) for use with `useMutation`.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationOptions|`mutationOptions(...)` documentation}
         * @example Mutation options with predefined parameters, e.g., for updating
         * ```ts
         * const options = qraft.items.createItem.mutationOptions({
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * const { mutate } = useMutation(options);
         * mutate(body);
         * ```
         * @example Mutation options without predefined parameters, e.g., for creating
         * ```ts
         * const options = qraft.items.createItem.mutationOptions();
         * const { mutate } = useMutation(options);
         * mutate({
         *     body: bodyPayload,
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * ```
         */
        mutationOptions<TVariables extends CreateItemBody, TContext = unknown>(parameters: DeepReadonly<CreateItemParameters>, options?: ServiceOperationMutationOptionsInput<CreateItemSchema, CreateItemData, CreateItemParameters, TVariables, OperationError<CreateItemError>, TContext>): UseMutationOptions<CreateItemData, OperationError<CreateItemError>, TVariables, TContext> & {
            mutationKey: ServiceOperationMutationKey<CreateItemSchema, CreateItemParameters>;
        };
        /**
         * Creates type-safe TanStack Query mutation options (`mutationKey` and `mutationFn`) for use with `useMutation`.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationOptions|`mutationOptions(...)` documentation}
         * @example Mutation options with predefined parameters, e.g., for updating
         * ```ts
         * const options = qraft.items.createItem.mutationOptions({
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * const { mutate } = useMutation(options);
         * mutate(body);
         * ```
         * @example Mutation options without predefined parameters, e.g., for creating
         * ```ts
         * const options = qraft.items.createItem.mutationOptions();
         * const { mutate } = useMutation(options);
         * mutate({
         *     body: bodyPayload,
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * ```
         */
        mutationOptions<TVariables extends MutationVariables<CreateItemBody, CreateItemParameters>, TContext = unknown>(parameters?: void, options?: ServiceOperationMutationOptionsInput<CreateItemSchema, CreateItemData, CreateItemParameters, TVariables, OperationError<CreateItemError>, TContext>): UseMutationOptions<CreateItemData, OperationError<CreateItemError>, TVariables, TContext> & {
            mutationKey: ServiceOperationMutationKey<CreateItemSchema, CreateItemParameters>;
        };
        /**
         * Creates type-safe TanStack Query mutation filters (`mutationKey` and filter options) for matching mutations of this operation in `queryClient` methods or hooks.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationFilter|`mutationFilter(...)` documentation}
         * @example Match all mutations for this operation
         * ```ts
         * const count = queryClient.isMutating(qraft.items.createItem.mutationFilter());
         * ```
         * @example Match mutations with specific parameters
         * ```ts
         * const count = queryClient.isMutating(qraft.items.createItem.mutationFilter({
         *     parameters: {
         *         query: {
         *             workspaceId: workspaceId
         *         }
         *     }
         * }));
         * ```
         */
        mutationFilter<TContext = unknown>(filters?: MutationFiltersByParameters<CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext> | MutationFiltersByMutationKey<CreateItemSchema, CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext>): ServiceOperationMutationFilterResult<CreateItemSchema, CreateItemParameters>;
        /**/
        getMutationKey(parameters: DeepReadonly<CreateItemParameters> | void): ServiceOperationMutationKey<CreateItemSchema, CreateItemParameters>;
        /**/
        isMutating<TContext = unknown>(filters?: IsMutatingMutationFilters<CreateItemSchema, CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext>): number;
        /**
         * Returns a `MutationCache` object that provides access to mutation cache operations
         * for the specific endpoint.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/getMutationCache|`getMutationCache(...)` documentation}
         *
         * @example Find a mutation with specific parameters
         * ```ts
         * const mutationCache = qraft.items.createItem.getMutationCache();
         * const mutation = mutationCache.find({
         *     parameters: {
         *         query: {
         *             workspaceId: workspaceId
         *         }
         *     }
         * });
         * ```
         *
         * @example Find all mutations for the endpoint
         * ```ts
         * const mutationCache = qraft.items.createItem.getMutationCache();
         * const mutations = mutationCache.findAll();
         * ```
         */
        getMutationCache(): ServiceOperationMutationCacheBase & {
            find<TContext = unknown>(filters: MutationFiltersByParameters<CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext> | MutationFiltersByMutationKey<CreateItemSchema, CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext>): Mutation<CreateItemData, OperationError<CreateItemError>, MutationVariables<CreateItemBody, CreateItemParameters>, TContext> | undefined;
            findAll<TContext = unknown>(filters?: MutationFiltersByParameters<CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext> | MutationFiltersByMutationKey<CreateItemSchema, CreateItemBody, CreateItemData, CreateItemParameters, OperationError<CreateItemError>, TContext>): Array<Mutation<CreateItemData, OperationError<CreateItemError>, MutationVariables<CreateItemBody, CreateItemParameters>, TContext>>;
        };
        schema: CreateItemSchema;
        types: {
            parameters: CreateItemParameters;
            data: CreateItemData;
            error: CreateItemError;
            body: CreateItemBody;
        };
    };
    deleteItem: {
        /**/
        <TMeta extends Record<string, any>, TSignal extends AbortSignal = AbortSignal>(options: ServiceOperationMutationFnOptions<DeleteItemBody, DeleteItemParameters, TMeta, TSignal>, client?: (schema: DeleteItemSchema, options: ServiceOperationMutationFnClientOptions<DeleteItemBody, DeleteItemParameters, TMeta, TSignal>) => Promise<RequestFnResponse<DeleteItemData, OperationError<DeleteItemError>>>): Promise<RequestFnResponse<DeleteItemData, OperationError<DeleteItemError>>>;
        /**
         * Creates type-safe TanStack Query mutation options (`mutationKey` and `mutationFn`) for use with `useMutation`.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationOptions|`mutationOptions(...)` documentation}
         * @example Mutation options with predefined parameters, e.g., for updating
         * ```ts
         * const options = qraft.items.deleteItem.mutationOptions({
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * const { mutate } = useMutation(options);
         * mutate(body);
         * ```
         * @example Mutation options without predefined parameters, e.g., for creating
         * ```ts
         * const options = qraft.items.deleteItem.mutationOptions();
         * const { mutate } = useMutation(options);
         * mutate({
         *     body: bodyPayload,
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * ```
         */
        mutationOptions<TVariables extends DeleteItemBody, TContext = unknown>(parameters: DeepReadonly<DeleteItemParameters>, options?: ServiceOperationMutationOptionsInput<DeleteItemSchema, DeleteItemData, DeleteItemParameters, TVariables | void, OperationError<DeleteItemError>, TContext>): UseMutationOptions<DeleteItemData, OperationError<DeleteItemError>, TVariables | void, TContext> & {
            mutationKey: ServiceOperationMutationKey<DeleteItemSchema, DeleteItemParameters>;
        };
        /**
         * Creates type-safe TanStack Query mutation options (`mutationKey` and `mutationFn`) for use with `useMutation`.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationOptions|`mutationOptions(...)` documentation}
         * @example Mutation options with predefined parameters, e.g., for updating
         * ```ts
         * const options = qraft.items.deleteItem.mutationOptions({
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * const { mutate } = useMutation(options);
         * mutate(body);
         * ```
         * @example Mutation options without predefined parameters, e.g., for creating
         * ```ts
         * const options = qraft.items.deleteItem.mutationOptions();
         * const { mutate } = useMutation(options);
         * mutate({
         *     body: bodyPayload,
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * ```
         */
        mutationOptions<TVariables extends MutationVariables<DeleteItemBody, DeleteItemParameters>, TContext = unknown>(parameters?: void, options?: ServiceOperationMutationOptionsInput<DeleteItemSchema, DeleteItemData, DeleteItemParameters, TVariables, OperationError<DeleteItemError>, TContext>): UseMutationOptions<DeleteItemData, OperationError<DeleteItemError>, TVariables, TContext> & {
            mutationKey: ServiceOperationMutationKey<DeleteItemSchema, DeleteItemParameters>;
        };
        /**
         * Creates type-safe TanStack Query mutation filters (`mutationKey` and filter options) for matching mutations of this operation in `queryClient` methods or hooks.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationFilter|`mutationFilter(...)` documentation}
         * @example Match all mutations for this operation
         * ```ts
         * const count = queryClient.isMutating(qraft.items.deleteItem.mutationFilter());
         * ```
         * @example Match mutations with specific parameters
         * ```ts
         * const count = queryClient.isMutating(qraft.items.deleteItem.mutationFilter({
         *     parameters: {
         *         path: {
         *             itemId: itemId
         *         }
         *     }
         * }));
         * ```
         */
        mutationFilter<TContext = unknown>(filters?: MutationFiltersByParameters<DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext> | MutationFiltersByMutationKey<DeleteItemSchema, DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext>): ServiceOperationMutationFilterResult<DeleteItemSchema, DeleteItemParameters>;
        /**/
        getMutationKey(parameters: DeepReadonly<DeleteItemParameters> | void): ServiceOperationMutationKey<DeleteItemSchema, DeleteItemParameters>;
        /**/
        isMutating<TContext = unknown>(filters?: IsMutatingMutationFilters<DeleteItemSchema, DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext>): number;
        /**
         * Returns a `MutationCache` object that provides access to mutation cache operations
         * for the specific endpoint.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/query-client/getMutationCache|`getMutationCache(...)` documentation}
         *
         * @example Find a mutation with specific parameters
         * ```ts
         * const mutationCache = qraft.items.deleteItem.getMutationCache();
         * const mutation = mutationCache.find({
         *     parameters: {
         *         path: {
         *             itemId: itemId
         *         }
         *     }
         * });
         * ```
         *
         * @example Find all mutations for the endpoint
         * ```ts
         * const mutationCache = qraft.items.deleteItem.getMutationCache();
         * const mutations = mutationCache.findAll();
         * ```
         */
        getMutationCache(): ServiceOperationMutationCacheBase & {
            find<TContext = unknown>(filters: MutationFiltersByParameters<DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext> | MutationFiltersByMutationKey<DeleteItemSchema, DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext>): Mutation<DeleteItemData, OperationError<DeleteItemError>, MutationVariables<DeleteItemBody, DeleteItemParameters>, TContext> | undefined;
            findAll<TContext = unknown>(filters?: MutationFiltersByParameters<DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext> | MutationFiltersByMutationKey<DeleteItemSchema, DeleteItemBody, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TContext>): Array<Mutation<DeleteItemData, OperationError<DeleteItemError>, MutationVariables<DeleteItemBody, DeleteItemParameters>, TContext>>;
        };
        schema: DeleteItemSchema;
        types: {
            parameters: DeleteItemParameters;
            data: DeleteItemData;
            error: DeleteItemError;
            body: DeleteItemBody;
        };
    };
}

const listItemsSchema = {
    method: "get",
    url: "/items"
} as const;
type ListItemsSchema = typeof listItemsSchema;
export const listItems = {
    schema: listItemsSchema
} as QraftServiceOperation<ListItemsSchema, ItemsService, "listItems">;

const createItemSchema = {
    method: "post",
    url: "/items",
    mediaType: ["application/json"]
} as const;
type CreateItemSchema = typeof createItemSchema;
export const createItem = {
    schema: createItemSchema
} as QraftServiceOperation<CreateItemSchema, ItemsService, "createItem">;

const deleteItemSchema = {
    method: "delete",
    url: "/items/{itemId}"
} as const;
type DeleteItemSchema = typeof deleteItemSchema;
export const deleteItem = {
    schema: deleteItemSchema
} as QraftServiceOperation<DeleteItemSchema, ItemsService, "deleteItem">;

/** @deprecated Import individual operations directly from this module instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */
export const itemsService = {
    listItems,
    createItem,
    deleteItem
} as const;

type ListItemsParameters = paths["/items"]["get"]["parameters"];
type ListItemsData = paths["/items"]["get"]["responses"]["200"]["content"]["application/json"];
type ListItemsError = paths["/items"]["get"]["responses"]["400"]["content"]["application/json"];

type CreateItemParameters = paths["/items"]["post"]["parameters"];
type CreateItemData = paths["/items"]["post"]["responses"]["201"]["content"]["application/json"];
type CreateItemError = paths["/items"]["post"]["responses"]["422"]["content"]["application/json"];
type CreateItemBody = paths["/items"]["post"]["requestBody"]["content"]["application/json"];

type DeleteItemParameters = paths["/items/{itemId}"]["delete"]["parameters"];
type DeleteItemData = paths["/items/{itemId}"]["delete"]["responses"]["200"]["content"]["application/json"];
type DeleteItemError = unknown;
type DeleteItemBody = undefined;
