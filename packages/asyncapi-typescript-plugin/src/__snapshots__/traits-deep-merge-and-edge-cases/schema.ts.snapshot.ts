export type servers = Record<string, never>;
export interface channels {
    orders: {
        address: "/orders";
        messages: {
            /**
             * Trait Title
             * Trait summary text
             * @description Trait description text
             */
            created: {
                payload: string;
                contentType: "application/json";
            };
        };
    };
}
export interface operations {
    /**
     * Reply Trait Title
     * @description Inherited operation description
     */
    sendOrder: {
        action: "send";
        channel: channels["orders"];
        reply: {
            address: {
                location: "$message.header#/replyTo";
            };
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["created"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly reply: {
                readonly channel: "orders";
                readonly messages: readonly [
                    "created"
                ];
            };
        };
    };
    /**
     * Reply Trait Title
     * @description Inherited operation description
     */
    sendWithReplyOverride: {
        action: "send";
        channel: channels["orders"];
        reply: {
            address: {
                location: "$message.header#/overrideReplyTo";
            };
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["created"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly reply: {
                readonly channel: "orders";
                readonly messages: readonly [
                    "created"
                ];
            };
        };
    };
    /**
     * Reply Trait Title
     * @description Inherited operation description
     */
    sendWithUnresolvableReplyRef: {
        action: "send";
        channel: channels["orders"];
        reply: unknown;
        readonly $refs?: {
            readonly channel: "orders";
        };
    };
}
export interface components {
    schemas: {
        BaseHeaders: {
            baseHeader?: string;
        };
    };
    messages: {
        /**
         * Trait Title
         * Trait summary text
         * @description Trait description text
         */
        inheritedDocs: {
            payload: string;
            contentType: "application/json";
        };
        /**
         * Trait Title
         * Message own summary
         */
        overriddenDocs: {
            payload: string;
            contentType: "application/json";
        };
        mergedMultiFormatAndPlain: {
            payload: string;
            headers: {
                baseHeader?: string;
                extraHeader: number;
            };
        };
        overriddenByAvroHeaders: {
            payload: string;
            headers: unknown;
        };
        overriddenByUnresolvableHeadersRef: {
            payload: string;
            headers: unknown;
        };
        overriddenByUnresolvableCorrelationRef: {
            payload: string;
            correlationId: unknown;
        };
        headersClearedByNullTrait: {
            payload: string;
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: {
        /**
         * Trait Title
         * Trait summary text
         * @description Trait description text
         */
        documentedTrait: {
            contentType: "application/json";
        };
        multiFormatHeadersTrait: {
            headers?: components["schemas"]["BaseHeaders"];
        };
        clearHeadersTrait: {};
        baseCorrelationTrait: {
            correlationId: {
                location: "$message.header#/baseCorrelation";
            };
        };
    };
    operationTraits: {
        /**
         * Reply Trait Title
         * @description Inherited operation description
         */
        replyTrait: {
            reply: {
                address: {
                    location: "$message.header#/replyTo";
                };
                channel: channels["orders"];
                messages: [
                    channels["orders"]["messages"]["created"]
                ];
            };
        };
    };
    replyAddresses: never;
    correlationIds: never;
}
