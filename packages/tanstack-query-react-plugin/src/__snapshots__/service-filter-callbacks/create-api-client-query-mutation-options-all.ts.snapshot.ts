import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
import { qraftAPIClient } from "@openapi-qraft/react/qraftAPIClient";
import { mutationOptions } from "@openapi-qraft/react/callbacks/mutationOptions";
import { queryOptions } from "@openapi-qraft/react/callbacks/queryOptions";
import { services } from "./services/index.js";
const allCallbacks = {
    mutationOptions,
    queryOptions
} as const;
export function createAPIClient0(options: CreateAPIQueryClientOptions): APIDefaultQueryClientServices<Services>;
export function createAPIClient0(options: CreateAPIBasicQueryClientOptions & {
    requestFn?: never;
    baseUrl?: never;
}): APIBasicQueryClientServices<Services, AllCallbacks>;
export function createAPIClient0(options: CreateAPIBasicClientOptions & {
    queryClient?: never;
}): APIBasicClientServices<Services, AllCallbacks>;
export function createAPIClient0(): APIUtilityClientServices<Services, AllCallbacks>;
export function createAPIClient0(options?: CreateAPIClientOptions): APIDefaultQueryClientServices<Services> | APIBasicQueryClientServices<Services, AllCallbacks> | APIBasicClientServices<Services, AllCallbacks> | APIUtilityClientServices<Services, AllCallbacks> {
    if (options) {
        if ("requestFn" in options)
            return qraftAPIClient(services, allCallbacks, options);
        if ("queryClient" in options)
            return qraftAPIClient(services, allCallbacks, options);
    }
    return qraftAPIClient(services, allCallbacks);
}
type AllCallbacks = typeof allCallbacks;
type Services = typeof services;
