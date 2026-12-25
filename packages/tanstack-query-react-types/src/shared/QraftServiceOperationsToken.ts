import type { OperationSchema } from './RequestFn.js';

/**
 * A unique symbol that exists only at type-level and is used for type inference of services.
 * This symbol does not exist at runtime and cannot be accessed or used for data operations.
 * It serves purely as a TypeScript type mechanism to infer and enforce correct service types
 * when services are passed as variables in the type system.
 */
export declare const QraftServiceOperationsToken: unique symbol;
export type QraftServiceOperationsToken = typeof QraftServiceOperationsToken;

/**
 * Represents a generated service operation descriptor, pairing its runtime
 * {@link OperationSchema} with its type-level operation definition on `TService`.
 *
 * @remarks
 * Defined as an `interface` (rather than a `type` alias) so TypeScript preserves
 * the reference in emitted `.d.ts` files instead of inline-expanding `TService[TOperationName]`.
 */
export interface QraftServiceOperation<
  TSchema extends OperationSchema,
  TService,
  TOperationName extends keyof TService,
> {
  schema: TSchema;
  [QraftServiceOperationsToken]: TService[TOperationName];
}
