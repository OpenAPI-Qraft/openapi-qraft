import type {
  AsyncAPIContext,
  AsyncAPIMessageObject,
  AsyncAPIOperationObject,
  AsyncAPIOperationReplyObject,
  AsyncAPIOperationTraitObject,
  ReferenceObject,
} from '../types.js';
import type { ResolvedTrait } from '../utils/merge-traits.js';
import type { SchemaDocCommentSource } from '../utils/ts.js';
import {
  createRef,
  getEntries,
  tsLiteral,
  tsModifiers,
  tsPropertyIndex,
  UNKNOWN,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildLocalRefType,
  createIndexedAccessType,
  extractChannelKeyFromRef,
  extractChannelMessageRef,
  extractComponentChannelMessageRef,
  extractComponentKeyFromRef,
} from '../utils/json-pointer.js';
import {
  applyResolvedTraits,
  applyTraits,
  collectFieldValues,
  collectTraitFieldSources,
  isPlainObject,
  mergeJsonPatch,
  resolveTraits,
} from '../utils/merge-traits.js';
import {
  createReadonlyProperty,
  createReadonlyRefsProperty,
  createReadonlyStringTuple,
  createStringLiteralType,
} from '../utils/ref-metadata.js';
import {
  addSchemaDocComment,
  createTupleType,
  isDeprecatedEntry,
  isReferenceObject,
} from '../utils/ts.js';
import {
  createLocationDescriptionProperty,
  resolveMergedLocationDescription,
} from './location-description.js';
import transformMessageObject from './messages-object.js';

export default function transformOperationsObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const operationsObj = ctx.schema.operations as
    | Record<string, AsyncAPIOperationObject | ReferenceObject>
    | undefined;

  if (!operationsObj || typeof operationsObj !== 'object') {
    return ts.factory.createTypeLiteralNode([]);
  }

  const members: ts.TypeElement[] = [];

  for (const [operationId, operation] of getEntries(operationsObj, ctx)) {
    if (
      !operation ||
      typeof operation !== 'object' ||
      isDeprecatedEntry(operation, ctx)
    ) {
      continue;
    }

    if (isReferenceObject(operation)) {
      members.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex(operationId),
          undefined,
          buildLocalRefType(operation.$ref, ctx)
        )
      );
      continue;
    }

    const mergedDocSource = getMergedOperationDocSource(operation, ctx);

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(operationId),
      undefined,
      transformOperationObject(
        operation,
        ctx,
        createRef(['operations', operationId])
      )
    );

    addSchemaDocComment(mergedDocSource, property);
    members.push(property);
  }

  return ts.factory.createTypeLiteralNode(members);
}

/**
 * Returns the merged TSDoc metadata source for an operation after applying `operation.traits`
 * via RFC 7396 JSON Merge Patch.
 *
 * @returns A `SchemaDocCommentSource` containing effective `title`, `summary`, `description`,
 * and `deprecated` fields inherited from traits unless overridden by the operation.
 */
export function getMergedOperationDocSource(
  operation: AsyncAPIOperationObject,
  ctx: AsyncAPIContext
): SchemaDocCommentSource {
  return applyTraits(operation, ctx);
}

/**
 * Transforms an AsyncAPI Operation Object into a TypeScript type literal node.
 *
 * @returns A TypeScript `TypeNode` representing the operation's action, channel, messages, reply, and `$refs`.
 */
export function transformOperationObject(
  operation: AsyncAPIOperationObject,
  ctx: AsyncAPIContext,
  operationPath = '#/operations'
): ts.TypeNode {
  const { traits, ...operationWithoutTraits } = operation;
  const resolvedTraits = resolveTraits<AsyncAPIOperationTraitObject>(
    traits,
    ctx
  );
  const mergedOperation = applyResolvedTraits(
    resolvedTraits,
    operationWithoutTraits
  );

  const operationMembers: ts.TypeElement[] = [];
  let refReplyChannelId: string | undefined;
  let refReplyMessageKeys: string[] = [];

  if (mergedOperation.action) {
    operationMembers.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('action'),
        undefined,
        tsLiteral(mergedOperation.action)
      )
    );
  }

  const operationChannel = transformOperationChannelRef(
    mergedOperation.channel,
    ctx
  );
  if (operationChannel) {
    operationMembers.push(operationChannel.property);
  }

  const operationMessages = transformOperationMessages(
    mergedOperation.messages,
    ctx,
    createRef([operationPath, 'messages'])
  );
  if (operationMessages.property) {
    operationMembers.push(operationMessages.property);
  }

  const replyResult = transformMergedOperationReply(
    resolvedTraits,
    operationWithoutTraits,
    ctx,
    createRef([operationPath, 'reply'])
  );
  if (replyResult) {
    refReplyChannelId = replyResult.replyChannelId;
    refReplyMessageKeys = replyResult.replyMessageKeys;
    operationMembers.push(replyResult.property);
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
  ctx: AsyncAPIContext,
  replyPath = '#/components/replies'
): ts.TypeNode {
  const addressValues = reply.address !== undefined ? [reply.address] : [];
  const { members } = buildOperationReplyMembers(
    reply,
    addressValues,
    ctx,
    replyPath
  );
  return ts.factory.createTypeLiteralNode(members);
}

function transformMergedOperationReply(
  resolvedTraits: readonly ResolvedTrait<AsyncAPIOperationTraitObject>[],
  operationWithoutTraits: Record<string, unknown>,
  ctx: AsyncAPIContext,
  replyPath: string
):
  | {
      property: ts.PropertySignature;
      replyChannelId: string | undefined;
      replyMessageKeys: string[];
    }
  | undefined {
  const sources = collectTraitFieldSources(
    resolvedTraits,
    operationWithoutTraits,
    'reply'
  );
  if (sources.length === 0) {
    return undefined;
  }

  if (sources.length === 1) {
    const single = sources[0].value;
    if (isReferenceObject(single)) {
      if (isDeprecatedEntry(single, ctx)) {
        return undefined;
      }

      const resolvedReply = ctx.resolve<unknown>(single.$ref);
      const replyRefs = isPlainObject(resolvedReply)
        ? extractOperationReplyRefs(
            resolvedReply as AsyncAPIOperationReplyObject,
            ctx
          )
        : { replyChannelId: undefined, replyMessageKeys: [] };

      return {
        property: ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('reply'),
          undefined,
          buildLocalRefType(single.$ref, ctx)
        ),
        replyChannelId: replyRefs.replyChannelId,
        replyMessageKeys: replyRefs.replyMessageKeys,
      };
    }

    if (!isPlainObject(single)) {
      return undefined;
    }

    const replyObject = single as AsyncAPIOperationReplyObject;
    const addressValues =
      replyObject.address !== undefined ? [replyObject.address] : [];
    const replyResult = buildOperationReplyMembers(
      replyObject,
      addressValues,
      ctx,
      replyPath
    );
    if (replyResult.members.length === 0) {
      return undefined;
    }

    return {
      property: ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('reply'),
        undefined,
        ts.factory.createTypeLiteralNode(replyResult.members)
      ),
      replyChannelId: replyResult.replyChannelId,
      replyMessageKeys: replyResult.replyMessageKeys,
    };
  }

  const lastValue = sources[sources.length - 1].value;
  if (isReferenceObject(lastValue)) {
    const resolvedLast = ctx.resolve<unknown>(lastValue.$ref);
    if (!isPlainObject(resolvedLast)) {
      return {
        property: ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex('reply'),
          undefined,
          UNKNOWN
        ),
        replyChannelId: undefined,
        replyMessageKeys: [],
      };
    }
  }

  const resolvedReplies: Record<string, unknown>[] = [];
  let mergedReply: unknown = {};

  for (const source of sources) {
    const resolved = isReferenceObject(source.value)
      ? ctx.resolve<unknown>(source.value.$ref)
      : source.value;
    if (!isPlainObject(resolved)) {
      continue;
    }

    resolvedReplies.push(resolved);
    mergedReply = mergeJsonPatch(mergedReply, resolved);
  }

  if (resolvedReplies.length === 0 || !isPlainObject(mergedReply)) {
    return undefined;
  }

  const addressValues = collectFieldValues(resolvedReplies, 'address');
  const replyResult = buildOperationReplyMembers(
    mergedReply as AsyncAPIOperationReplyObject,
    addressValues,
    ctx,
    replyPath
  );
  if (replyResult.members.length === 0) {
    return undefined;
  }

  return {
    property: ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('reply'),
      undefined,
      ts.factory.createTypeLiteralNode(replyResult.members)
    ),
    replyChannelId: replyResult.replyChannelId,
    replyMessageKeys: replyResult.replyMessageKeys,
  };
}

function buildOperationReplyMembers(
  reply: AsyncAPIOperationReplyObject,
  addressValues: readonly unknown[],
  ctx: AsyncAPIContext,
  replyPath: string
): {
  members: ts.TypeElement[];
  replyChannelId: string | undefined;
  replyMessageKeys: string[];
} {
  const replyMembers: ts.TypeElement[] = [];
  let replyChannelId: string | undefined;

  const resolvedAddress = resolveMergedLocationDescription(
    addressValues,
    'replyAddresses',
    ctx
  );

  if (resolvedAddress) {
    replyMembers.push(
      createLocationDescriptionProperty('address', resolvedAddress, ctx)
    );
  }

  const replyChannel = transformOperationChannelRef(reply.channel, ctx);
  if (replyChannel) {
    replyChannelId = replyChannel.channelId;
    replyMembers.push(replyChannel.property);
  }

  const replyMessages = transformOperationMessages(
    reply.messages,
    ctx,
    createRef([replyPath, 'messages'])
  );
  if (replyMessages.property) {
    replyMembers.push(replyMessages.property);
  }

  return {
    members: replyMembers,
    replyChannelId,
    replyMessageKeys: replyMessages.messageKeys,
  };
}

function extractOperationReplyRefs(
  reply: AsyncAPIOperationReplyObject,
  ctx: AsyncAPIContext
): {
  replyChannelId: string | undefined;
  replyMessageKeys: string[];
} {
  const channelRef = resolveOperationChannelRef(reply.channel, ctx);
  const replyMessageKeys: string[] = [];

  if (Array.isArray(reply.messages)) {
    for (const message of reply.messages) {
      if (!isReferenceObject(message) || isDeprecatedEntry(message, ctx)) {
        continue;
      }

      const channelMessageRef =
        extractChannelMessageRef(message.$ref) ??
        extractComponentChannelMessageRef(message.$ref);
      if (channelMessageRef) {
        replyMessageKeys.push(channelMessageRef.messageKey);
      }
    }
  }

  return {
    replyChannelId: channelRef?.channelId,
    replyMessageKeys,
  };
}

function resolveOperationChannelRef(
  channelRef: ReferenceObject | undefined,
  ctx: AsyncAPIContext
): { channelId: string; type: ts.TypeNode } | undefined {
  if (!isReferenceObject(channelRef) || isDeprecatedEntry(channelRef, ctx)) {
    return undefined;
  }

  const rootChannelId = extractChannelKeyFromRef(channelRef.$ref);
  if (rootChannelId) {
    return {
      channelId: rootChannelId,
      type: createIndexedAccessType('channels', [rootChannelId]),
    };
  }

  const componentChannelId = extractComponentKeyFromRef(
    channelRef.$ref,
    'channels'
  );
  if (componentChannelId) {
    return {
      channelId: componentChannelId,
      type: createIndexedAccessType('components', [
        'channels',
        componentChannelId,
      ]),
    };
  }

  return undefined;
}

function transformOperationChannelRef(
  channelRef: ReferenceObject | undefined,
  ctx: AsyncAPIContext
): { channelId: string; property: ts.PropertySignature } | undefined {
  const resolved = resolveOperationChannelRef(channelRef, ctx);
  if (!resolved) {
    return undefined;
  }

  return {
    channelId: resolved.channelId,
    property: ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('channel'),
      undefined,
      resolved.type
    ),
  };
}

function transformOperationMessages(
  messages: (ReferenceObject | AsyncAPIMessageObject)[] | undefined,
  ctx: AsyncAPIContext,
  messagesPath: string
): { messageKeys: string[]; property: ts.PropertySignature | undefined } {
  const messageTypes: ts.TypeNode[] = [];
  const messageKeys: string[] = [];

  if (messages && Array.isArray(messages)) {
    for (let index = 0; index < messages.length; index++) {
      const message = messages[index];
      if (
        !message ||
        typeof message !== 'object' ||
        isDeprecatedEntry(message, ctx)
      ) {
        continue;
      }

      if (isReferenceObject(message)) {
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
          continue;
        }

        const componentChannelMessageRef = extractComponentChannelMessageRef(
          message.$ref
        );
        if (componentChannelMessageRef) {
          messageTypes.push(
            createIndexedAccessType('components', [
              'channels',
              componentChannelMessageRef.channelId,
              'messages',
              componentChannelMessageRef.messageKey,
            ])
          );
          messageKeys.push(componentChannelMessageRef.messageKey);
          continue;
        }

        messageTypes.push(buildLocalRefType(message.$ref, ctx));
        continue;
      }

      messageTypes.push(
        transformMessageObject(message, {
          path: createRef([messagesPath, String(index)]),
          ctx,
        })
      );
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
