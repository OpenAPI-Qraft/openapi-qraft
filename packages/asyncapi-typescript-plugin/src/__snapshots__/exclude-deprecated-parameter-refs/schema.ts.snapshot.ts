export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders/{region}/{tenant}";
        parameters: {
            tenant: components["parameters"]["tenant"];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: {
        Container: {
            $defs: {
                /** @deprecated */
                LegacyId: string;
            };
        };
        LegacyIdAlias: components["schemas"]["Container"]["$defs"]["LegacyId"];
    };
    messages: {
        CurrentEvent: {
            payload: components["schemas"]["LegacyIdAlias"];
        };
    };
    parameters: {
        /** @description Active tenant identifier */
        tenant: {
            enum: [
                "primary",
                "secondary"
            ];
        };
    };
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
