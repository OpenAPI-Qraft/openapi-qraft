import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
import type { mutationOptions } from "@openapi-qraft/react/callbacks/index";
import { qraftAPIClient } from "@openapi-qraft/react/qraftAPIClient";
import { queryOptions } from "@openapi-qraft/react/callbacks/queryOptions";
import { services } from "./services/index.js";
const defaultCallbacks = {
    queryOptions
} as const;
export function createAPIClient1(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks?: Callbacks): APIQueryClientServices<Services, Callbacks>;
export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
    requestFn?: never;
    baseUrl?: never;
}, callbacks?: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
    queryClient?: never;
}, callbacks?: Callbacks): APIBasicClientServices<Services, Callbacks>;
export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks?: Callbacks): APIUtilityClientServices<Services, Callbacks>;
export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions?: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
    if (callbacksOrOptions) {
        if ("requestFn" in callbacksOrOptions)
            return qraftAPIClient(services, callbacks, callbacksOrOptions);
        if ("queryClient" in callbacksOrOptions)
            return qraftAPIClient(services, callbacks, callbacksOrOptions);
    }
    return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
}
type DefaultCallbacks = typeof defaultCallbacks;
type AllCallbacks = {
    mutationOptions: typeof mutationOptions;
    queryOptions: typeof queryOptions;
};
type Services = typeof services;
