import type {
  AsyncAPIContext,
  AsyncAPIServerObject,
  ReferenceObject,
} from '../types.js';
import {
  addJSDocComment,
  getEntries,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript';
import ts from 'typescript';
import { buildLocalRefType } from '../utils/json-pointer.js';
import { isDeprecatedEntry, isReferenceObject } from '../utils/ts.js';

export function transformServerObject(
  server: AsyncAPIServerObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (server.host) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('host'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(server.host)
        )
      )
    );
  }

  if (server.protocol) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('protocol'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(server.protocol)
        )
      )
    );
  }

  if (server.protocolVersion) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('protocolVersion'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(server.protocolVersion)
        )
      )
    );
  }

  if (server.pathname) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('pathname'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(server.pathname)
        )
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}

export default function transformServersObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const serversObj = ctx.schema.servers as
    | Record<string, AsyncAPIServerObject | ReferenceObject>
    | undefined;

  if (!serversObj || typeof serversObj !== 'object') {
    return ts.factory.createTypeLiteralNode([]);
  }

  const members: ts.TypeElement[] = [];

  for (const [serverId, server] of getEntries(serversObj, ctx)) {
    if (
      !server ||
      typeof server !== 'object' ||
      isDeprecatedEntry(server, ctx)
    ) {
      continue;
    }

    let serverType: ts.TypeNode;

    if (isReferenceObject(server)) {
      serverType = buildLocalRefType(server.$ref, ctx);
    } else {
      serverType = transformServerObject(server as AsyncAPIServerObject, ctx);
    }

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(serverId),
      undefined,
      serverType
    );

    if (!isReferenceObject(server)) {
      addJSDocComment(server as unknown as any, property);
    }

    members.push(property);
  }

  return ts.factory.createTypeLiteralNode(members);
}
