export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        /** @constant */
        nullConstant: null;
        defsWithReadOnly: {
            entry?: components["schemas"]["defsWithReadOnly"]["$defs"]["entry"];
            $defs: {
                readonly entry: string;
            };
        };
        emptyArrayItemsFalse: never[];
        nullableObjectWithAllOf: {
            name: string;
        } | null;
        nullableObjectWithOneOf: ({
            left: string;
        } | {
            right: number;
        }) | null;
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
