export type servers = Record<string, never>;
export interface channels {
    inlineChannel: {
        address: "/inline";
        messages: {
            inlineMessage: unknown;
        };
    };
    referencedChannel: {};
}
export interface operations {
    withInlineMessages: {
        action: "send";
        channel: channels["inlineChannel"];
        readonly $refs?: {
            readonly channel: "inlineChannel";
        };
    };
    referencedOperation: {};
    withReferencedReply: {
        action: "send";
        channel: channels["inlineChannel"];
        readonly $refs?: {
            readonly channel: "inlineChannel";
        };
    };
}
export interface components {
    schemas: never;
    messages: {
        asyncapi3MultiFormat: {
            payload?: unknown;
        };
        jsonSchemaDraft07MultiFormat: {
            payload?: unknown;
        };
        jsonSchema202012MultiFormat: {
            payload?: unknown;
        };
        openapi30MultiFormat: {
            payload?: unknown;
        };
        openapi31MultiFormat: {
            payload?: unknown;
        };
        avroMultiFormat: {
            payload?: unknown;
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    messageTraits: never;
    operationTraits: {
        auditTrait: {
            bindings: unknown;
        };
    };
    replyAddresses: never;
    correlationIds: never;
}
