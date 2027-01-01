import type {
  AsyncAPIChannelObject,
  AsyncAPIContext,
  AsyncAPIParameterObject,
  ReferenceObject,
} from '../types.js';
import {
  getEntries,
  NEVER,
  tsLiteral,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildLocalRefType,
  createIndexedAccessType,
  extractServerKeyFromRef,
} from '../utils/json-pointer.js';
import {
  createReadonlyProperty,
  createReadonlyRefsProperty,
  createReadonlyStringTuple,
} from '../utils/ref-metadata.js';
import {
  addSchemaDocComment,
  createTupleType,
  isDeprecatedEntry,
} from '../utils/ts.js';
import { createParameterProperty } from './parameter-object.js';

export default function transformChannelsObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const channelsObj = ctx.schema.channels as
    | Record<string, AsyncAPIChannelObject>
    | undefined;

  if (!channelsObj || typeof channelsObj !== 'object') {
    return ts.factory.createTypeLiteralNode([]);
  }

  const members: ts.TypeElement[] = [];

  for (const [channelId, channel] of getEntries(channelsObj, ctx)) {
    if (!channel || typeof channel !== 'object') {
      continue;
    }

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(channelId),
      undefined,
      transformChannelObject(channel, ctx)
    );

    if (!('$ref' in channel)) {
      addSchemaDocComment(channel, property);
    }

    members.push(property);
  }

  return ts.factory.createTypeLiteralNode(members);
}

/**
 * Transforms an AsyncAPI Channel Object into a TypeScript type literal node.
 *
 * @returns A TypeScript `TypeNode` representing the channel's address, messages, parameters, servers, and `$refs`.
 */
export function transformChannelObject(
  channel: AsyncAPIChannelObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const channelMembers: ts.TypeElement[] = [];

  if (channel.address !== undefined) {
    channelMembers.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('address'),
        undefined,
        tsLiteral(channel.address)
      )
    );
  }

  if (channel.messages && typeof channel.messages === 'object') {
    const messageMembers: ts.TypeElement[] = [];

    for (const [messageId, message] of Object.entries(channel.messages)) {
      let messageType: ts.TypeNode;

      if (message && '$ref' in message) {
        messageType = buildLocalRefType((message as ReferenceObject).$ref);
      } else {
        messageType = ts.factory.createKeywordTypeNode(
          ts.SyntaxKind.UnknownKeyword
        );
      }

      messageMembers.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex(messageId),
          undefined,
          messageType
        )
      );
    }

    channelMembers.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('messages'),
        undefined,
        messageMembers.length > 0
          ? ts.factory.createTypeLiteralNode(messageMembers)
          : NEVER
      )
    );
  }

  if (channel.parameters && typeof channel.parameters === 'object') {
    const paramMembers: ts.TypeElement[] = [];

    for (const [paramId, param] of getEntries<
      AsyncAPIParameterObject | ReferenceObject
    >(channel.parameters, ctx)) {
      if (
        !param ||
        typeof param !== 'object' ||
        isDeprecatedEntry(param, ctx)
      ) {
        continue;
      }

      paramMembers.push(createParameterProperty(paramId, param, ctx));
    }

    channelMembers.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('parameters'),
        undefined,
        paramMembers.length > 0
          ? ts.factory.createTypeLiteralNode(paramMembers)
          : NEVER
      )
    );
  }

  if (channel.servers && Array.isArray(channel.servers)) {
    const serverTypes: ts.TypeNode[] = [];
    const refServerIds: string[] = [];

    for (const serverRef of channel.servers) {
      if (serverRef && '$ref' in serverRef) {
        const serverId = extractServerKeyFromRef(serverRef.$ref);

        if (serverId) {
          refServerIds.push(serverId);
          serverTypes.push(createIndexedAccessType('servers', [serverId]));
        }
      }
    }

    if (serverTypes.length > 0) {
      channelMembers.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('servers'),
          undefined,
          createTupleType(serverTypes, ctx.immutable)
        )
      );
    }

    if (ctx.refMetadata && refServerIds.length > 0) {
      channelMembers.push(
        createReadonlyRefsProperty([
          createReadonlyProperty(
            'servers',
            createReadonlyStringTuple(refServerIds)
          ),
        ])
      );
    }
  }

  return ts.factory.createTypeLiteralNode(channelMembers);
}
