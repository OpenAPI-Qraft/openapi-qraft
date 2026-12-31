import type { paths } from "../openapi.js";
import type { OperationError, QueryFnOptions, QueryFnOptionsByParameters, QueryFnOptionsByQueryKey, RequestFnResponse, ServiceOperationMutationFnClientOptions, ServiceOperationMutationFnOptions, ServiceOperationQueryFnClientOptions, QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";

export interface ItemsService {
    listItems: {
        /**/
        <TMeta extends Record<string, any>, TSignal extends AbortSignal = AbortSignal>(options: QueryFnOptionsByQueryKey<ListItemsSchema, ListItemsParameters, TMeta, TSignal> | (QueryFnOptionsByParameters<ListItemsParameters, TMeta, TSignal> | QueryFnOptions<TMeta, TSignal> | void), client?: (schema: ListItemsSchema, options: ServiceOperationQueryFnClientOptions<ListItemsParameters, TMeta, TSignal>) => Promise<RequestFnResponse<ListItemsData, OperationError<ListItemsError>>>): Promise<RequestFnResponse<ListItemsData, OperationError<ListItemsError>>>;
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
