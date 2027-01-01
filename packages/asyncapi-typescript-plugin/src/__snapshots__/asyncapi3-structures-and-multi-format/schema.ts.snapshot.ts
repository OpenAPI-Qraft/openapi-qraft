export type servers = Record<string, never>;
export interface channels {
    inlineChannel: {
        address: "/inline";
        messages: {
            inlineMessage: {
                payload: {
                    text: string;
                };
            };
        };
    };
    referencedChannel: components["channels"]["sharedChannel"];
}
export interface operations {
    /**
     * Inline operation trait summary
     * @description Adds audit metadata
     */
    withInlineMessages: {
        action: "send";
        channel: channels["inlineChannel"];
        messages: [
            {
                payload: {
                    count: number;
                };
            }
        ];
        readonly $refs?: {
            readonly channel: "inlineChannel";
        };
    };
    referencedOperation: components["operations"]["sharedOperation"];
    withReferencedReply: {
        action: "send";
        channel: channels["inlineChannel"];
        reply: components["replies"]["sharedReply"];
        readonly $refs?: {
            readonly channel: "inlineChannel";
            readonly reply: {
                readonly channel: "inlineChannel";
                readonly messages: readonly [
                    "inlineMessage"
                ];
            };
        };
    };
}
export interface components {
    schemas: {
        WrappedMultiFormat: {
            code: string;
            $defs: {
                NestedItem: {
                    label: string;
                };
            };
        };
        SchemaPropertyHolder: {
            schema: string;
        };
        AsyncAPI3MultiFormatIdRef: components["messages"]["asyncapi3MultiFormat"]["payload"]["id"];
        Draft07MultiFormatVersionRef: NonNullable<components["messages"]["jsonSchemaDraft07MultiFormat"]["payload"]>["version"];
        Draft202012MultiFormatSchemaRef: components["messages"]["jsonSchema202012MultiFormat"]["payload"];
        WrappedMultiFormatCodeRef: components["schemas"]["WrappedMultiFormat"]["code"];
        WrappedMultiFormatNestedDefRef: components["schemas"]["WrappedMultiFormat"]["$defs"]["NestedItem"]["label"];
        AvroMultiFormatInnerRef: unknown;
        LiteralSchemaPropertyRef: components["schemas"]["SchemaPropertyHolder"]["schema"];
    };
    messages: {
        asyncapi3MultiFormat: {
            payload: {
                id: string;
            };
        };
        jsonSchemaDraft07MultiFormat: {
            payload?: {
                version?: number;
            };
        };
        jsonSchema202012MultiFormat: {
            payload?: {
                active?: boolean;
            };
        };
        openapi30MultiFormat: {
            payload: string | null;
        };
        openapi31MultiFormat: {
            payload: string | null;
        };
        avroMultiFormat: {
            payload: unknown;
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: {
        sharedChannel: {
            address: "/shared";
            messages: {
                reply: {
                    payload: boolean;
                };
            };
        };
    };
    operations: {
        sharedOperation: {
            action: "receive";
            channel: channels["inlineChannel"];
            readonly $refs?: {
                readonly channel: "inlineChannel";
            };
        };
    };
    replies: {
        sharedReply: {
            address: {
                location: "$message.header#/replyTo";
            };
            channel: channels["inlineChannel"];
            messages: [
                channels["inlineChannel"]["messages"]["inlineMessage"]
            ];
        };
    };
    serverVariables: never;
    messageTraits: never;
    operationTraits: {
        /**
         * Audit trait summary
         * @description Adds audit metadata
         */
        auditTrait: {
            bindings: unknown;
        };
    };
    replyAddresses: never;
    correlationIds: never;
}
