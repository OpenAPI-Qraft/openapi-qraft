export type servers = Record<string, never>;
export interface channels {
    inlineChannel: {
        address: "/inline";
        messages: {
            inlineMessage: unknown;
        };
    };
}
export interface operations {
    withComponentReplyChannel: {
        action: "send";
        channel: channels["inlineChannel"];
        reply: {
            messages: [
                components["channels"]["sharedChannel"]["messages"]["reply"]
            ];
        };
        readonly $refs?: {
            readonly channel: "inlineChannel";
        };
    };
}
export interface components {
    schemas: never;
    messages: never;
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: {
        sharedChannel: {
            address: "/shared";
            messages: {
                reply: unknown;
            };
        };
    };
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
