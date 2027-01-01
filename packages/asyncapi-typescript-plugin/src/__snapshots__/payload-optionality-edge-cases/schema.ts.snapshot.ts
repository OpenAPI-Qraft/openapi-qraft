export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        SharedOptional: {
            tag?: string;
        };
        DiamondOptional: components["schemas"]["SharedOptional"] & components["schemas"]["SharedOptional"];
    };
    messages: {
        diamondOptionalMessage: {
            payload?: components["schemas"]["DiamondOptional"];
            headers?: components["schemas"]["DiamondOptional"];
        };
        booleanTrue: {
            payload: unknown;
            headers: never;
        };
        unionTypes: {
            payload: string | null;
            headers: Record<string, never> | string;
        };
        constAndEnum: {
            payload: "fixed";
            headers: "alpha" | "beta";
        };
        implicitArray: {
            payload: unknown;
            headers: unknown;
        };
        allOfWithPrimitiveBranch: {
            payload: {
                note?: string;
            } & string;
        };
        allOfWithRequiredConstraint: {
            payload: {
                note?: string;
            } & unknown;
        };
        allOfWithDefaultProperty: {
            payload: {
                /** @default auto */
                mode: string;
            };
        };
        implicitObjectWithProperties: {
            payload?: {
                note?: string;
            };
            headers?: {
                [key: string]: string;
            };
        };
        nullableObject: {
            payload: {
                note?: string;
            } | null;
            headers: {
                hint?: string;
            } | null;
        };
        emptyPropertiesAndClosedAdditional: {
            payload: unknown;
            headers: unknown;
        };
        objectWithDefs: {
            payload: {
                note?: string;
                $defs: {
                    meta: string;
                };
            };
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
