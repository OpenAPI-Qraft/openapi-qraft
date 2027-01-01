export type servers = Record<string, never>;
export interface channels {
    /**
     * Notifications Channel
     * Channel summary text
     * @description Delivers notification messages
     */
    notifications: {
        address: "/notifications/{region}/{topic}/{channelId}/{tenantId}";
        messages: {
            alert: components["messages"]["primitiveString"];
        };
        parameters: {
            region: components["parameters"]["region"];
            channelId: components["parameters"]["channelId"];
            /**
             * @description Notification topic name
             * @default general
             */
            topic: {
                location: "$message.header#/topic";
                default: "general";
                enum: [
                    "general",
                    "alerts"
                ];
            };
            /** @description Tenant identifier */
            tenantId: {
                location: "$message.header#/tenantId";
            };
        };
    };
}
export interface operations {
    /**
     * Receive Notification
     * Summary of receive notification
     * @description Description of receive notification
     */
    receiveNotification: {
        action: "receive";
        channel: channels["notifications"];
        messages: [
            channels["notifications"]["messages"]["alert"]
        ];
        readonly $refs?: {
            readonly channel: "notifications";
            readonly messages: readonly [
                "alert"
            ];
        };
    };
}
export interface components {
    schemas: never;
    messages: {
        primitiveString: {
            payload: string;
            headers: string;
            contentType: "application/json";
        };
        primitiveNumber: {
            payload: number;
            headers: number;
            contentType: "application/json";
        };
        primitiveBoolean: {
            payload: boolean;
            headers: boolean;
            contentType: "application/json";
        };
        numberArray: {
            payload: number[];
            headers: number[];
            contentType: "application/json";
        };
        oneOfPayload: {
            payload: {
                /** @constant */
                kind: "alpha";
            } | {
                code: number;
            };
            headers: string | number;
            contentType: "application/json";
        };
        anyOfPayload: {
            payload: {
                name: string;
            } | null;
            headers: string | boolean;
            contentType: "application/json";
        };
        allOfAllOptional: {
            payload?: {
                first?: string;
            } & {
                second?: number;
            };
            headers?: {
                optionalHeader?: string;
            };
            contentType: "application/json";
        };
        allOfWithRequired: {
            payload: {
                id: string;
            } & {
                label?: string;
            };
            headers: {
                token: string;
            };
            contentType: "application/json";
        };
        emptySchema: {
            payload: unknown;
            headers: unknown;
            contentType: "application/json";
        };
        emptyObject: {
            payload?: Record<string, never>;
            headers?: Record<string, never>;
            contentType: "application/json";
        };
        allOptionalObject: {
            payload?: {
                note?: string;
            };
            headers?: {
                hint?: string;
            };
            contentType: "application/json";
        };
        objectWithRequired: {
            payload: {
                id: string;
            };
            headers: {
                authorization: string;
            };
            contentType: "application/json";
        };
        explicitContentType: {
            payload: string;
            contentType: "text/plain";
        };
    };
    parameters: {
        /**
         * @description Geographic region code
         * @default europe
         */
        region: {
            location: "$message.header#/region";
            default: "europe";
            enum: [
                "europe",
                "america"
            ];
        };
        /** @description Channel identifier */
        channelId: {
            location: "$message.header#/channelId";
        };
    };
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
