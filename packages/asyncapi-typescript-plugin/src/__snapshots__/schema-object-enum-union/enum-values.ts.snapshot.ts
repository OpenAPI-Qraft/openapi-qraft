export type servers = Record<string, never>;
export type channels = Record<string, never>;
export type operations = Record<string, never>;
export interface components {
    schemas: {
        Choice: ("alpha" | "beta") | ("gamma" | "delta");
        Alternative: ("one" | "two") | ("three" | "four");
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
type FlattenedDeepRequired<T> = {
    [K in keyof T]-?: FlattenedDeepRequired<T[K] extends unknown[] | undefined | null ? Extract<T[K], unknown[]>[number] : T[K]>;
};
type ReadonlyArray<T> = [
    Exclude<T, undefined>
] extends [
    unknown[]
] ? Readonly<Exclude<T, undefined>> : Readonly<Exclude<T, undefined>[]>;
export const choiceOneOf0Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Choice"]> = ["alpha", "beta"];
export const choiceOneOf1Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Choice"]> = ["gamma", "delta"];
export const alternativeAnyOf0Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Alternative"]> = ["one", "two"];
export const alternativeAnyOf1Values: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Alternative"]> = ["three", "four"];
