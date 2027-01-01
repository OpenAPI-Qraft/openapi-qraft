export interface servers {
    rootBroker: {
        host: "broker.example.com";
        protocol: "kafka";
    };
}
export interface channels {
    orders: {
        address: "/orders/{region}";
        messages: {
            created: components["messages"]["OrderCreated"];
        };
    };
}
export type operations = Record<string, never>;
export interface components {
    schemas: {
        OrderId: string;
        OrderIdAlias: components["schemas"]["OrderId"];
    };
    messages: {
        OrderCreated: {
            payload: components["schemas"]["OrderId"];
        };
        OrderCreatedAlias: components["messages"]["OrderCreated"];
    };
    parameters: {
        /**
         * @description Deployment region
         * @default eu
         */
        region: {
            default: "eu";
            enum: [
                "eu",
                "us"
            ];
        };
        regionAlias: components["parameters"]["region"];
    };
    securitySchemes: {
        /** @description Bearer auth */
        bearer: {
            type: "http";
        };
        bearerAlias: components["securitySchemes"]["bearer"];
    };
    servers: {
        primary: {
            host: "primary.example.com";
            protocol: "wss";
        };
        primaryAlias: components["servers"]["primary"];
        rootAlias: servers["rootBroker"];
    };
    channels: {
        /**
         * Shared Channel
         * @description Reusable component channel
         */
        sharedChannel: {
            address: "/shared/{region}";
            messages: {
                created: components["messages"]["OrderCreated"];
            };
            parameters: {
                region: components["parameters"]["region"];
            };
        };
        sharedChannelAlias: components["channels"]["sharedChannel"];
    };
    operations: {
        /** Reusable component operation */
        sharedOperation: {
            action: "send";
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["created"]
            ];
            readonly $refs?: {
                readonly channel: "orders";
                readonly messages: readonly [
                    "created"
                ];
            };
        };
        sharedOperationAlias: components["operations"]["sharedOperation"];
    };
    replies: {
        sharedReply: {
            address: components["replyAddresses"]["defaultReply"];
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["created"]
            ];
        };
        sharedReplyAlias: components["replies"]["sharedReply"];
    };
    serverVariables: {
        /**
         * @description Target deployment environment
         * @default production
         */
        environment: {
            default: "production";
            enum: [
                "staging",
                "production"
            ];
        };
        /** @description Broker port */
        port: {};
        environmentAlias: components["serverVariables"]["environment"];
    };
    messageTraits: {
        baseTrait: {
            headers?: {
                traceId?: string;
            };
        };
        baseTraitAlias: components["messageTraits"]["baseTrait"];
    };
    operationTraits: {
        auditTrait: {
            bindings: unknown;
        };
        auditTraitAlias: components["operationTraits"]["auditTrait"];
    };
    replyAddresses: {
        defaultReply: {
            location: "$message.header#/replyTo";
        };
        defaultReplyAlias: components["replyAddresses"]["defaultReply"];
    };
    correlationIds: {
        defaultCorrelation: {
            location: "$message.header#/correlationId";
        };
        defaultCorrelationAlias: components["correlationIds"]["defaultCorrelation"];
    };
}
