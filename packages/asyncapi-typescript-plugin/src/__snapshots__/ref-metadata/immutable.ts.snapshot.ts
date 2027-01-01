export interface servers {
    readonly public: {
        readonly host: "public.example.com";
        readonly protocol: "wss";
    };
    readonly "production/europe": {
        readonly host: "europe.example.com";
        readonly protocol: "wss";
    };
}
export interface channels {
    readonly orders: {
        readonly address: "/orders";
        readonly messages: {
            readonly orderCreated: components["messages"]["orderCreated"];
            readonly orderAcknowledged: components["messages"]["orderAcknowledged"];
        };
        readonly servers: readonly [
            servers["public"],
            servers["production/europe"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "public",
                "production/europe"
            ];
        };
    };
    readonly noServersChannel: {
        readonly address: "/internal";
        readonly messages: {
            readonly ping: components["messages"]["orderCreated"];
        };
    };
    readonly emptyServersChannel: {
        readonly address: "/empty-servers";
    };
    readonly "user/signedUp": {
        readonly address: "/users/signedUp";
        readonly messages: {
            readonly "event/version1~beta": components["messages"]["orderCreated"];
        };
        readonly servers: readonly [
            servers["production/europe"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "production/europe"
            ];
        };
    };
}
export interface operations {
    readonly fullReplyOperation: {
        readonly action: "receive";
        readonly channel: channels["orders"];
        readonly messages: readonly [
            channels["orders"]["messages"]["orderCreated"]
        ];
        readonly reply: {
            readonly address: components["replyAddresses"]["replyAddress"];
            readonly channel: channels["orders"];
            readonly messages: readonly [
                channels["orders"]["messages"]["orderAcknowledged"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated"
            ];
            readonly reply: {
                readonly channel: "orders";
                readonly messages: readonly [
                    "orderAcknowledged"
                ];
            };
        };
    };
    readonly replyMessagesOnlyOperation: {
        readonly action: "send";
        readonly channel: channels["orders"];
        readonly messages: readonly [
            channels["orders"]["messages"]["orderCreated"]
        ];
        readonly reply: {
            readonly messages: readonly [
                channels["orders"]["messages"]["orderAcknowledged"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated"
            ];
            readonly reply: {
                readonly messages: readonly [
                    "orderAcknowledged"
                ];
            };
        };
    };
    readonly replyAddressOnlyOperation: {
        readonly action: "send";
        readonly channel: channels["orders"];
        readonly reply: {
            readonly address: {
                readonly location: "$message.header#/replyTo";
            };
        };
        readonly $refs?: {
            readonly channel: "orders";
        };
    };
    readonly noMessagesOperation: {
        readonly action: "send";
        readonly channel: channels["orders"];
        readonly $refs?: {
            readonly channel: "orders";
        };
    };
    readonly emptyMessagesOperation: {
        readonly action: "send";
        readonly channel: channels["orders"];
        readonly $refs?: {
            readonly channel: "orders";
        };
    };
    readonly escapedKeysOperation: {
        readonly action: "send";
        readonly channel: channels["user/signedUp"];
        readonly messages: readonly [
            channels["user/signedUp"]["messages"]["event/version1~beta"]
        ];
        readonly $refs?: {
            readonly channel: "user/signedUp";
            readonly messages: readonly [
                "event/version1~beta"
            ];
        };
    };
}
export interface components {
    schemas: never;
    messages: {
        readonly orderCreated: {
            readonly payload: string;
        };
        readonly orderAcknowledged: {
            readonly payload: boolean;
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
    replyAddresses: {
        readonly replyAddress: {
            readonly location: "$message.header#/replyTo";
        };
    };
    correlationIds: never;
}
