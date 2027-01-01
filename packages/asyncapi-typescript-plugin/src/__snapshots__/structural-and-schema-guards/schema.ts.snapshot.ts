export type servers = Record<string, never>;
export interface channels {
    readonly events: {
        readonly address: "/events";
        readonly messages: {
            readonly alpha: {
                readonly payload: number;
            };
            readonly zebra: {
                readonly payload: string;
            };
        };
        readonly servers: readonly [
            components["servers"]["internalBroker"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "internalBroker"
            ];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: {
        readonly BooleanProperties: {
            readonly allowAll: unknown;
            readonly forbidAll: never;
        };
        readonly ImmutableNeverArray: readonly never[];
        readonly NullableAnyOf: ({
            readonly first: string;
        } | {
            readonly second: number;
        }) | null;
        readonly SortedDefinitions: {
            $defs: {
                readonly Alpha: number;
                readonly Zeta: string;
            };
            definitions: {
                readonly Beta: string;
                readonly Omega: boolean;
            };
        };
    };
    messages: {
        readonly withDefinitions: {
            readonly payload: {
                readonly note?: string;
                definitions: {
                    readonly Item: string;
                };
            };
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: {
        readonly internalBroker: {
            readonly host: "internal.example.com";
            readonly protocol: "kafka";
        };
    };
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
