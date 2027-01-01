export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        /** @constant */
        nullConstant: unknown;
        defsWithReadOnly: {
            entry?: components["schemas"]["defsWithReadOnly"]["$defs"]["entry"];
            $defs: {
                entry: string;
            };
        };
        emptyArrayItemsFalse: unknown[];
        nullableObjectWithAllOf: ({
            name: string;
        } | null) & {
            name: string;
        };
        nullableObjectWithOneOf: (({
            left: string;
        } | {
            right: number;
        }) | null) & ({
            left: string;
        } | {
            right: number;
        });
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
