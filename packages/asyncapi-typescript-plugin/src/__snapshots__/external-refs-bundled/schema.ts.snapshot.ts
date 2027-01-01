export interface servers {
    production: components["servers"]["production"];
}
export interface channels {
    orders: {
        address: "orders/{region}";
        messages: {
            orderCreated: components["messages"]["orderCreated"];
        };
        parameters: {
            region: components["parameters"]["region"];
        };
        servers: [
            servers["production"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "production"
            ];
        };
    };
}
export interface operations {
    publishOrder: {
        action: "send";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"]
        ];
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated"
            ];
        };
    };
}
export interface components {
    schemas: {
        TraceHeaders: {
            "x-trace-id": string;
        };
        order: {
            id: components["schemas"]["OrderId"];
            items: components["schemas"]["LineItem"][];
            parentOrder?: components["schemas"]["order"];
            $defs: {
                LineItem: {
                    productCode: string;
                    quantity: number;
                };
            };
        };
        /** Format: uuid */
        OrderId: string;
        LineItem: {
            productCode: string;
            quantity: number;
        };
    };
    messages: {
        /** Published when an order is created */
        orderCreated: {
            name: "OrderCreated";
            payload: components["schemas"]["order"];
            headers: {
                "x-source"?: string;
                "x-trace-id": string;
            };
            correlationId: components["correlationIds"]["OrderCorrelation"];
        };
    };
    parameters: {
        /** @description Deployment region */
        region: {
            enum: [
                "us",
                "eu"
            ];
        };
    };
    securitySchemes: never;
    servers: {
        production: {
            host: "broker.example.com:9092";
            protocol: "kafka";
        };
    };
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: {
        StandardHeaders: {
            headers?: {
                "x-source"?: string;
            };
        };
    };
    operationTraits: never;
    replyAddresses: never;
    correlationIds: {
        OrderCorrelation: {
            location: "$message.header#/x-correlation-id";
        };
    };
}
