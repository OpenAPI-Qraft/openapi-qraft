import {
  QUESTION_TOKEN,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript/dist/lib/ts.js';
import ts from 'typescript';

/**
 * Creates an optional `readonly $refs?: { ... }` property signature for `$ref` key metadata.
 *
 * @returns A TypeScript `PropertySignature` node for `$refs`.
 */
export function createReadonlyRefsProperty(
  members: readonly ts.TypeElement[]
): ts.PropertySignature {
  return ts.factory.createPropertySignature(
    tsModifiers({ readonly: true }),
    tsPropertyIndex('$refs'),
    QUESTION_TOKEN,
    ts.factory.createTypeLiteralNode(members)
  );
}

/**
 * Creates a required `readonly` property signature used inside `$refs` metadata objects.
 *
 * @returns A TypeScript `PropertySignature` node with a `readonly` modifier.
 */
export function createReadonlyProperty(
  name: string,
  type: ts.TypeNode
): ts.PropertySignature {
  return ts.factory.createPropertySignature(
    tsModifiers({ readonly: true }),
    tsPropertyIndex(name),
    undefined,
    type
  );
}

/**
 * Creates a string literal type node.
 *
 * @returns A TypeScript `LiteralTypeNode` wrapping the string literal.
 */
export function createStringLiteralType(value: string): ts.LiteralTypeNode {
  return ts.factory.createLiteralTypeNode(
    ts.factory.createStringLiteral(value)
  );
}

/**
 * Creates a `readonly ["a", "b", ...]` tuple type node from string keys.
 *
 * @returns A TypeScript `TypeOperatorNode` wrapping a string literal tuple.
 */
export function createReadonlyStringTuple(
  values: readonly string[]
): ts.TypeNode {
  return ts.factory.createTypeOperatorNode(
    ts.SyntaxKind.ReadonlyKeyword,
    ts.factory.createTupleTypeNode(values.map(createStringLiteralType))
  );
}
