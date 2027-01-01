export interface servers {
    public: {
        host: "public.example.com";
        protocol: "wss";
    };
    "production/europe": {
        host: "europe.example.com";
        protocol: "wss";
    };
}
export interface channels {
    orders: {
        address: "/orders";
        messages: {
            orderCreated: components["messages"]["orderCreated"];
            orderAcknowledged: components["messages"]["orderAcknowledged"];
        };
        servers: [
            servers["public"],
            servers["production/europe"]
        ];
    };
    noServersChannel: {
        address: "/internal";
        messages: {
            ping: components["messages"]["orderCreated"];
        };
    };
    emptyServersChannel: {
        address: "/empty-servers";
    };
    "user/signedUp": {
        address: "/users/signedUp";
        messages: {
            "event/version1~beta": components["messages"]["orderCreated"];
        };
        servers: [
            servers["production/europe"]
        ];
    };
}
export interface operations {
    fullReplyOperation: {
        action: "receive";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"]
        ];
        reply: {
            address: components["replyAddresses"]["replyAddress"];
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["orderAcknowledged"]
            ];
        };
    };
    replyMessagesOnlyOperation: {
        action: "send";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"]
        ];
        reply: {
            messages: [
                channels["orders"]["messages"]["orderAcknowledged"]
            ];
        };
    };
    replyAddressOnlyOperation: {
        action: "send";
        channel: channels["orders"];
        reply: {
            address: {
                location: "$message.header#/replyTo";
            };
        };
    };
    noMessagesOperation: {
        action: "send";
        channel: channels["orders"];
    };
    emptyMessagesOperation: {
        action: "send";
        channel: channels["orders"];
    };
    escapedKeysOperation: {
        action: "send";
        channel: channels["user/signedUp"];
        messages: [
            channels["user/signedUp"]["messages"]["event/version1~beta"]
        ];
    };
}
export interface components {
    schemas: never;
    messages: {
        orderCreated: {
            payload: string;
        };
        orderAcknowledged: {
            payload: boolean;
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
        replyAddress: {
            location: "$message.header#/replyTo";
        };
    };
    correlationIds: never;
}
