export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders";
        messages: {
            encodedComponentMessage: components["messages"]["orderCreated"];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: {
        "hello world/sub": string;
        "100%raw": number;
    };
    messages: {
        orderCreated: {
            payload: string;
        };
        encodedSchemaPayload: {
            payload: components["schemas"]["hello world/sub"];
        };
        rawPercentPayload: {
            payload: components["schemas"]["100%raw"];
        };
    };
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
