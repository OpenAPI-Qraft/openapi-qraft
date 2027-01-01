export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders";
        messages: {
            orderCreated: components["messages"]["orderCreated"];
        };
    };
}
export interface operations {
    nonMatchingRefsOperation: {
        action: "send";
        messages: [
            components["messages"]["orderCreated"],
            {
                payload: string;
            }
        ];
        reply: {
            channel: components["channels"]["orders"];
            messages: [
                unknown
            ];
        };
        readonly $refs?: {
            readonly reply: {
                readonly channel: "orders";
            };
        };
    };
}
export interface components {
    schemas: never;
    messages: {
        orderCreated: {
            payload: string;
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
