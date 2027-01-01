export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        Choice: ChoiceOneOf0 | ChoiceOneOf1;
        Alternative: AlternativeAnyOf0 | AlternativeAnyOf1;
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
export enum ChoiceOneOf0 {
    alpha = "alpha",
    beta = "beta"
}
export enum ChoiceOneOf1 {
    gamma = "gamma",
    delta = "delta"
}
export enum AlternativeAnyOf0 {
    one = "one",
    two = "two"
}
export enum AlternativeAnyOf1 {
    three = "three",
    four = "four"
}
