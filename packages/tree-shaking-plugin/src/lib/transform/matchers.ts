import type { NodePath } from '@babel/traverse';
import type {
  ClientBinding,
  CreateImportEntry,
  DiagnosticReason,
  FactoryCallbacksShape,
  GeneratedFactoryEntrypoint,
  InlineImportRequest,
  RuntimeArgument,
} from './types.js';
import * as t from '@babel/types';
import {
  getStaticMemberPath,
  getStaticMemberRoot,
  isCallCallee,
  isExpression,
  isMutationTarget,
  isPureArgumentExpression,
  isRuntimeArgument,
} from './ast-utils.js';
import { callbackNeedsOptions, isSupportedCallbackName } from './callbacks.js';

export type FactoryCallArgumentsValidationResult =
  | { ok: true; argKind: 'none' }
  | { ok: true; argKind: 'single'; expression: RuntimeArgument }
  | { ok: false; reason: DiagnosticReason };

export type MatchedClientCall = {
  client: ClientBinding;
  serviceName: string;
  operationName: string;
  callbackName: string;
};

export type MatchedInlineClientCall = {
  createImportPath: string;
  createImportLoadId: string;
  entrypoint: GeneratedFactoryEntrypoint;
  optionsExpression: RuntimeArgument | null;
  serviceName: string;
  operationName: string;
  callbackName: string;
};

export type MatchedSchemaAccess =
  | {
      kind: 'named';
      sourceKey: string;
      client: ClientBinding;
      serviceName: string;
      operationName: string;
    }
  | {
      kind: 'inline';
      sourceKey: string;
      createImportPath: string;
      createImportLoadId: string;
      entrypoint: GeneratedFactoryEntrypoint;
      serviceName: string;
      operationName: string;
    };

export function getOperationIdentityKey(
  client: Pick<ClientBinding, 'clientSourceKey' | 'bindingId'>,
  serviceName: string,
  operationName: string
): string {
  return [
    client.clientSourceKey,
    client.bindingId,
    serviceName,
    operationName,
  ].join(':');
}

export function getOperationGroupKey(
  client: Pick<ClientBinding, 'clientSourceKey' | 'bindingId'>,
  serviceName: string,
  operationName: string,
  scopeKey: string
): string {
  return [
    client.clientSourceKey,
    client.bindingId,
    serviceName,
    operationName,
    scopeKey,
  ].join(':');
}

export function getOperationUsageKey(
  client: Pick<ClientBinding, 'clientSourceKey' | 'bindingId'>,
  serviceName: string,
  operationName: string,
  callbackName: string,
  scopeKey: string
): string {
  return [
    client.clientSourceKey,
    client.bindingId,
    serviceName,
    operationName,
    callbackName,
    scopeKey,
  ].join(':');
}

export function getNamedSchemaSourceKey(
  client: Pick<ClientBinding, 'clientSourceKey' | 'bindingId'>
): string {
  return `${client.clientSourceKey}:${client.bindingId}`;
}

export function getSchemaUsageKey(
  sourceKey: string,
  serviceName: string,
  operationName: string,
  scopeKey: string
): string {
  return [sourceKey, serviceName, operationName, scopeKey].join(':');
}

export function getInlineUsageMatchKey(
  usage: Pick<
    InlineImportRequest,
    'createImportPath' | 'serviceName' | 'operationName' | 'callbackName'
  >
): string {
  return [
    usage.createImportPath,
    usage.serviceName,
    usage.operationName,
    usage.callbackName,
  ].join(':');
}

export function getInlineWrapperOperationKey(
  createImportPath: string,
  entrypointKey: string,
  serviceName: string,
  operationName: string
): string {
  return [createImportPath, entrypointKey, serviceName, operationName].join(
    ':'
  );
}

export function getWrapperHelperKey(
  callbacksFunctionName: string,
  clientFunctionName: string
): string {
  return `${callbacksFunctionName}:${clientFunctionName}`;
}

/**
 * Validates the arguments passed to a Qraft client factory call and returns
 * either the extracted runtime argument or a structured diagnostic bailout.
 */
export function validateFactoryCallArguments(
  call: t.CallExpression,
  factoryCallbacks: FactoryCallbacksShape | undefined,
  entrypointKey?: string
): FactoryCallArgumentsValidationResult {
  const args = call.arguments;

  if (args.length === 0) {
    return { ok: true, argKind: 'none' };
  }

  if (args.length === 1) {
    const firstArg = args[0];
    if (factoryCallbacks !== 'partial' && t.isSpreadElement(firstArg)) {
      return {
        ok: false,
        reason: {
          layer: 'usage-collection',
          code: 'unsupported-factory-spread-argument',
          message:
            'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
          entrypointKey,
        },
      };
    }

    if (
      !(factoryCallbacks === 'partial'
        ? isRuntimeArgument(firstArg)
        : isExpression(firstArg)) ||
      !isRuntimeArgument(firstArg)
    ) {
      return {
        ok: false,
        reason: {
          layer: 'usage-collection',
          code: 'unsupported-factory-arity',
          message: 'Unsupported client factory call arguments.',
          entrypointKey,
        },
      };
    }

    return { ok: true, argKind: 'single', expression: firstArg };
  }

  if (args.length === 2 && factoryCallbacks === 'partial') {
    const [firstArg, secondArg] = args;
    if (!isExpression(firstArg) || !isExpression(secondArg)) {
      return {
        ok: false,
        reason: {
          layer: 'usage-collection',
          code: 'unsupported-factory-arity',
          message: 'Unsupported partial client factory call arguments.',
          entrypointKey,
        },
      };
    }

    if (!isPureArgumentExpression(secondArg)) {
      return {
        ok: false,
        reason: {
          layer: 'usage-collection',
          code: 'non-pure-factory-argument',
          message:
            'Cannot drop non-pure second argument passed to partial client factory.',
          entrypointKey,
        },
      };
    }

    return { ok: true, argKind: 'single', expression: firstArg };
  }

  if (
    factoryCallbacks !== 'partial' &&
    args.some((arg) => t.isSpreadElement(arg))
  ) {
    return {
      ok: false,
      reason: {
        layer: 'usage-collection',
        code: 'unsupported-factory-spread-argument',
        message:
          'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
        entrypointKey,
      },
    };
  }

  return {
    ok: false,
    reason: {
      layer: 'usage-collection',
      code: 'unsupported-factory-arity',
      message: 'Unsupported client factory call arguments.',
      entrypointKey,
    },
  };
}

export function matchClientCall(
  callPath: NodePath<t.CallExpression>,
  clients: ClientBinding[]
): MatchedClientCall | null {
  const callee = callPath.node.callee;
  if (!t.isMemberExpression(callee)) {
    return null;
  }

  const path = getStaticMemberPath(callee);
  if (!path) return null;

  const [clientName, serviceName, operationName, callbackName] =
    path.length === 3
      ? [path[0], path[1], path[2], 'operationInvokeFn']
      : path.length === 4
        ? path
        : [];

  if (!clientName || !serviceName || !operationName || !callbackName) {
    return null;
  }
  if (!isSupportedCallbackName(callbackName)) return null;

  const binding = callPath.scope.getBinding(clientName);
  const client = clients.find((item) => {
    if (item.name !== clientName) return false;
    return binding?.identifier === item.bindingNode;
  });
  if (!client) return null;

  return { client, serviceName, operationName, callbackName };
}

export function matchSchemaAccess(
  memberPath: NodePath<t.MemberExpression>,
  createImports: Map<string, CreateImportEntry>,
  clients: ClientBinding[]
): MatchedSchemaAccess | null {
  if (isCallCallee(memberPath) || isMutationTarget(memberPath)) return null;

  const { node } = memberPath;
  const path = getStaticMemberPath(node);
  if (!path) return null;

  if (path.length === 4) {
    const [clientName, serviceName, operationName, propertyName] = path;
    if (propertyName !== 'schema') return null;

    const binding = memberPath.scope.getBinding(clientName);
    const client = clients.find((item) => {
      if (item.name !== clientName) return false;
      return binding?.identifier === item.bindingNode;
    });
    if (!client) return null;

    return {
      kind: 'named',
      sourceKey: getNamedSchemaSourceKey(client),
      client,
      serviceName,
      operationName,
    };
  }

  if (path.length !== 3) return null;
  const [serviceName, operationName, propertyName] = path;
  if (propertyName !== 'schema') return null;

  const root = getStaticMemberRoot(node);
  if (!t.isCallExpression(root)) return null;
  if (!t.isIdentifier(root.callee)) return null;

  const createImport = createImports.get(root.callee.name);
  if (!createImport) return null;
  if (
    memberPath.scope.getBinding(root.callee.name)?.identifier !==
    createImport.bindingNode
  ) {
    return null;
  }

  const validation = validateFactoryCallArguments(
    root,
    createImport.entrypoint.factoryCallbacks,
    createImport.entrypointKey
  );
  if (!validation.ok) return null;
  if (root.arguments.some((arg) => !isPureArgumentExpression(arg))) {
    return null;
  }

  return {
    kind: 'inline',
    sourceKey: createImport.factoryFile,
    createImportPath: createImport.factoryFile,
    createImportLoadId: createImport.factoryLoadId,
    entrypoint: createImport.entrypoint,
    serviceName,
    operationName,
  };
}

export function matchInlineClientCall(
  callPath: NodePath<t.CallExpression>,
  createImports: Map<string, CreateImportEntry>
): MatchedInlineClientCall | null {
  const callee = callPath.node.callee;
  if (!t.isMemberExpression(callee)) {
    return null;
  }

  const path = getStaticMemberPath(callee);
  if (!path) return null;

  const [serviceName, operationName, callbackName] =
    path.length === 2
      ? [path[0], path[1], 'operationInvokeFn']
      : path.length === 3
        ? path
        : [];
  if (!serviceName || !operationName || !callbackName) return null;
  if (!isSupportedCallbackName(callbackName)) return null;

  const root = getStaticMemberRoot(callee);
  if (!t.isCallExpression(root)) return null;
  if (!t.isIdentifier(root.callee)) return null;

  const createImport = createImports.get(root.callee.name);
  if (!createImport) return null;
  if (
    callPath.scope.getBinding(root.callee.name)?.identifier !==
    createImport.bindingNode
  ) {
    return null;
  }

  const validation = validateFactoryCallArguments(
    root,
    createImport.entrypoint.factoryCallbacks,
    createImport.entrypointKey
  );
  if (!validation.ok) return null;

  if (validation.argKind === 'none') {
    if (callbackNeedsOptions(callbackName)) return null;
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: null,
      serviceName,
      operationName,
      callbackName,
    };
  }

  return {
    createImportPath: createImport.factoryFile,
    createImportLoadId: createImport.factoryLoadId,
    entrypoint: createImport.entrypoint,
    optionsExpression: t.cloneNode(validation.expression, true),
    serviceName,
    operationName,
    callbackName,
  };
}
