import type {
  AsyncAPIContext,
  AsyncAPIParameterObject,
  AsyncAPIServerVariableObject,
  ReferenceObject,
} from '../types.js';
import { tsLiteral, tsModifiers, tsPropertyIndex } from 'openapi-typescript';
import ts from 'typescript';
import { buildLocalRefType } from '../utils/json-pointer.js';
import {
  addSchemaDocComment,
  createTupleType,
  isReferenceObject,
} from '../utils/ts.js';

/**
 * Builds a property signature for an AsyncAPI 3.0 Parameter Object entry,
 * emitting a local `$ref` alias or an object literal containing present
 * `location`, `default`, and `enum` tuple fields with clean TSDoc.
 *
 * @returns A TypeScript `PropertySignature` node for the parameter.
 * @remarks Deliberately omits `enum` when attaching TSDoc so `addJSDocComment` never emits `@enum {unknown}`.
 */
export function createParameterProperty(
  name: string,
  value: AsyncAPIParameterObject | ReferenceObject,
  ctx: AsyncAPIContext
): ts.PropertySignature {
  if (isReferenceObject(value)) {
    return ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(name),
      undefined,
      buildLocalRefType(value.$ref, ctx)
    );
  }

  const property = ts.factory.createPropertySignature(
    tsModifiers({ readonly: ctx.immutable }),
    tsPropertyIndex(name),
    undefined,
    createParameterType(value, ctx)
  );

  addSchemaDocComment(value, property);

  return property;
}

/**
 * Builds a TypeScript object literal type for an AsyncAPI 3.0 Parameter Object.
 *
 * @returns A TypeScript `TypeNode` containing only the present `location`, `default`,
 * and `enum` tuple properties (or `{}` when none are present).
 */
export function createParameterType(
  parameter: AsyncAPIParameterObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  return createStructuredObjectType(parameter, true, ctx);
}

/**
 * Builds a TypeScript object literal type for an AsyncAPI 3.0 Server Variable Object.
 *
 * @returns A TypeScript `TypeNode` containing only the present `default` and `enum`
 * tuple properties (or `{}` when none are present).
 */
export function createServerVariableType(
  variable: AsyncAPIServerVariableObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  return createStructuredObjectType(variable, false, ctx);
}

function createStructuredObjectType(
  value: AsyncAPIParameterObject | AsyncAPIServerVariableObject,
  includeLocation: boolean,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (
    includeLocation &&
    'location' in value &&
    typeof value.location === 'string' &&
    value.location
  ) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('location'),
        undefined,
        tsLiteral(value.location)
      )
    );
  }

  if (typeof value.default === 'string') {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('default'),
        undefined,
        tsLiteral(value.default)
      )
    );
  }

  const enumValues = Array.isArray(value.enum)
    ? value.enum.filter((entry): entry is string => typeof entry === 'string')
    : [];
  if (enumValues.length > 0) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('enum'),
        undefined,
        createTupleType(enumValues.map(tsLiteral), ctx.immutable)
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}
