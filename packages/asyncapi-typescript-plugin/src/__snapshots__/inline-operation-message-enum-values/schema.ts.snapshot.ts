export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders";
    };
}
export interface operations {
    sendOrder: {
        action: "send";
        channel: channels["orders"];
        messages: [
            {
                payload: {
                    /** @enum {string} */
                    status: "pending" | "confirmed";
                };
            },
            {
                payload: {
                    reason: string;
                };
            }
        ];
        reply: {
            channel: channels["orders"];
            messages: [
                {
                    payload: {
                        /** @enum {string} */
                        outcome: "accepted" | "rejected";
                    };
                }
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly reply: {
                readonly channel: "orders";
            };
        };
    };
}
export interface components {
    schemas: {
        MultiTypeUnion: (string | number) & (("alpha" | "beta") | (10 | 20));
        NullableLiteralNullType: string | null;
        InlineMessageStatusRef: operations["sendOrder"]["messages"]["0"]["payload"]["status"];
        InlineReplyOutcomeRef: operations["sendOrder"]["reply"]["messages"]["0"]["payload"]["outcome"];
    };
    messages: never;
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
type FlattenedDeepRequired<T> = {
    [K in keyof T]-?: FlattenedDeepRequired<T[K] extends unknown[] | undefined | null ? Extract<T[K], unknown[]>[number] : T[K]>;
};
type ReadonlyArray<T> = [
    Exclude<T, undefined>
] extends [
    unknown[]
] ? Readonly<Exclude<T, undefined>> : Readonly<Exclude<T, undefined>[]>;
export const operationsSendOrderMessages0PayloadStatusValues: ReadonlyArray<Extract<Extract<FlattenedDeepRequired<operations>["sendOrder"]["messages"], {
    payload: unknown;
}>["payload"], {
    status: unknown;
}>["status"]> = ["pending", "confirmed"];
export const operationsSendOrderReplyMessages0PayloadOutcomeValues: ReadonlyArray<Extract<Extract<FlattenedDeepRequired<operations>["sendOrder"]["reply"]["messages"], {
    payload: unknown;
}>["payload"], {
    outcome: unknown;
}>["outcome"]> = ["accepted", "rejected"];
export const multiTypeUnionOneOf0Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["MultiTypeUnion"]> = ["alpha", "beta"];
export const multiTypeUnionOneOf1Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["MultiTypeUnion"]> = [10, 20];
