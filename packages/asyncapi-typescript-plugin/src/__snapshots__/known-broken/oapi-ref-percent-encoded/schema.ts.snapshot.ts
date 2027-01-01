export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders";
        messages: {
            encodedComponentMessage: components/messages/orderCreated;
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: {
        "hello world/sub": string;
    };
    messages: {
        orderCreated: {
            payload?: string;
        };
        encodedSchemaPayload: {
            payload?: components["schemas"]["hello world~1sub"];
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
