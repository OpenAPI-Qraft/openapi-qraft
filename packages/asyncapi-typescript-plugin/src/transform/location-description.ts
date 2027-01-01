import type { AsyncAPIContext, ReferenceObject } from '../types.js';
import { tsModifiers, tsPropertyIndex } from 'openapi-typescript';
import ts from 'typescript';
import {
  createIndexedAccessType,
  extractComponentKeyFromRef,
} from '../utils/json-pointer.js';

export interface LocationDescriptionObject {
  location?: string;
  description?: string;
}

export function createLocationDescriptionType(
  obj: LocationDescriptionObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (obj.location) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('location'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(obj.location)
        )
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}

export function transformLocationDescriptionValue(
  obj: LocationDescriptionObject | ReferenceObject,
  componentKey: 'correlationIds' | 'replyAddresses',
  ctx: AsyncAPIContext
): ts.TypeNode {
  if ('$ref' in obj) {
    const name = extractComponentKeyFromRef(obj.$ref, componentKey);
    if (name) {
      return createIndexedAccessType('components', [componentKey, name]);
    }
    return ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);
  }

  return createLocationDescriptionType(obj, ctx);
}
