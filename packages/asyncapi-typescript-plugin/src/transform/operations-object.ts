import type {
  AsyncAPIContext,
  AsyncAPIMessageObject,
  AsyncAPIOperationObject,
  AsyncAPIReplyAddressObject,
  ReferenceObject,
} from '../types.js';
import {
  addJSDocComment,
  oapiRef,
  tsLiteral,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript/dist/lib/ts.js';
import { getEntries } from 'openapi-typescript/dist/lib/utils.js';
import ts from 'typescript';
import {
  extractChannelKeyFromRef,
  extractChannelMessageRef,
} from '../utils/json-pointer.js';
import {
  createReadonlyProperty,
  createReadonlyRefsProperty,
  createReadonlyStringTuple,
  createStringLiteralType,
} from '../utils/ref-metadata.js';
import { transformLocationDescriptionValue } from './location-description.js';

export default function transformOperationsObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const operationsObj = ctx.rawSchema.operations as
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

    const operationChannel = transformOperationChannelRef(
      operation.channel,
      ctx
    );
    if (operationChannel) {
      operationMembers.push(operationChannel.property);
    }

    const operationMessages = transformOperationMessages(
      operation.messages,
      ctx
    );
    if (operationMessages.property) {
      operationMembers.push(operationMessages.property);
    }

    if (operation.reply) {
      const replyMembers: ts.TypeElement[] = [];

      if (operation.reply.address) {
        const replyAddress = operation.reply.address as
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

      const replyChannel = transformOperationChannelRef(
        operation.reply.channel,
        ctx
      );
      if (replyChannel) {
        refReplyChannelId = replyChannel.channelId;
        replyMembers.push(replyChannel.property);
      }

      const replyMessages = transformOperationMessages(
        operation.reply.messages,
        ctx
      );
      refReplyMessageKeys = replyMessages.messageKeys;
      if (replyMessages.property) {
        replyMembers.push(replyMessages.property);
      }

      if (replyMembers.length > 0) {
        operationMembers.push(
          ts.factory.createPropertySignature(
            tsModifiers({ readonly: ctx.immutable }),
            tsPropertyIndex('reply'),
            undefined,
            ts.factory.createTypeLiteralNode(replyMembers)
          )
        );
      }
    }

    if (operation.summary) {
      operationMembers.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('summary'),
          undefined,
          tsLiteral(operation.summary)
        )
      );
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

    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex(operationId),
        undefined,
        ts.factory.createTypeLiteralNode(operationMembers)
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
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
      ts.factory.createIndexedAccessTypeNode(
        ts.factory.createTypeReferenceNode('channels'),
        createStringLiteralType(channelId)
      )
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
            ts.factory.createIndexedAccessTypeNode(
              ts.factory.createIndexedAccessTypeNode(
                ts.factory.createIndexedAccessTypeNode(
                  ts.factory.createTypeReferenceNode('channels'),
                  createStringLiteralType(channelMessageRef.channelId)
                ),
                createStringLiteralType('messages')
              ),
              createStringLiteralType(channelMessageRef.messageKey)
            )
          );
          messageKeys.push(channelMessageRef.messageKey);
        } else {
          messageTypes.push(oapiRef(message.$ref));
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
          ts.factory.createTupleTypeNode(messageTypes)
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
