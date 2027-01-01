export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: never;
    messages: {
        withAllowTrait: {
            headers: components["messageTraits"]["allowAnyHeaders"]["headers"];
            contentType: "application/json";
        };
        withForbidTrait: {
            headers: components["messageTraits"]["forbidHeaders"]["headers"];
            contentType: "application/json";
        };
        messageOverride: {
            payload: string;
            contentType: "text/plain";
        };
        traitOverride: {
            payload: string;
            contentType: "application/xml";
        };
        /** @description No contentType override */
        rootFallback: {
            payload: string;
            contentType: "application/json";
        };
    };
    parameters: {
        /**
         * @description Target region
         * @example eu
         */
        region: {
            enum: [
                "eu",
                "us"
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
         * @description Broker port
         * @example 9092
         * @example 9093
         */
        port: {};
    };
    messageTraits: {
        allowAnyHeaders: {
            headers: unknown;
        };
        forbidHeaders: {
            headers: never;
        };
        xmlTrait: {
            contentType: "application/xml";
        };
        /** @description No contentType override */
        emptyTrait: {};
    };
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
