export type servers = Record<string, never>;
export interface channels {
    notifications: {
        address: "/notifications/{region}/{topic}/{channelId}/{tenantId}";
        messages: {
            alert: components["messages"]["primitiveString"];
        };
        parameters: {
            region: "europe" | "america";
            channelId: string;
            topic: "general" | "alerts";
            tenantId: string;
        };
    };
}
export interface operations {
    receiveNotification: {
        action: "receive";
        channel: channels["notifications"];
        messages: [
            channels["notifications"]["messages"]["alert"]
        ];
        summary: "Summary of receive notification";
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
            payload?: string;
            headers?: string;
        };
        primitiveNumber: {
            payload?: number;
            headers?: number;
        };
        primitiveBoolean: {
            payload?: boolean;
            headers?: boolean;
        };
        numberArray: {
            payload?: number[];
            headers?: number[];
        };
        oneOfPayload: {
            payload?: {
                /** @constant */
                kind: "alpha";
            } | {
                code: number;
            };
            headers?: string | number;
        };
        anyOfPayload: {
            payload?: {
                name: string;
            } | null;
            headers?: string | boolean;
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
        };
        allOfWithRequired: {
            payload?: {
                id: string;
            } & {
                label?: string;
            };
            headers?: {
                token: string;
            };
        };
        emptySchema: {
            payload?: unknown;
            headers?: unknown;
        };
        emptyObject: {
            payload?: Record<string, never>;
            headers?: Record<string, never>;
        };
        allOptionalObject: {
            payload?: {
                note?: string;
            };
            headers?: {
                hint?: string;
            };
        };
        objectWithRequired: {
            payload: {
                id: string;
            };
            headers: {
                authorization: string;
            };
        };
        explicitContentType: {
            payload?: string;
            contentType: "text/plain";
        };
    };
    parameters: {
        /**
         * @description Geographic region code
         * @default europe
         * @enum {unknown}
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
    messageTraits: never;
    operationTraits: never;
    replyAddresses: never;
    correlationIds: never;
}
