export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        bareObject: {
            [key: string]: unknown;
        };
        closedObjectWithProperties: {
            identifier?: string;
        };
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
