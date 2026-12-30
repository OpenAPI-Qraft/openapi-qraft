import type {
  AsyncAPIContext,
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
  extractChannelMessageKeyFromRef,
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
    let refChannelId: string | undefined;
    const refMessageKeys: string[] = [];
    let refReplyChannelId: string | undefined;
    const refReplyMessageKeys: string[] = [];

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

    if (operation.channel && '$ref' in operation.channel) {
      const channelRef = (operation.channel as ReferenceObject).$ref;
      const channelId = extractChannelKeyFromRef(channelRef);

      if (channelId) {
        refChannelId = channelId;
        operationMembers.push(
          ts.factory.createPropertySignature(
            tsModifiers({ readonly: ctx.immutable }),
            tsPropertyIndex('channel'),
            undefined,
            ts.factory.createIndexedAccessTypeNode(
              ts.factory.createTypeReferenceNode('channels'),
              createStringLiteralType(channelId)
            )
          )
        );
      }
    }

    if (operation.messages && Array.isArray(operation.messages)) {
      const messageTypes: ts.TypeNode[] = [];

      for (const message of operation.messages) {
        if (message && '$ref' in message) {
          const messageRef = (message as ReferenceObject).$ref;
          messageTypes.push(oapiRef(messageRef));
          const messageKey = extractChannelMessageKeyFromRef(messageRef);
          if (messageKey) {
            refMessageKeys.push(messageKey);
          }
        }
      }

      if (messageTypes.length > 0) {
        operationMembers.push(
          ts.factory.createPropertySignature(
            tsModifiers({ readonly: ctx.immutable }),
            tsPropertyIndex('messages'),
            undefined,
            ts.factory.createTupleTypeNode(messageTypes)
          )
        );
      }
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

      if (operation.reply.channel && '$ref' in operation.reply.channel) {
        const replyChannelRef = (operation.reply.channel as ReferenceObject)
          .$ref;
        const replyChannelId = extractChannelKeyFromRef(replyChannelRef);

        if (replyChannelId) {
          refReplyChannelId = replyChannelId;
          replyMembers.push(
            ts.factory.createPropertySignature(
              tsModifiers({ readonly: ctx.immutable }),
              tsPropertyIndex('channel'),
              undefined,
              ts.factory.createIndexedAccessTypeNode(
                ts.factory.createTypeReferenceNode('channels'),
                createStringLiteralType(replyChannelId)
              )
            )
          );
        }
      }

      if (operation.reply.messages && Array.isArray(operation.reply.messages)) {
        const replyMessageTypes: ts.TypeNode[] = [];

        for (const message of operation.reply.messages) {
          if (message && '$ref' in message) {
            const messageRef = (message as ReferenceObject).$ref;
            replyMessageTypes.push(oapiRef(messageRef));
            const messageKey = extractChannelMessageKeyFromRef(messageRef);
            if (messageKey) {
              refReplyMessageKeys.push(messageKey);
            }
          }
        }

        if (replyMessageTypes.length > 0) {
          replyMembers.push(
            ts.factory.createPropertySignature(
              tsModifiers({ readonly: ctx.immutable }),
              tsPropertyIndex('messages'),
              undefined,
              ts.factory.createTupleTypeNode(replyMessageTypes)
            )
          );
        }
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
        channel: refChannelId,
        messages: refMessageKeys,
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
  const refsMembers: ts.TypeElement[] = [];

  if (channel) {
    refsMembers.push(
      createReadonlyProperty('channel', createStringLiteralType(channel))
    );
  }

  if (messages.length > 0) {
    refsMembers.push(
      createReadonlyProperty('messages', createReadonlyStringTuple(messages))
    );
  }

  const replyRefsMembers: ts.TypeElement[] = [];

  if (replyChannel) {
    replyRefsMembers.push(
      createReadonlyProperty('channel', createStringLiteralType(replyChannel))
    );
  }

  if (replyMessages.length > 0) {
    replyRefsMembers.push(
      createReadonlyProperty(
        'messages',
        createReadonlyStringTuple(replyMessages)
      )
    );
  }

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
