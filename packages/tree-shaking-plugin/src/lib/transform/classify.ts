import type { NodePath, Scope } from '@babel/traverse';
import type {
  ClientBinding,
  CreateImportEntry,
  DiagnosticReason,
  GeneratedFactoryEntrypoint,
} from './types.js';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import {
  getStaticMemberPath,
  getStaticMemberRoot,
  isCallCallee,
  isMutationTarget,
  isPureArgumentExpression,
  unwrapTransparentExpression,
} from './ast-utils.js';
import {
  callbackNeedsOptions,
  callbackNeedsReactRuntime,
  isSupportedCallbackName,
} from './callbacks.js';
import { validateFactoryCallArguments } from './matchers.js';

const traverse =
  resolveDefaultExport<(typeof import('@babel/traverse'))['default']>(
    traverseModule
  );

export type EntrypointUseSignal = {
  key: string;
  bindingNode: t.Node;
  factoryCallbacks?: GeneratedFactoryEntrypoint['factoryCallbacks'];
  reactContext?: GeneratedFactoryEntrypoint['reactContext'];
};

export function collectExportedClientBindingNodes(
  ast: t.File,
  programScope: Scope
): Set<t.Node> {
  const exportedBindingNodes = new Set<t.Node>();

  for (const node of ast.program.body) {
    if (t.isExportNamedDeclaration(node)) {
      if (t.isVariableDeclaration(node.declaration)) {
        for (const declarator of node.declaration.declarations) {
          if (t.isIdentifier(declarator.id)) {
            exportedBindingNodes.add(declarator.id);
          }
        }
      } else if (!node.source) {
        for (const specifier of node.specifiers) {
          if (
            !t.isExportSpecifier(specifier) ||
            !t.isIdentifier(specifier.local)
          ) {
            continue;
          }
          const binding = programScope.getBinding(specifier.local.name);
          if (binding) {
            exportedBindingNodes.add(binding.identifier);
          }
        }
      }
      continue;
    }

    if (t.isExportDefaultDeclaration(node)) {
      const unwrapped = unwrapTransparentExpression(node.declaration);
      if (t.isIdentifier(unwrapped)) {
        const binding = programScope.getBinding(unwrapped.name);
        if (binding) {
          exportedBindingNodes.add(binding.identifier);
        }
      }
    }
  }

  return exportedBindingNodes;
}

export function collectExportedFactoryCallNodes(ast: t.File): Set<t.Node> {
  const exportedFactoryCallNodes = new Set<t.Node>();

  for (const node of ast.program.body) {
    if (t.isExportDefaultDeclaration(node)) {
      const unwrapped = unwrapTransparentExpression(node.declaration);
      if (
        t.isCallExpression(unwrapped) ||
        t.isOptionalCallExpression(unwrapped)
      ) {
        exportedFactoryCallNodes.add(unwrapped);
      }
    }
  }

  return exportedFactoryCallNodes;
}

export function collectUsedEntrypointKeys(
  ast: t.File,
  factoryImportSignals: Map<string, EntrypointUseSignal>,
  precreatedImportSignals: Map<string, EntrypointUseSignal>,
  exportedClientBindingNodes: Set<t.Node>,
  exportedFactoryCallNodes: Set<t.Node>
): Set<string> {
  const usedEntrypointKeys = new Set<string>();
  const localClientSignals = new Map<t.Identifier, EntrypointUseSignal>();

  traverse(ast, {
    VariableDeclarator(variablePath) {
      if (
        variablePath.parentPath.parentPath?.isExportNamedDeclaration() ||
        variablePath.parentPath.parentPath?.isExportDefaultDeclaration() ||
        (t.isIdentifier(variablePath.node.id) &&
          exportedClientBindingNodes.has(variablePath.node.id))
      ) {
        return;
      }
      if (!t.isIdentifier(variablePath.node.id)) return;
      const clientBinding = variablePath.scope.getBinding(
        variablePath.node.id.name
      );
      if (clientBinding && !clientBinding.constant) return;
      if (!t.isCallExpression(variablePath.node.init)) return;
      if (!t.isIdentifier(variablePath.node.init.callee)) return;

      const factorySignal = factoryImportSignals.get(
        variablePath.node.init.callee.name
      );
      if (
        !factorySignal ||
        !validateFactoryCallArguments(
          variablePath.node.init,
          factorySignal.factoryCallbacks,
          factorySignal.key
        ).ok ||
        !bindingMatches(
          variablePath,
          variablePath.node.init.callee.name,
          factorySignal
        )
      ) {
        return;
      }

      localClientSignals.set(variablePath.node.id, {
        key: factorySignal.key,
        bindingNode: variablePath.node.id,
      });
    },
  });

  traverse(ast, {
    MemberExpression(memberPath) {
      collectMemberEntrypointUse(memberPath);
    },
  });

  return usedEntrypointKeys;

  function collectMemberEntrypointUse(
    memberPath: NodePath<t.MemberExpression>
  ) {
    const path = getStaticMemberPath(memberPath.node);
    if (!path) return;

    const root = getStaticMemberRoot(memberPath.node);
    if (t.isCallExpression(root) && t.isIdentifier(root.callee)) {
      if (exportedFactoryCallNodes.has(root)) return;
      if (!isInlineTransformCandidateMemberUse(memberPath, path)) return;

      const factorySignal = factoryImportSignals.get(root.callee.name);
      if (
        factorySignal &&
        validateFactoryCallArguments(
          root,
          factorySignal.factoryCallbacks,
          factorySignal.key
        ).ok &&
        bindingMatches(memberPath, root.callee.name, factorySignal) &&
        path.length >= 2
      ) {
        usedEntrypointKeys.add(factorySignal.key);
      }
      return;
    }

    const clientName = path[0];
    if (!clientName || path.length < 3) return;
    if (!isNamedTransformCandidateMemberUse(memberPath, path)) return;

    const binding = memberPath.scope.getBinding(clientName);
    const clientBinding = binding?.identifier;
    const clientSignal =
      (clientBinding ? localClientSignals.get(clientBinding) : undefined) ??
      precreatedImportSignals.get(clientName);
    if (
      !clientSignal ||
      exportedClientBindingNodes.has(clientSignal.bindingNode) ||
      (binding && !binding.constant) ||
      !bindingMatches(memberPath, clientName, clientSignal)
    ) {
      return;
    }

    usedEntrypointKeys.add(clientSignal.key);
  }
}

export function walkClientMemberChain(startPath: NodePath) {
  let current: NodePath = startPath;
  const segments: string[] = [];
  let hasOptional = false;
  let hasComputed = false;
  let schemaPath: NodePath<t.MemberExpression> | null = null;

  while (
    current.parentPath &&
    (current.parentPath.isMemberExpression() ||
      current.parentPath.isOptionalMemberExpression()) &&
    current.parentPath.node.object === current.node
  ) {
    current = current.parentPath;
    if (current.isOptionalMemberExpression()) {
      hasOptional = true;
    }
    const memberNode = current.node as
      | t.MemberExpression
      | t.OptionalMemberExpression;
    if (memberNode.computed || !t.isIdentifier(memberNode.property)) {
      hasComputed = true;
    } else if (!hasOptional && !hasComputed) {
      segments.push(memberNode.property.name);
      if (segments.length === 3 && segments[2] === 'schema') {
        schemaPath = current as NodePath<t.MemberExpression>;
        break;
      }
    }
  }

  const isOptionalCall = Boolean(
    current.parentPath?.isOptionalCallExpression() &&
    current.parentPath.node.callee === current.node
  );
  const isCall = Boolean(
    current.parentPath?.isCallExpression() &&
    current.parentPath.node.callee === current.node
  );

  return {
    current,
    segments,
    hasOptional,
    hasComputed,
    schemaPath,
    isOptionalCall,
    isCall,
  };
}

export function classifyClientReferencesAndInlineCalls({
  ast,
  clients,
  createImports,
  factoryImportSignals,
  exportedFactoryCallNodes,
  validNamedCallNodes,
  validNamedSchemaNodes,
  validInlineCallNodes,
  validInlineSchemaNodes,
  clientsWithUntransformedRefs,
  usageBailoutReasons,
}: {
  ast: t.File;
  clients: ClientBinding[];
  createImports: Map<string, CreateImportEntry>;
  factoryImportSignals: Map<string, EntrypointUseSignal>;
  exportedFactoryCallNodes: Set<t.Node>;
  validNamedCallNodes: Set<t.CallExpression>;
  validNamedSchemaNodes: Set<t.MemberExpression>;
  validInlineCallNodes: Set<t.CallExpression>;
  validInlineSchemaNodes: Set<t.MemberExpression>;
  clientsWithUntransformedRefs: Set<ClientBinding>;
  usageBailoutReasons: DiagnosticReason[];
}): void {
  const clientByBindingNode = new Map(
    clients.map((client) => [client.bindingNode, client])
  );

  function classifyMemberChainOutcome(
    startPath: NodePath,
    {
      onBailout,
      onValidSchema,
      onValidCall,
    }: {
      onBailout: (code: string, message: string) => void;
      onValidSchema: (schemaPath: NodePath<t.MemberExpression>) => void;
      onValidCall: (callNode: t.CallExpression, callbackName: string) => void;
    }
  ) {
    const {
      current,
      segments,
      hasOptional,
      hasComputed,
      schemaPath,
      isOptionalCall,
      isCall,
    } = walkClientMemberChain(startPath);

    if (hasOptional || isOptionalCall) {
      onBailout(
        'unsupported-optional-chaining',
        'Optional chaining on Qraft client expressions is not supported for tree-shaking.'
      );
      return;
    }

    if (hasComputed) {
      onBailout(
        'unsupported-computed-access',
        'Computed member access on Qraft client expressions is not supported for tree-shaking.'
      );
      return;
    }

    if (schemaPath !== null) {
      if (isCall) {
        onBailout(
          'unsupported-callback',
          'Calling `.schema` on a Qraft operation is not supported.'
        );
        return;
      }
      if (isMutationTarget(schemaPath)) {
        onBailout(
          'unsupported-schema-mutation',
          'Mutating `.schema` on a Qraft operation is not supported for tree-shaking.'
        );
        return;
      }
      onValidSchema(schemaPath);
      return;
    }

    if (isCall) {
      const callbackName =
        segments.length === 2
          ? 'operationInvokeFn'
          : segments.length === 3
            ? segments[2]
            : null;
      if (!callbackName || !isSupportedCallbackName(callbackName)) {
        onBailout(
          'unsupported-callback',
          callbackName
            ? `Unsupported Qraft callback "${callbackName}".`
            : 'Unsupported Qraft client call depth.'
        );
        return;
      }

      onValidCall(
        (current.parentPath as NodePath<t.CallExpression>).node,
        callbackName
      );
      return;
    }

    if (
      current.parentPath?.isVariableDeclarator() &&
      current.parentPath.node.init === current.node &&
      !t.isIdentifier(current.parentPath.node.id)
    ) {
      onBailout(
        'unsupported-destructured-client',
        'Destructuring a Qraft client or service is not supported for tree-shaking.'
      );
      return;
    }

    onBailout(
      'unsupported-client-reference',
      'Direct or aliased Qraft client references cannot be tree-shaken safely.'
    );
  }

  function classifyInlineFactoryCall(
    callPath: NodePath<t.CallExpression | t.OptionalCallExpression>
  ) {
    if (!t.isIdentifier(callPath.node.callee)) return;
    const createImport = createImports.get(callPath.node.callee.name);
    const factorySignal = factoryImportSignals.get(callPath.node.callee.name);
    const factoryBindingNode =
      createImport?.bindingNode ?? factorySignal?.bindingNode;
    if (!factoryBindingNode) return;
    if (
      callPath.scope.getBinding(callPath.node.callee.name)?.identifier !==
      factoryBindingNode
    ) {
      return;
    }

    if (
      callPath.parentPath.isVariableDeclarator() &&
      callPath.parentPath.node.init === callPath.node
    ) {
      return;
    }
    if (exportedFactoryCallNodes.has(callPath.node)) {
      return;
    }

    const entrypointKey = createImport?.entrypointKey ?? factorySignal?.key;
    const factoryCallbacks =
      createImport?.entrypoint.factoryCallbacks ??
      factorySignal?.factoryCallbacks;
    const reactContext =
      createImport?.entrypoint.reactContext ?? factorySignal?.reactContext;

    if (
      callPath.isOptionalCallExpression() ||
      !t.isCallExpression(callPath.node)
    ) {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-optional-chaining',
        message:
          'Optional chaining on Qraft client factory call is not supported for tree-shaking.',
        entrypointKey,
      });
      return;
    }

    const validation = validateFactoryCallArguments(
      callPath.node,
      factoryCallbacks,
      entrypointKey
    );
    if (!validation.ok) {
      usageBailoutReasons.push(validation.reason);
      return;
    }

    const args = callPath.node.arguments;
    const pushInlineBailout = (code: string, message: string) => {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code,
        message,
        entrypointKey,
      });
    };

    classifyMemberChainOutcome(callPath, {
      onBailout: pushInlineBailout,
      onValidSchema(schemaPath) {
        if (args.some((arg) => !isPureArgumentExpression(arg))) {
          pushInlineBailout(
            'non-pure-factory-argument',
            'Cannot drop non-pure argument passed to inline client factory `.schema` access.'
          );
          return;
        }
        validInlineSchemaNodes.add(schemaPath.node);
      },
      onValidCall(callNode, callbackName) {
        if (args.length === 0 && callbackNeedsOptions(callbackName)) {
          if (
            reactContext !== null &&
            !callbackNeedsReactRuntime(callbackName)
          ) {
            pushInlineBailout(
              'context-client-unsupported-callback',
              `Callback "${callbackName}" requires runtime options and cannot be used on a React context client.`
            );
            return;
          }
          pushInlineBailout(
            'unsupported-inline-factory-call',
            `Callback "${callbackName}" cannot be called on a zero-argument inline client factory call.`
          );
          return;
        }

        validInlineCallNodes.add(callNode);
      },
    });
  }

  traverse(ast, {
    Identifier(idPath) {
      const binding = idPath.scope.getBinding(idPath.node.name);
      const client = binding
        ? clientByBindingNode.get(binding.identifier)
        : undefined;
      if (!client) return;
      if (idPath.node === client.bindingNode) return;
      if (!idPath.isReferencedIdentifier()) return;

      const pushNamedBailout = (code: string, message: string) => {
        clientsWithUntransformedRefs.add(client);
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code,
          message,
          entrypointKey: client.entrypointKey,
        });
      };

      classifyMemberChainOutcome(idPath, {
        onBailout: pushNamedBailout,
        onValidSchema(schemaPath) {
          validNamedSchemaNodes.add(schemaPath.node);
        },
        onValidCall(callNode, callbackName) {
          if (
            client.mode.type === 'context' &&
            callbackNeedsOptions(callbackName) &&
            !callbackNeedsReactRuntime(callbackName)
          ) {
            pushNamedBailout(
              'context-client-unsupported-callback',
              `Callback "${callbackName}" requires runtime options and cannot be used on a React context client.`
            );
            return;
          }

          validNamedCallNodes.add(callNode);
        },
      });
    },
    CallExpression(callPath) {
      classifyInlineFactoryCall(callPath);
    },
    OptionalCallExpression(callPath) {
      classifyInlineFactoryCall(callPath);
    },
  });
}

function bindingMatches(
  path: NodePath,
  name: string,
  signal: EntrypointUseSignal
) {
  return path.scope.getBinding(name)?.identifier === signal.bindingNode;
}

function isInlineTransformCandidateMemberUse(
  memberPath: NodePath<t.MemberExpression>,
  path: string[]
) {
  if (path.length === 3 && path[2] === 'schema') {
    return !isCallCallee(memberPath) && !isMutationTarget(memberPath);
  }

  if (!isRegularCallCallee(memberPath)) return false;
  const callbackName =
    path.length === 2
      ? 'operationInvokeFn'
      : path.length === 3
        ? path[2]
        : null;

  return Boolean(callbackName && isSupportedCallbackName(callbackName));
}

function isNamedTransformCandidateMemberUse(
  memberPath: NodePath<t.MemberExpression>,
  path: string[]
) {
  if (path.length === 4 && path[3] === 'schema') {
    return !isCallCallee(memberPath) && !isMutationTarget(memberPath);
  }

  if (!isRegularCallCallee(memberPath)) return false;
  const callbackName =
    path.length === 3
      ? 'operationInvokeFn'
      : path.length === 4
        ? path[3]
        : null;

  return Boolean(callbackName && isSupportedCallbackName(callbackName));
}

function isRegularCallCallee(memberPath: NodePath<t.MemberExpression>) {
  return (
    memberPath.parentPath.isCallExpression() &&
    memberPath.parentPath.node.callee === memberPath.node
  );
}
