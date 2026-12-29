import type { paths } from "../openapi.js";
import type { DeepReadonly, MutationVariables, OperationError, ServiceOperationMutationKey, ServiceOperationMutationOptionsInput, QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";
import type { UseMutationOptions } from "@tanstack/react-query";

export interface ItemsService {
    listItems: {
        schema: ListItemsSchema;
        types: {
            parameters: ListItemsParameters;
            data: ListItemsData;
            error: ListItemsError;
        };
    };
    createItem: {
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
