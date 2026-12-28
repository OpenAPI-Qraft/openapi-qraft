import type { paths } from "../openapi.js";
import type { DeepReadonly, OperationError, ServiceOperationQueryKey, ServiceOperationQueryOptionsDefinedInput, ServiceOperationQueryOptionsUndefinedInput, ServiceOperationQueryOptionsUnusedSkipTokenInput, ServiceOperationTaggedQueryKey, QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";
import type { DefinedInitialDataOptions, UndefinedInitialDataOptions, UnusedSkipTokenOptions } from "@tanstack/react-query";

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
        schema: ListItemsSchema;
        types: {
            parameters: ListItemsParameters;
            data: ListItemsData;
            error: ListItemsError;
        };
    };
    createItem: {
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.createItem.queryOptions({
         *     body: queryBody,
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = CreateItemData>(parameters: ServiceOperationQueryKey<CreateItemSchema, CreateItemQueryParameters> | (DeepReadonly<CreateItemQueryParameters>), options: ServiceOperationQueryOptionsDefinedInput<CreateItemSchema, CreateItemData, CreateItemQueryParameters, OperationError<CreateItemError>, TData>): DefinedInitialDataOptions<CreateItemData, OperationError<CreateItemError>, TData, ServiceOperationTaggedQueryKey<CreateItemSchema, CreateItemQueryParameters, CreateItemData, OperationError<CreateItemError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.createItem.queryOptions({
         *     body: queryBody,
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = CreateItemData>(parameters: ServiceOperationQueryKey<CreateItemSchema, CreateItemQueryParameters> | (DeepReadonly<CreateItemQueryParameters>), options?: ServiceOperationQueryOptionsUnusedSkipTokenInput<CreateItemSchema, CreateItemData, CreateItemQueryParameters, OperationError<CreateItemError>, TData>): UnusedSkipTokenOptions<CreateItemData, OperationError<CreateItemError>, TData, ServiceOperationTaggedQueryKey<CreateItemSchema, CreateItemQueryParameters, CreateItemData, OperationError<CreateItemError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.createItem.queryOptions({
         *     body: queryBody,
         *     query: {
         *         workspaceId: workspaceId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = CreateItemData>(parameters: ServiceOperationQueryKey<CreateItemSchema, CreateItemQueryParameters> | (DeepReadonly<CreateItemQueryParameters>), options?: ServiceOperationQueryOptionsUndefinedInput<CreateItemSchema, CreateItemData, CreateItemQueryParameters, OperationError<CreateItemError>, TData>): UndefinedInitialDataOptions<CreateItemData, OperationError<CreateItemError>, TData, ServiceOperationTaggedQueryKey<CreateItemSchema, CreateItemQueryParameters, CreateItemData, OperationError<CreateItemError>>>;
        schema: CreateItemSchema;
        types: {
            parameters: CreateItemMutationParameters;
            data: CreateItemData;
            error: CreateItemError;
            body: CreateItemBody;
        };
    };
    deleteItem: {
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.deleteItem.queryOptions({
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = DeleteItemData>(parameters: ServiceOperationQueryKey<DeleteItemSchema, DeleteItemParameters> | (DeepReadonly<DeleteItemParameters>), options: ServiceOperationQueryOptionsDefinedInput<DeleteItemSchema, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TData>): DefinedInitialDataOptions<DeleteItemData, OperationError<DeleteItemError>, TData, ServiceOperationTaggedQueryKey<DeleteItemSchema, DeleteItemParameters, DeleteItemData, OperationError<DeleteItemError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.deleteItem.queryOptions({
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = DeleteItemData>(parameters: ServiceOperationQueryKey<DeleteItemSchema, DeleteItemParameters> | (DeepReadonly<DeleteItemParameters>), options?: ServiceOperationQueryOptionsUnusedSkipTokenInput<DeleteItemSchema, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TData>): UnusedSkipTokenOptions<DeleteItemData, OperationError<DeleteItemError>, TData, ServiceOperationTaggedQueryKey<DeleteItemSchema, DeleteItemParameters, DeleteItemData, OperationError<DeleteItemError>>>;
        /**
         * Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.
         *
         * @see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}
         * @example Query options with parameters
         * ```ts
         * const options = qraft.items.deleteItem.queryOptions({
         *     path: {
         *         itemId: itemId
         *     }
         * });
         * const { data } = useQuery(options);
         * ```
         */
        queryOptions<TData = DeleteItemData>(parameters: ServiceOperationQueryKey<DeleteItemSchema, DeleteItemParameters> | (DeepReadonly<DeleteItemParameters>), options?: ServiceOperationQueryOptionsUndefinedInput<DeleteItemSchema, DeleteItemData, DeleteItemParameters, OperationError<DeleteItemError>, TData>): UndefinedInitialDataOptions<DeleteItemData, OperationError<DeleteItemError>, TData, ServiceOperationTaggedQueryKey<DeleteItemSchema, DeleteItemParameters, DeleteItemData, OperationError<DeleteItemError>>>;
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

type CreateItemQueryParameters = paths["/items"]["post"]["parameters"] & {
    body: CreateItemBody;
};
type CreateItemMutationParameters = paths["/items"]["post"]["parameters"];
type CreateItemData = paths["/items"]["post"]["responses"]["201"]["content"]["application/json"];
type CreateItemError = paths["/items"]["post"]["responses"]["422"]["content"]["application/json"];
type CreateItemBody = paths["/items"]["post"]["requestBody"]["content"]["application/json"];

type DeleteItemParameters = paths["/items/{itemId}"]["delete"]["parameters"];
type DeleteItemData = paths["/items/{itemId}"]["delete"]["responses"]["200"]["content"]["application/json"];
type DeleteItemError = unknown;
type DeleteItemBody = undefined;
