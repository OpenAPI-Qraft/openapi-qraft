export type servers = Record<string, never>;
export interface channels {
    readonly streetlights: {
        readonly address: "/streetlights/{streetlightId}/{emptyParameter}";
        readonly parameters: {
            /**
             * @description The ID of the streetlight.
             * @default streetlight-1
             */
            readonly streetlightId: {
                readonly location: "$message.payload#/item/id";
                readonly default: "streetlight-1";
                readonly enum: readonly [
                    "streetlight-1",
                    "streetlight-2"
                ];
            };
            /** @default  */
            readonly emptyDefault: {
                readonly default: "";
            };
            /** @description Parameter with description only */
            readonly emptyParameter: {};
            readonly referencedParameter: components["parameters"]["sharedParameter"];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: never;
    messages: never;
    parameters: {
        readonly sharedParameter: {
            readonly location: "$message.header#/shared";
            readonly enum: readonly [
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
        readonly environment: {
            readonly default: "production";
            readonly enum: readonly [
                "staging",
                "production"
            ];
        };
        /** @description Variable with description only */
        readonly emptyVariable: {};
    };
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
