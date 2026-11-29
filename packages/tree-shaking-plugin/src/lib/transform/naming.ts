import type { Scope } from '@babel/traverse';
import type { OperationGroupRecord, OperationUsage } from './types.js';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import { getImportKindForSpecifier } from './ast-utils.js';
import { getOperationGroupKey, getOperationIdentityKey } from './matchers.js';

const traverse =
  resolveDefaultExport<(typeof import('@babel/traverse'))['default']>(
    traverseModule
  );

export function getProgramScope(ast: t.File): Scope | null {
  let programScope: Scope | null = null;

  traverse(ast, {
    Program(path) {
      programScope = path.scope;
      path.stop();
    },
  });

  return programScope;
}

export function getAllBindingNames(ast: t.File): Set<string> {
  const names = new Set<string>();

  traverse(ast, {
    Scopable(path) {
      for (const name of Object.keys(path.scope.bindings)) {
        names.add(name);
      }
    },
  });

  return names;
}

export function createProgramUniqueName(
  programScope: Scope,
  baseName: string,
  fileBindingNames: Set<string>,
  reservedImportLocalNames: Set<string>
): string {
  if (
    !fileBindingNames.has(baseName) &&
    !reservedImportLocalNames.has(baseName) &&
    !programScope.hasBinding(baseName) &&
    !programScope.hasGlobal(baseName)
  ) {
    return baseName;
  }

  if (
    (fileBindingNames.has(baseName) ||
      reservedImportLocalNames.has(baseName)) &&
    !programScope.hasBinding(baseName) &&
    !programScope.hasGlobal(baseName)
  ) {
    programScope.addGlobal(t.identifier(baseName));
  }

  let candidate = programScope.generateUidIdentifier(baseName).name;
  while (reservedImportLocalNames.has(candidate)) {
    candidate = programScope.generateUidIdentifier(baseName).name;
  }

  return candidate;
}

export function createProgramUniqueSuffixName(
  programScope: Scope,
  baseName: string,
  fileBindingNames: Set<string>,
  reservedNames: Set<string>
): string {
  const isReserved = (name: string) =>
    fileBindingNames.has(name) ||
    reservedNames.has(name) ||
    programScope.hasBinding(name) ||
    programScope.hasGlobal(name);

  if (!isReserved(baseName)) {
    return baseName;
  }

  let suffix = 2;
  let candidate = `${baseName}${suffix}`;
  while (isReserved(candidate)) {
    suffix += 1;
    candidate = `${baseName}${suffix}`;
  }

  return candidate;
}

export function createScopedUniqueName(
  scope: Scope,
  baseName: string,
  reservedNames?: Set<string>
): string {
  const isOccupied = (name: string) =>
    Boolean(scope.getBinding(name)) ||
    scope.hasGlobal(name) ||
    Boolean(reservedNames?.has(name));

  if (!isOccupied(baseName)) {
    return baseName;
  }

  let candidate = scope.generateUidIdentifier(baseName).name;
  while (isOccupied(candidate)) {
    candidate = scope.generateUidIdentifier(baseName).name;
  }
  return candidate;
}

export function createAccessibleScopedUniqueName(
  declarationScope: Scope,
  usageScopes: Scope[],
  baseName: string,
  reservedNames?: Set<string>
): string {
  const isOccupied = (name: string) =>
    Boolean(declarationScope.getBinding(name)) ||
    declarationScope.hasGlobal(name) ||
    usageScopes.some((scope) => Boolean(scope.getBinding(name))) ||
    Boolean(reservedNames?.has(name));

  if (!isOccupied(baseName)) {
    return baseName;
  }

  let candidate = declarationScope.generateUidIdentifier(baseName).name;
  while (isOccupied(candidate)) {
    candidate = declarationScope.generateUidIdentifier(baseName).name;
  }
  return candidate;
}

export function toPascalCase(value: string): string {
  return value
    .split(/[_\W]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function composeLocalClientName(
  clientName: string,
  serviceName: string,
  operationName: string
): string {
  return `${clientName}_${serviceName}_${operationName}`;
}

export function getOrCreateProgramImportLocalName(
  programScope: Scope,
  importLocalNames: Map<string, string>,
  reservedImportLocalNames: Set<string>,
  key: string,
  preferredLocalName: string,
  fileBindingNames: Set<string>
): string {
  const existing = importLocalNames.get(key);
  if (existing) return existing;

  const localName = createProgramUniqueName(
    programScope,
    preferredLocalName,
    fileBindingNames,
    reservedImportLocalNames
  );

  importLocalNames.set(key, localName);
  reservedImportLocalNames.add(localName);
  return localName;
}

export function getAllImportLocalNames(ast: t.File): Set<string> {
  const names = new Set<string>();

  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node)) continue;
    for (const specifier of node.specifiers) {
      names.add(specifier.local.name);
    }
  }

  return names;
}

function findExistingImportLocalName(
  ast: t.File,
  source: string,
  importedName: string,
  importKind: 'value' | 'type'
) {
  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node) || node.source.value !== source) continue;
    for (const specifier of node.specifiers) {
      if (
        t.isImportSpecifier(specifier) &&
        t.isIdentifier(specifier.imported) &&
        t.isIdentifier(specifier.local) &&
        specifier.imported.name === importedName &&
        getImportKindForSpecifier(node, specifier) === importKind
      ) {
        return specifier.local.name;
      }
    }
  }

  return null;
}

export function getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source,
  importedName,
  preferredLocalName,
  importKind,
}: {
  ast: t.File;
  importLocalNames: Map<string, string>;
  reservedImportLocalNames: Set<string>;
  fileBindingNames: Set<string>;
  programScope: Scope;
  source: string;
  importedName: string;
  preferredLocalName: string;
  importKind: 'value' | 'type';
}): string {
  const key = `${importKind}:${source}:${importedName}`;
  const existing = importLocalNames.get(key);
  if (existing) return existing;

  const existingImportLocalName = findExistingImportLocalName(
    ast,
    source,
    importedName,
    importKind
  );
  if (existingImportLocalName) {
    importLocalNames.set(key, existingImportLocalName);
    reservedImportLocalNames.add(existingImportLocalName);
    return existingImportLocalName;
  }

  const localName = createProgramUniqueName(
    programScope,
    preferredLocalName,
    fileBindingNames,
    reservedImportLocalNames
  );
  importLocalNames.set(key, localName);
  reservedImportLocalNames.add(localName);
  return localName;
}

export function assignScopeLocalClientNames(
  usages: OperationUsage[],
  programScope: Scope,
  fileBindingNames: Set<string>,
  reservedImportLocalNames: Set<string>,
  operationGroups: Map<string, OperationGroupRecord>
): void {
  const contextUsages = usages.filter(
    (usage) => usage.client.mode.type === 'context'
  );
  const usagesByOperation = new Map<string, Map<string, OperationUsage[]>>();

  for (const usage of contextUsages) {
    const operationKey = getOperationIdentityKey(
      usage.client,
      usage.serviceName,
      usage.operationName
    );
    const scopeUsagesByOperation =
      usagesByOperation.get(operationKey) ?? new Map();
    const scopeUsages = scopeUsagesByOperation.get(usage.scopeKey) ?? [];
    scopeUsages.push(usage);
    scopeUsagesByOperation.set(usage.scopeKey, scopeUsages);
    usagesByOperation.set(operationKey, scopeUsagesByOperation);
  }

  for (const scopeUsagesByOperation of usagesByOperation.values()) {
    if (scopeUsagesByOperation.size <= 1) continue;

    const scopeEntries = [...scopeUsagesByOperation.entries()].map(
      ([scopeKey, scopeUsages]) => ({
        scopeKey,
        scopeUsages,
        scopeRange: parseScopeKey(scopeKey),
      })
    );

    const rootEntries = scopeEntries.filter(
      (entry) =>
        !scopeEntries.some(
          (candidate) =>
            candidate.scopeKey !== entry.scopeKey &&
            scopeContains(candidate.scopeRange, entry.scopeRange)
        )
    );

    if (rootEntries.length <= 1) continue;

    for (const entry of scopeEntries) {
      if (rootEntries.includes(entry)) continue;
      const rootParent = rootEntries.find((root) =>
        scopeContains(root.scopeRange, entry.scopeRange)
      );
      if (rootParent) {
        rootParent.scopeUsages.push(...entry.scopeUsages);
      }
    }

    for (const scopeEntry of rootEntries) {
      const usage = scopeEntry.scopeUsages[0];
      if (!usage) continue;

      const localClientName = createProgramUniqueName(
        programScope,
        composeLocalClientName(
          usage.client.name,
          usage.serviceName,
          usage.operationName
        ),
        fileBindingNames,
        reservedImportLocalNames
      );
      reservedImportLocalNames.add(localClientName);

      for (const scopeUsage of scopeEntry.scopeUsages) {
        scopeUsage.localClientName = localClientName;
        const operationGroupKey = getOperationGroupKey(
          scopeUsage.client,
          scopeUsage.serviceName,
          scopeUsage.operationName,
          scopeUsage.scopeKey
        );
        const group = operationGroups.get(operationGroupKey);
        if (group) {
          group.localClientName = localClientName;
        }
      }
    }
  }
}

function parseScopeKey(scopeKey: string) {
  const [, startText = '-1', endText = '-1'] = scopeKey.split(':', 3);
  return {
    start: Number(startText),
    end: Number(endText),
  };
}

function scopeContains(
  outer: { start: number; end: number },
  inner: { start: number; end: number }
) {
  return outer.start < inner.start && outer.end > inner.end;
}
