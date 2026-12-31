import type { paths } from "../openapi.js";
import type { DeepReadonly, MutationVariables, OperationError, OperationInfiniteData, PartialParameters, RequestFnResponse, ServiceOperationInfiniteQueryKey, ServiceOperationInfiniteQueryOptionsDefinedInput, ServiceOperationInfiniteQueryOptionsUndefinedInput, ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput, ServiceOperationMutationFnClientOptions, ServiceOperationMutationFnOptions, ServiceOperationMutationKey, ServiceOperationMutationOptionsInput, ServiceOperationQueryKey, ServiceOperationQueryOptionsDefinedInput, ServiceOperationQueryOptionsUndefinedInput, ServiceOperationQueryOptionsUnusedSkipTokenInput, ServiceOperationTaggedInfiniteQueryKey, ServiceOperationTaggedQueryKey, QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";
import type { DefinedInitialDataInfiniteOptions, DefinedInitialDataOptions, QueryFunction, UndefinedInitialDataInfiniteOptions, UndefinedInitialDataOptions, UnusedSkipTokenInfiniteOptions, UnusedSkipTokenOptions, UseMutationOptions } from "@tanstack/react-query";

export interface ItemsService {
    listItems: {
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
        schema: CreateItemSchema;
        types: {
            parameters: CreateItemParameters;
            data: CreateItemData;
            error: CreateItemError;
            body: CreateItemBody;
        };
    };
    deleteItem: {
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
