export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: never;
    messages: {
        nameless: {
            payload: string;
        };
        userSignedUp: {
            name: "UserSignedUpEvent";
            payload: string;
        };
        fromSingleTrait: {
            name: "FromFirstTrait";
            payload: string;
        };
        fromMultipleTraits: {
            name: "FromSecondTrait";
            payload: string;
        };
        overriddenByMessage: {
            name: "ExplicitMessageName";
            payload: string;
        };
        fromInlineTrait: {
            name: "FromInlineTrait";
            payload: string;
        };
        fromEscapedTrait: {
            name: "FromEscapedTrait";
            payload: string;
            headers: components["messageTraits"]["escaped/trait"]["headers"];
        };
        fromChainedTraitAlias: {
            payload: string;
            headers: components["messageTraits"]["aliasTrait"]["headers"];
            contentType: "text/plain";
            correlationId: components["correlationIds"]["aliasCorrelation"];
        };
        unresolvedTrait: {
            payload: string;
        };
        overriddenByInlineTrait: {
            payload: string;
            headers: {
                inlineHeader: number;
            };
            contentType: "application/json";
            correlationId: components["correlationIds"]["trace/id"];
        };
        inlineCorrelationOnly: {
            payload: string;
            correlationId: {
                location: "$message.header#/inlineCorrelation";
            };
        };
        mergedHeaders: {
            payload: string;
            headers: components["messageTraits"]["replyHeaders"]["headers"];
        };
        messageAndTraitHeaders: {
            payload: string;
            headers: {
                messageHeader: string;
            };
        };
    };
    parameters: never;
    securitySchemes: never;
    servers: never;
    channels: never;
    operations: never;
    replies: never;
    serverVariables: never;
    messageTraits: {
        firstTrait: {};
        secondTrait: {};
        headersOnly: {};
        baseTrait: {
            headers: {
                baseHeader: string;
            };
            correlationId: {
                location: "$message.header#/baseId";
            };
        };
        commonHeaders: {
            headers: {
                requestId: string;
                traceId?: string;
            };
        };
        replyHeaders: {
            headers: {
                replyTo: string;
            };
        };
        "escaped/trait": {
            headers: {
                traceId: string;
            };
        };
        aliasTrait: components["messageTraits"]["baseTrait"];
    };
    operationTraits: never;
    replyAddresses: never;
    correlationIds: {
        "trace/id": {
            location: "$message.header#/traceId";
        };
        aliasCorrelation: components["correlationIds"]["trace/id"];
    };
}
