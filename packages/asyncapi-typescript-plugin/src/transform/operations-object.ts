import type {
  AsyncAPIContext,
  AsyncAPIMessageObject,
  AsyncAPIOperationObject,
  AsyncAPIOperationReplyObject,
  AsyncAPIReplyAddressObject,
  ReferenceObject,
} from '../types.js';
import {
  addJSDocComment,
  getEntries,
  tsLiteral,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildLocalRefType,
  createIndexedAccessType,
  extractChannelKeyFromRef,
  extractChannelMessageRef,
} from '../utils/json-pointer.js';
import {
  createReadonlyProperty,
  createReadonlyRefsProperty,
  createReadonlyStringTuple,
  createStringLiteralType,
} from '../utils/ref-metadata.js';
import { addSchemaDocComment, createTupleType } from '../utils/ts.js';
import { transformLocationDescriptionValue } from './location-description.js';

export default function transformOperationsObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const operationsObj = ctx.schema.operations as
    | Record<string, AsyncAPIOperationObject>
    | undefined;

  if (!operationsObj || typeof operationsObj !== 'object') {
    return ts.factory.createTypeLiteralNode([]);
  }

  const members: ts.TypeElement[] = [];

  for (const [operationId, operation] of getEntries(operationsObj, ctx)) {
    if (!operation || typeof operation !== 'object') {
      continue;
    }

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(operationId),
      undefined,
      transformOperationObject(operation, ctx)
    );

    if (!('$ref' in operation)) {
      addSchemaDocComment(operation, property);
    }

    members.push(property);
  }

  return ts.factory.createTypeLiteralNode(members);
}

/**
 * Transforms an AsyncAPI Operation Object into a TypeScript type literal node.
 *
 * @returns A TypeScript `TypeNode` representing the operation's action, channel, messages, reply, and `$refs`.
 */
export function transformOperationObject(
  operation: AsyncAPIOperationObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const operationMembers: ts.TypeElement[] = [];
  let refReplyChannelId: string | undefined;
  let refReplyMessageKeys: string[] = [];

  if (operation.action) {
    operationMembers.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('action'),
        undefined,
        tsLiteral(operation.action)
      )
    );
  }

  const operationChannel = transformOperationChannelRef(operation.channel, ctx);
  if (operationChannel) {
    operationMembers.push(operationChannel.property);
  }

  const operationMessages = transformOperationMessages(operation.messages, ctx);
  if (operationMessages.property) {
    operationMembers.push(operationMessages.property);
  }

  if (
    operation.reply &&
    typeof operation.reply === 'object' &&
    !('$ref' in operation.reply)
  ) {
    const replyResult = buildOperationReplyMembers(operation.reply, ctx);
    refReplyChannelId = replyResult.replyChannelId;
    refReplyMessageKeys = replyResult.replyMessageKeys;

    if (replyResult.members.length > 0) {
      operationMembers.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('reply'),
          undefined,
          ts.factory.createTypeLiteralNode(replyResult.members)
        )
      );
    }
  }

  if (ctx.refMetadata) {
    const refsProperty = createOperationRefsProperty({
      channel: operationChannel?.channelId,
      messages: operationMessages.messageKeys,
      replyChannel: refReplyChannelId,
      replyMessages: refReplyMessageKeys,
    });
    if (refsProperty) {
      operationMembers.push(refsProperty);
    }
  }

  return ts.factory.createTypeLiteralNode(operationMembers);
}

/**
 * Transforms an AsyncAPI Operation Reply Object into a TypeScript type literal node.
 *
 * @returns A TypeScript `TypeNode` representing the reply's address, channel, and messages.
 */
export function transformOperationReplyObject(
  reply: AsyncAPIOperationReplyObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const { members } = buildOperationReplyMembers(reply, ctx);
  return ts.factory.createTypeLiteralNode(members);
}

function buildOperationReplyMembers(
  reply: AsyncAPIOperationReplyObject,
  ctx: AsyncAPIContext
): {
  members: ts.TypeElement[];
  replyChannelId: string | undefined;
  replyMessageKeys: string[];
} {
  const replyMembers: ts.TypeElement[] = [];
  let replyChannelId: string | undefined;

  if (reply.address) {
    const replyAddress = reply.address as
      | AsyncAPIReplyAddressObject
      | ReferenceObject;
    const addressType = transformLocationDescriptionValue(
      replyAddress,
      'replyAddresses',
      ctx
    );

    const addressProperty = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('address'),
      undefined,
      addressType
    );

    if (!('$ref' in replyAddress)) {
      addJSDocComment(replyAddress as unknown as any, addressProperty);
    }

    replyMembers.push(addressProperty);
  }

  const replyChannel = transformOperationChannelRef(reply.channel, ctx);
  if (replyChannel) {
    replyChannelId = replyChannel.channelId;
    replyMembers.push(replyChannel.property);
  }

  const replyMessages = transformOperationMessages(reply.messages, ctx);
  if (replyMessages.property) {
    replyMembers.push(replyMessages.property);
  }

  return {
    members: replyMembers,
    replyChannelId,
    replyMessageKeys: replyMessages.messageKeys,
  };
}

function transformOperationChannelRef(
  channelRef: ReferenceObject | undefined,
  ctx: AsyncAPIContext
): { channelId: string; property: ts.PropertySignature } | undefined {
  if (!channelRef || !('$ref' in channelRef)) {
    return undefined;
  }

  const channelId = extractChannelKeyFromRef(channelRef.$ref);
  if (!channelId) {
    return undefined;
  }

  return {
    channelId,
    property: ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('channel'),
      undefined,
      createIndexedAccessType('channels', [channelId])
    ),
  };
}

function transformOperationMessages(
  messages: (ReferenceObject | AsyncAPIMessageObject)[] | undefined,
  ctx: AsyncAPIContext
): { messageKeys: string[]; property: ts.PropertySignature | undefined } {
  const messageTypes: ts.TypeNode[] = [];
  const messageKeys: string[] = [];

  if (messages && Array.isArray(messages)) {
    for (const message of messages) {
      if (message && '$ref' in message) {
        const channelMessageRef = extractChannelMessageRef(message.$ref);
        if (channelMessageRef) {
          messageTypes.push(
            createIndexedAccessType('channels', [
              channelMessageRef.channelId,
              'messages',
              channelMessageRef.messageKey,
            ])
          );
          messageKeys.push(channelMessageRef.messageKey);
        } else {
          messageTypes.push(buildLocalRefType(message.$ref));
        }
      }
    }
  }

  const property =
    messageTypes.length > 0
      ? ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('messages'),
          undefined,
          createTupleType(messageTypes, ctx.immutable)
        )
      : undefined;

  return { messageKeys, property };
}

function createOperationRefsProperty({
  channel,
  messages,
  replyChannel,
  replyMessages,
}: {
  channel: string | undefined;
  messages: readonly string[];
  replyChannel: string | undefined;
  replyMessages: readonly string[];
}): ts.PropertySignature | undefined {
  const refsMembers = createChannelMessagesRefsMembers(channel, messages);
  const replyRefsMembers = createChannelMessagesRefsMembers(
    replyChannel,
    replyMessages
  );

  if (replyRefsMembers.length > 0) {
    refsMembers.push(
      createReadonlyProperty(
        'reply',
        ts.factory.createTypeLiteralNode(replyRefsMembers)
      )
    );
  }

  if (refsMembers.length === 0) {
    return undefined;
  }

  return createReadonlyRefsProperty(refsMembers);
}

function createChannelMessagesRefsMembers(
  channel: string | undefined,
  messages: readonly string[]
): ts.TypeElement[] {
  const members: ts.TypeElement[] = [];

  if (channel) {
    members.push(
      createReadonlyProperty('channel', createStringLiteralType(channel))
    );
  }

  if (messages.length > 0) {
    members.push(
      createReadonlyProperty('messages', createReadonlyStringTuple(messages))
    );
  }

  return members;
}
