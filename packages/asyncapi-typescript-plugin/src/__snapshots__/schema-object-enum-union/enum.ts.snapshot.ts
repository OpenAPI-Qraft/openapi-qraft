export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        Choice: Choice | Choice;
        Alternative: Alternative | Alternative;
    };
    messages: never;
    parameters: never;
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
export enum Choice {
    alpha = "alpha",
    beta = "beta"
}
export enum Choice {
    gamma = "gamma",
    delta = "delta"
}
export enum Alternative {
    one = "one",
    two = "two"
}
export enum Alternative {
    three = "three",
    four = "four"
}
