export interface servers {
    activeBroker: {
        host: "active.example.com";
        protocol: "kafka";
    };
}
export interface channels {
    activeChannel: {
        address: "/active";
        messages: {
            activeMessage: {
                payload: string;
            };
        };
        servers: [
            servers["activeBroker"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "activeBroker"
            ];
        };
    };
}
export interface operations {
    activeOperation: {
        action: "send";
        channel: channels["activeChannel"];
        messages: [
            channels["activeChannel"]["messages"]["activeMessage"]
        ];
        reply: components["replies"]["activeReplyWithMixedRefs"];
        readonly $refs?: {
            readonly channel: "activeChannel";
            readonly messages: readonly [
                "activeMessage"
            ];
            readonly reply: {
                readonly channel: "activeChannel";
                readonly messages: readonly [
                    "activeMessage"
                ];
            };
        };
    };
    operationWithDeprecatedChannelAndReply: {
        action: "receive";
    };
}
export interface components {
    schemas: {
        containerReferencingRemovedFields: {
            keptField: string;
        };
    };
    messages: {
        revivedFromDeprecatedTrait: {
            payload: string;
            headers: {
                legacyHeader: string;
            };
        };
        messageWithDeprecatedTraitHeaders: {
            payload: string;
        };
        messageWithDeprecatedInlinePayload: {};
        messageReferencingDeprecatedInlinePayload: {};
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: {
        activeReplyWithMixedRefs: {
            channel: channels["activeChannel"];
            messages: [
                channels["activeChannel"]["messages"]["activeMessage"]
            ];
        };
    };
    serverVariables: never;
    messageTraits: {
        activeTrait: {
            headers?: {
                activeHeader?: string;
            };
        };
        traitWithDeprecatedHeaders: {};
        traitWithDeprecatedInlineHeaders: {};
    };
    operationTraits: {
        traitWithDeprecatedReply: {
            bindings: unknown;
        };
        traitWithActiveReply: {
            reply: components["replies"]["activeReplyWithMixedRefs"];
        };
    };
    replyAddresses: never;
    correlationIds: never;
}
