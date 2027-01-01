export type servers = Record<string, never>;
export interface channels {
    orders: components["channels"]["orders"];
}
export interface operations {
    placeOrder: components["operations"]["place-order"];
}
export interface components {
    schemas: never;
    messages: {
        orderPlaced: {
            name: "OrderPlaced";
            payload: {
                orderId: string;
            };
        };
        orderConfirmed: {
            name: "OrderConfirmed";
            payload: {
                confirmed: boolean;
            };
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: {
        broker: {
            host: "orders.broker.example.com:9092";
            protocol: "kafka";
        };
    };
    channels: {
        orders: {
            address: "orders/{region}";
            messages: {
                orderPlaced: {
                    name: "OrderPlaced";
                    payload: {
                        orderId: string;
                    };
                };
                orderConfirmed: {
                    name: "OrderConfirmed";
                    payload: {
                        confirmed: boolean;
                    };
                };
            };
            parameters: {
                region: {
                    enum: [
                        "us",
                        "eu"
                    ];
                };
            };
            servers: [
                components["servers"]["broker"]
            ];
            readonly $refs?: {
                readonly servers: readonly [
                    "broker"
                ];
            };
        };
    };
    operations: {
        /** Place a new customer order */
        "place-order": {
            action: "send";
            channel: components["channels"]["orders"];
            messages: [
                components["messages"]["orderPlaced"]
            ];
            reply: {
                address: {
                    location: "$message.header#/replyTo";
                };
                channel: components["channels"]["orders"];
                messages: [
                    components["messages"]["orderConfirmed"]
                ];
            };
            readonly $refs?: {
                readonly channel: "orders";
                readonly reply: {
                    readonly channel: "orders";
                };
            };
        };
    };
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
