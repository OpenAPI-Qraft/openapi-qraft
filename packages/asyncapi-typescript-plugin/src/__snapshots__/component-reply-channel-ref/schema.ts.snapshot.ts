export type servers = Record<string, never>;
export interface channels {
    inlineChannel: {
        address: "/inline";
        messages: {
            inlineMessage: {
                payload: string;
            };
        };
    };
}
export interface operations {
    withComponentReplyChannel: {
        action: "send";
        channel: channels["inlineChannel"];
        reply: {
            channel: components["channels"]["sharedChannel"];
            messages: [
                components["channels"]["sharedChannel"]["messages"]["reply"]
            ];
        };
        readonly $refs?: {
            readonly channel: "inlineChannel";
            readonly reply: {
                readonly channel: "sharedChannel";
                readonly messages: readonly [
                    "reply"
                ];
            };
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
                reply: {
                    payload: boolean;
                };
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
