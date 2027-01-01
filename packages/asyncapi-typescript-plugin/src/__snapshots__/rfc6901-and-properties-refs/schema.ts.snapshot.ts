export type servers = Record<string, never>;
export interface channels {
    "alpha/beta": {
        parameters: {
            environment: components["parameters"]["environment/parameter"];
        };
    };
    events: {
        address: "/events";
    };
    orders: {
        address: "/orders";
        messages: {
            orderCreated: components["messages"]["orderCreated"];
            properties: components["messages"]["properties"];
        };
    };
    "hello world/sub": {
        address: "/hello";
        messages: {
            "message/version1": components["messages"]["orderCreated"];
        };
    };
    "100%raw": {
        address: "/raw";
        messages: {
            ping: components["messages"]["orderCreated"];
        };
    };
}
export interface operations {
    sendEvent: {
        action: "send";
        channel: channels["events"];
        reply: {
            address: components["replyAddresses"]["reply/address"];
        };
        readonly $refs?: {
            readonly channel: "events";
        };
    };
    receiveOrder: {
        action: "receive";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"],
            channels["orders"]["messages"]["properties"]
        ];
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated",
                "properties"
            ];
        };
    };
    receiveEncodedEscape: {
        action: "receive";
        channel: channels["hello world/sub"];
        messages: [
            channels["hello world/sub"]["messages"]["message/version1"]
        ];
        readonly $refs?: {
            readonly channel: "hello world/sub";
            readonly messages: readonly [
                "message/version1"
            ];
        };
    };
    receiveRawPercent: {
        action: "receive";
        channel: channels["100%raw"];
        messages: [
            channels["100%raw"]["messages"]["ping"]
        ];
        readonly $refs?: {
            readonly channel: "100%raw";
            readonly messages: readonly [
                "ping"
            ];
        };
    };
}
export interface components {
    schemas: {
        "User/Id": string;
        Order: {
            items: string[];
        };
        OrderItemsAlias: components["schemas"]["Order"]["items"];
        Container: {
            properties: string;
        };
        ContainerPropertiesAlias: components["schemas"]["Container"]["properties"];
        Target: {
            value: string;
        };
        AliasB: components["schemas"]["Target"];
        AliasA: components["schemas"]["AliasB"];
    };
    messages: {
        orderCreated: {
            payload: string;
        };
        properties: {
            payload: number;
        };
        event: {
            correlationId: components["correlationIds"]["correlation~id"];
        };
        chainedPayload: {
            payload: components["schemas"]["AliasA"];
        };
        nestedItemsPayload: {
            payload: components["schemas"]["OrderItemsAlias"];
        };
    };
    parameters: {
        "environment/parameter": {
            enum: [
                "development",
                "production"
            ];
        };
        userId: {};
    };
    securitySchemes: never;
    servers: {
        "production/europe": {
            host: "europe.example.com";
            protocol: "wss";
        };
        europeAlias: components["servers"]["production/europe"];
    };
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: {
        "reply/address": {
            location: "$message.header#/replyTo";
        };
    };
    correlationIds: {
        "correlation~id": {
            location: "$message.header#/correlationId";
        };
    };
}
