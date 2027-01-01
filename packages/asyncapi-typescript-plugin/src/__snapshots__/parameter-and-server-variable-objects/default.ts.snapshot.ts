export type servers = Record<string, never>;
export interface channels {
    streetlights: {
        address: "/streetlights/{streetlightId}/{emptyParameter}";
        parameters: {
            /**
             * @description The ID of the streetlight.
             * @default streetlight-1
             */
            streetlightId: {
                location: "$message.payload#/item/id";
                default: "streetlight-1";
                enum: [
                    "streetlight-1",
                    "streetlight-2"
                ];
            };
            /** @default  */
            emptyDefault: {
                default: "";
            };
            /** @description Parameter with description only */
            emptyParameter: {};
            referencedParameter: components["parameters"]["sharedParameter"];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: never;
    messages: never;
    parameters: {
        sharedParameter: {
            location: "$message.header#/shared";
            enum: [
                "alpha",
                "beta"
            ];
        };
    };
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: never;
    serverVariables: {
        /**
         * @description Target environment
         * @default production
         */
        environment: {
            default: "production";
            enum: [
                "staging",
                "production"
            ];
        };
        /** @description Variable with description only */
        emptyVariable: {};
    };
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
