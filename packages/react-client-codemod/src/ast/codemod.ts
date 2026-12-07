/*!
 * AST manipulation utilities for jscodeshift codemods.
 *
 * Adapted from `@trpc/upgrade` (`packages/upgrade/src/lib/ast/codemod.ts`).
 * Copyright (c) 2023 Alex Johansson (tRPC)
 * @license MIT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import type {
  ArrowFunctionExpression,
  ASTNode,
  ASTPath,
  CallExpression,
  ClassMethod,
  ClassPrivateMethod,
  Collection,
  FunctionDeclaration,
  FunctionExpression,
  ImportDeclaration,
  JSCodeshift,
  ObjectMethod,
  Statement,
} from 'jscodeshift';

/** Expression AST node accepted by jscodeshift statement/expression builders. */
export type ExpressionKind = NonNullable<
  Parameters<JSCodeshift['returnStatement']>[0]
>;

/** Pair of a jscodeshift instance and a parsed file collection. */
export interface Codemod {
  readonly j: JSCodeshift;
  readonly root: Collection;
}

/** Function-like AST node whose body can hold React hooks or statements. */
export type FunctionNode =
  | FunctionDeclaration
  | FunctionExpression
  | ArrowFunctionExpression;

type FunctionLikeNode =
  | FunctionNode
  | ClassMethod
  | ClassPrivateMethod
  | ObjectMethod;

interface AstComment {
  readonly value: string;
  readonly trailing?: boolean;
}

interface CommentableNode {
  comments?: AstComment[];
}

/** Options for {@link ensureNamedImport}. */
export interface EnsureNamedImportOptions {
  readonly source: string;
  readonly name: string;
  readonly typeOnly?: boolean;
  /** Call/usage path used to verify the local binding is not shadowed there. */
  readonly at?: ASTPath | null;
}

/** Options for {@link ensureDefaultImport}. */
export interface EnsureDefaultImportOptions {
  readonly source: string;
  readonly preferredName: string;
  readonly typeOnly?: boolean;
  /** Call/usage path used to verify the local binding is not shadowed there. */
  readonly at?: ASTPath | null;
}

interface UnwrapExpressionOptions {
  /** Unwrap TypeScript type assertions (`as` and `satisfies`). Defaults to `false`. */
  readonly typeAssertions?: boolean;
  /** Unwrap TypeScript non-null assertions (`!`). Defaults to `true`. */
  readonly nonNull?: boolean;
}

const addedImports = new WeakMap<Collection, ImportDeclaration[]>();

/**
 * Infers the quote style used by existing imports in `source`.
 *
 * @returns `'double'` if the first import uses double quotes, otherwise `'single'`.
 */
export function quoteOf(source: string): 'single' | 'double' {
  const fromMatch = /\bfrom\s+(['"])/.exec(source);
  if (fromMatch) {
    return fromMatch[1] === '"' ? 'double' : 'single';
  }
  const sideEffectMatch = /^\s*import\s+(['"])/.exec(source);
  return sideEffectMatch?.[1] === '"' ? 'double' : 'single';
}

/**
 * Ensures `name` from `source` is imported and visible at `options.at`.
 *
 * Reuses an existing compatible named import (avoiding `import type` for value
 * imports and checking shadowing), appends to an existing import declaration from
 * `source` when valid, or inserts a new import declaration after the last import.
 *
 * @returns The local identifier name bound to the imported symbol.
 */
export function ensureNamedImport(
  { j, root }: Codemod,
  options: EnsureNamedImportOptions
): string {
  const { source, name, typeOnly = false, at = null } = options;
  const visibleAt = createVisibilityChecker(j, root, at);
  const declarations = root.find(j.ImportDeclaration, {
    source: { value: source },
  });

  for (const path of declarations.paths()) {
    for (const specifier of path.node.specifiers ?? []) {
      if (!j.ImportSpecifier.check(specifier)) continue;
      const importedName = getImportedName(j, specifier);
      if (importedName !== name) continue;
      if (!typeOnly && isTypeImport(path.node, specifier)) continue;

      const local = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : name;
      if (visibleAt(local)) {
        return local;
      }
    }
  }

  const reusableDeclarations = declarations.filter((path) => {
    const specifiers = path.node.specifiers ?? [];
    if (specifiers.length === 0) return false;
    if (specifiers.some((s) => j.ImportNamespaceSpecifier.check(s))) {
      return false;
    }
    return typeOnly || (path.node.importKind ?? 'value') === 'value';
  });

  const local = pickFreeLocalName(j, root, name, visibleAt);
  const specifier =
    local === name
      ? j.importSpecifier(j.identifier(name))
      : j.importSpecifier(j.identifier(name), j.identifier(local));

  if (reusableDeclarations.size() > 0) {
    const target =
      (typeOnly
        ? reusableDeclarations
            .paths()
            .find((path) => path.node.importKind === 'type')
        : undefined) ?? reusableDeclarations.get();

    if (typeOnly && target.node.importKind !== 'type') {
      (specifier as { importKind?: string }).importKind = 'type';
    }
    target.node.specifiers = [...(target.node.specifiers ?? []), specifier];
    return local;
  }

  const declaration = j.importDeclaration([specifier], j.stringLiteral(source));
  if (typeOnly) {
    declaration.importKind = 'type';
  }
  insertImportDeclaration(j, root, declaration);
  return local;
}

/**
 * Ensures a default import from `source` is imported and visible at `options.at`.
 *
 * Reuses an existing `ImportDefaultSpecifier` or `{ default as x }` import when
 * compatible and unshadowed, or inserts a new default import declaration.
 *
 * @returns The local identifier name bound to the default export.
 */
export function ensureDefaultImport(
  { j, root }: Codemod,
  options: EnsureDefaultImportOptions
): string {
  const { source, preferredName, typeOnly = false, at = null } = options;
  const visibleAt = createVisibilityChecker(j, root, at);
  const declarations = root.find(j.ImportDeclaration, {
    source: { value: source },
  });

  for (const path of declarations.paths()) {
    for (const specifier of path.node.specifiers ?? []) {
      if (j.ImportDefaultSpecifier.check(specifier)) {
        if (!typeOnly && path.node.importKind === 'type') continue;
        if (
          j.Identifier.check(specifier.local) &&
          visibleAt(specifier.local.name)
        ) {
          return specifier.local.name;
        }
      } else if (
        j.ImportSpecifier.check(specifier) &&
        getImportedName(j, specifier) === 'default'
      ) {
        if (!typeOnly && isTypeImport(path.node, specifier)) continue;
        const local = j.Identifier.check(specifier.local)
          ? specifier.local.name
          : preferredName;
        if (visibleAt(local)) {
          return local;
        }
      }
    }
  }

  const local = pickFreeLocalName(j, root, preferredName, visibleAt);
  const defaultSpecifier = j.importDefaultSpecifier(j.identifier(local));

  if (!typeOnly) {
    const mergeTarget = declarations
      .filter((path) => {
        const specifiers = path.node.specifiers ?? [];
        if (specifiers.length === 0) return false;
        if ((path.node.importKind ?? 'value') !== 'value') return false;
        return !specifiers.some(
          (s) =>
            j.ImportDefaultSpecifier.check(s) ||
            j.ImportNamespaceSpecifier.check(s)
        );
      })
      .paths()[0];

    if (mergeTarget) {
      mergeTarget.node.specifiers = [
        defaultSpecifier,
        ...(mergeTarget.node.specifiers ?? []),
      ];
      return local;
    }
  }

  const declaration = j.importDeclaration(
    [defaultSpecifier],
    j.stringLiteral(source)
  );
  if (typeOnly) {
    declaration.importKind = 'type';
  }
  insertImportDeclaration(j, root, declaration);
  return local;
}

/**
 * Serializes the transformed AST back to source text while preserving quote
 * style and fixing recast directive and import spacing artifacts.
 *
 * @returns The printed source code string.
 */
export function printSource({ j, root }: Codemod, source: string): string {
  const quote = quoteOf(source);
  let output = root.toSource({ quote });

  const directive = /^(\s*(['"])use [\w ]+\2);?([ \t]*(?:\r?\n\s*)?)/.exec(
    source
  );
  if (directive) {
    const [, text, , space] = directive;
    const doubled = `${text?.trimStart()};;`;
    if (output.startsWith(doubled)) {
      output = `${text?.trimStart()};${space}${output
        .slice(doubled.length)
        .trimStart()}`;
    }
  }

  for (const declaration of addedImports.get(root) ?? []) {
    const text = j(declaration).toSource({ quote });
    for (const eol of ['\r\n', '\n']) {
      const marker = `${eol}${eol}${text}`;
      let searchFrom = 0;
      while (true) {
        const at = output.indexOf(marker, searchFrom);
        if (at === -1) break;

        const after = at + marker.length;
        if (after < output.length && !output.startsWith(eol, after)) {
          searchFrom = after;
          continue;
        }

        const lineStart = output.lastIndexOf(eol, at - 1);
        const previousLine = output.slice(
          lineStart === -1 ? 0 : lineStart + eol.length,
          at
        );
        if (/^import\s|\bfrom\s*['"][^'"]+['"];?$/.test(previousLine)) {
          output = `${output.slice(0, at)}${output.slice(at + eol.length)}`;
          break;
        }
        searchFrom = after;
      }
    }
  }

  return output;
}

/**
 * Finds the nearest enclosing non-async React component or custom hook scope
 * suitable for top-level hook declarations (`useQueryClient`, `useContext`).
 *
 * @returns The enclosing hook/component function path, or `null`.
 */
export function findHookScope(
  j: JSCodeshift,
  path: ASTPath
): ASTPath<FunctionNode> | null {
  for (let current = path.parent; current; current = current.parent) {
    if (!isHookFunctionPath(j, current)) continue;
    const fn = current as ASTPath<FunctionNode>;
    if (fn.node.async) continue;

    const name = nameOfFunction(fn);
    if (
      (name && (isHookName(name) || isComponentName(name))) ||
      isWrappedComponent(fn)
    ) {
      return fn;
    }
  }
  return null;
}

/**
 * Returns the statement array of `fn`'s body, converting a concise arrow
 * expression `() => expr` into `() => { return expr; }` when necessary.
 *
 * @returns The mutable `Statement[]` array of the function body.
 */
export function bodyStatements(
  j: JSCodeshift,
  fn: ASTPath<FunctionNode>
): Statement[] {
  const node = fn.node;
  if (!j.BlockStatement.check(node.body)) {
    node.body = j.blockStatement([j.returnStatement(node.body)]);
  }
  return (node.body as { body: Statement[] }).body;
}

/**
 * Checks whether `fn`'s own top-level body (not nested blocks or inner functions)
 * already declares `name`.
 *
 * @returns `true` if `name` is declared directly in `fn`'s body.
 */
export function declaresAtTop(
  j: JSCodeshift,
  fn: ASTPath<FunctionLikeNode>,
  name: string
): boolean {
  if (!j.BlockStatement.check(fn.node.body)) {
    return false;
  }
  return fn.node.body.body.some((statement) =>
    statementDeclaresName(j, statement, name)
  );
}

/**
 * Inserts `const <name> = <init>` at the top of `fn`'s body unless `fn` already
 * declares `<name>` at its top level.
 *
 * @returns `true` if a declaration was inserted, `false` if already present.
 */
export function ensureDeclaredAtTop(
  j: JSCodeshift,
  fn: ASTPath<FunctionNode>,
  declaration: {
    readonly name: string;
    readonly init: string | ExpressionKind;
  }
): boolean {
  const { name, init } = declaration;
  const body = bodyStatements(j, fn);
  if (declaresAtTop(j, fn, name)) {
    return false;
  }

  const initExpression =
    typeof init === 'string' ? j.callExpression(j.identifier(init), []) : init;

  body.unshift(
    j.variableDeclaration('const', [
      j.variableDeclarator(j.identifier(name), initExpression),
    ])
  );
  return true;
}

/**
 * Returns `base`, or `base2`, `base3`, ... if `base` already appears as an
 * identifier or JSX identifier inside `fn`.
 *
 * @returns A collision-free identifier name within `fn`.
 */
export function uniqueName(
  j: JSCodeshift,
  fn: ASTPath<FunctionNode>,
  base: string
): string {
  const fnCollection = j(fn);
  const used = new Set<string>([
    ...fnCollection
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
    ...fnCollection
      .find(j.JSXIdentifier)
      .nodes()
      .map((node) => node.name),
  ]);
  let name = base;
  for (let i = 2; used.has(name); i++) {
    name = `${base}${i}`;
  }
  return name;
}

/**
 * Determines whether `opts.name` at `path` is shadowed by a closer binding
 * between `path` and `opts.scope` (e.g. a nested block, parameter, or `catch`).
 *
 * @returns `true` if an intermediate scope rebinds `opts.name`.
 */
export function isShadowed(
  j: JSCodeshift,
  path: ASTPath,
  opts: {
    readonly scope: ASTPath;
    readonly name: string;
    readonly declarator?: unknown;
  }
): boolean {
  const scopeBody = (opts.scope.node as { body?: unknown }).body;
  const declaresName = (statement: unknown) =>
    statementDeclaresName(j, statement, opts.name, opts.declarator);

  for (
    let prev: ASTPath = path, current: ASTPath | null = path.parent;
    current && current.node !== opts.scope.node;
    prev = current, current = current.parent
  ) {
    const node = current.node;
    if (
      j.BlockStatement.check(node) &&
      node !== scopeBody &&
      node.body.some(declaresName)
    ) {
      return true;
    }
    if (
      j.SwitchCase.check(node) &&
      node.consequent.some((statement) => declaresName(statement))
    ) {
      return true;
    }
    if (
      j.SwitchStatement.check(node) &&
      prev.node !== node.discriminant &&
      node.cases.some((switchCase) =>
        switchCase.consequent.some((statement) => declaresName(statement))
      )
    ) {
      return true;
    }
    if (
      j.CatchClause.check(node) &&
      node.param &&
      paramBindings(j, [node.param]).has(opts.name)
    ) {
      return true;
    }
    if (
      (j.ForStatement.check(node) && declaresName(node.init)) ||
      ((j.ForInStatement.check(node) || j.ForOfStatement.check(node)) &&
        declaresName(node.left))
    ) {
      return true;
    }
    if (
      j.Program.check(node) &&
      containsHoistedVar(j, node, opts.name, opts.declarator)
    ) {
      return true;
    }
    if (!isFunctionPath(j, current)) continue;

    const fnNode = node as FunctionLikeNode;
    if (paramBindings(j, fnNode.params).has(opts.name)) {
      return true;
    }
    if (
      j.FunctionExpression.check(fnNode) &&
      j.Identifier.check(fnNode.id) &&
      fnNode.id.name === opts.name
    ) {
      return true;
    }
    if (
      declaresAtTop(j, current as ASTPath<FunctionLikeNode>, opts.name) ||
      containsHoistedVar(j, fnNode.body, opts.name, opts.declarator)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Extracts all runtime identifier names bound by parameter or destructuring
 * pattern nodes, ignoring property keys and TypeScript type annotations.
 *
 * @returns A set of bound identifier names.
 */
export function paramBindings(
  j: JSCodeshift,
  params: readonly unknown[]
): Set<string> {
  const names = new Set<string>();
  const visit = (node: unknown) => {
    if (j.Identifier.check(node)) {
      names.add(node.name);
    } else if (j.ObjectPattern.check(node)) {
      for (const property of node.properties) {
        if (j.RestElement.check(property)) {
          visit((property as { argument: unknown }).argument);
        } else if (
          j.ObjectProperty.check(property) ||
          j.Property.check(property)
        ) {
          visit(property.value);
        }
      }
    } else if (j.ArrayPattern.check(node)) {
      for (const element of node.elements) {
        if (element !== null) visit(element);
      }
    } else if (j.RestElement.check(node)) {
      visit(node.argument);
    } else if (j.AssignmentPattern.check(node)) {
      visit(node.left);
    } else if (j.TSParameterProperty.check(node)) {
      visit(node.parameter);
    }
  };
  params.forEach(visit);
  return names;
}

/**
 * Checks whether an identifier path is evaluated as a runtime value reference
 * rather than a declaration binding, property key, import/export name, or type.
 *
 * @returns `true` when `path` refers to a runtime value.
 */
export function isValueReference(j: JSCodeshift, path: ASTPath): boolean {
  const parent = path.parent?.node;
  if (!parent) return true;

  if (
    (j.MemberExpression.check(parent) ||
      j.OptionalMemberExpression.check(parent)) &&
    parent.property === path.node &&
    !parent.computed
  ) {
    return false;
  }

  if (
    (j.ObjectProperty.check(parent) || j.Property.check(parent)) &&
    parent.key === path.node &&
    !parent.computed &&
    parent.value !== path.node
  ) {
    return false;
  }

  if (isBindingIdentifier(j, path)) {
    return false;
  }

  if (
    j.ImportSpecifier.check(parent) ||
    j.ImportDefaultSpecifier.check(parent) ||
    j.ImportNamespaceSpecifier.check(parent)
  ) {
    return false;
  }

  if (j.ExportSpecifier.check(parent)) {
    if (parent.local !== path.node) {
      return false;
    }
    if ((parent as { exportKind?: string | null }).exportKind === 'type') {
      return false;
    }
    const exportDecl = path.parent?.parent?.node;
    if (
      j.ExportNamedDeclaration.check(exportDecl) &&
      ((exportDecl as { exportKind?: string | null }).exportKind === 'type' ||
        exportDecl.source != null)
    ) {
      return false;
    }
    return true;
  }

  if (
    (j.VariableDeclarator.check(parent) ||
      j.FunctionDeclaration.check(parent) ||
      j.FunctionExpression.check(parent) ||
      j.ClassDeclaration.check(parent) ||
      j.ClassExpression.check(parent) ||
      j.TSEnumMember.check(parent)) &&
    parent.id === path.node
  ) {
    return false;
  }

  if (
    (j.LabeledStatement.check(parent) ||
      j.BreakStatement.check(parent) ||
      j.ContinueStatement.check(parent)) &&
    parent.label === path.node
  ) {
    return false;
  }

  if (j.PrivateName.check(parent)) {
    return false;
  }

  if (
    (j.TSPropertySignature.check(parent) ||
      j.TSMethodSignature.check(parent) ||
      j.ClassProperty.check(parent) ||
      j.ClassMethod.check(parent) ||
      j.ClassPrivateMethod.check(parent) ||
      j.ObjectMethod.check(parent)) &&
    parent.key === path.node &&
    !parent.computed
  ) {
    return false;
  }

  if (j.TSTypeReference.check(parent)) {
    return false;
  }

  if (j.TSQualifiedName.check(parent)) {
    let top: ASTPath = path.parent;
    while (j.TSQualifiedName.check(top.parent?.node)) {
      top = top.parent;
    }
    return parent.left === path.node && j.TSTypeQuery.check(top.parent?.node);
  }

  return true;
}

/**
 * Extracts a static property key name from an object property or pattern entry.
 *
 * @returns The static key string, or `null` for dynamic/computed keys.
 */
export function staticKeyName(
  j: JSCodeshift,
  property: { readonly key: unknown; readonly computed?: boolean | undefined }
): string | null {
  const { key } = property;
  if (j.Identifier.check(key)) return property.computed ? null : key.name;
  if (j.StringLiteral.check(key)) return key.value;
  if (j.Literal.check(key) && typeof key.value === 'string') return key.value;
  return null;
}

/**
 * Attaches a deduplicated leading line comment (`// <text>`) to `target` or its
 * enclosing statement (climbing above `export` declarations when present).
 *
 * @returns `true` if a new comment was added, `false` if an identical comment already existed.
 */
export function addLeadingComment(
  j: JSCodeshift,
  target: ASTPath | ASTNode,
  text: string
): boolean {
  const normalized = normalizeCommentText(text);
  const targetPath = isASTPath(target)
    ? resolveCommentTargetPath(j, target)
    : null;
  const node = (targetPath ? targetPath.node : target) as CommentableNode;

  const normalizedTrimmed = normalized.trim();
  if (node.comments?.some((c) => c.value.trim() === normalizedTrimmed)) {
    return false;
  }

  if (
    targetPath &&
    hasPrecedingTrailingComment(j, targetPath, node, normalizedTrimmed)
  ) {
    return false;
  }

  const comment = j.commentLine(normalized, true, false);
  node.comments = [...(node.comments ?? []), comment];
  return true;
}

/**
 * Inserts a deduplicated `// TODO(@openapi-qraft/codemod): <message>` comment
 * above the statement containing `path`.
 *
 * @returns `true` if the TODO comment was added, `false` if already present.
 */
export function addTodo(
  j: JSCodeshift,
  path: ASTPath,
  message: string
): boolean {
  return addLeadingComment(j, path, `TODO(@openapi-qraft/codemod): ${message}`);
}

/**
 * Inserts `statement` immediately after `declarator`'s variable declaration,
 * splitting multi-declarator statements (`const a = f(), b = a`) so execution
 * order is preserved.
 */
export function insertAfterDeclarator(
  j: JSCodeshift,
  declarator: ASTPath,
  statement: Statement
): void {
  const declaration = declarator.parent;
  const node = declaration.node as {
    kind: 'const' | 'let' | 'var';
    declarations: unknown[];
  };
  const container = declaration.parent?.node as { body?: unknown } | undefined;
  const body = Array.isArray(container?.body)
    ? (container.body as unknown[])
    : null;

  if (!body) {
    j(declaration).insertAfter(statement);
    return;
  }

  const at = body.indexOf(node);
  const index = node.declarations.indexOf(declarator.node);
  const before = node.declarations.slice(0, index + 1);
  const after = node.declarations.slice(index + 1);
  const replacement: unknown[] = [
    j.variableDeclaration(node.kind, before as never),
    statement,
  ];
  if (after.length > 0) {
    replacement.push(j.variableDeclaration(node.kind, after as never));
  }
  body.splice(at, 1, ...replacement);
}

/**
 * Checks whether `path` is `ancestor` or a descendant of `ancestor`.
 *
 * @returns `true` if `path` is nested inside (or equal to) `ancestor`.
 */
export function isInside(path: ASTPath, ancestor: ASTPath): boolean {
  for (let current: ASTPath | null = path; current; current = current.parent) {
    if (current.node === ancestor.node) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts the root identifier name of a member chain (including optional chains,
 * non-null assertions `!`, and parentheses).
 *
 * @returns The root identifier name, or `null` if the root is not an identifier.
 */
export function rootIdentifierName(
  j: JSCodeshift,
  node: ASTNode
): string | null {
  let current = unwrapExpression(j, node);
  while (
    j.MemberExpression.check(current) ||
    j.OptionalMemberExpression.check(current)
  ) {
    current = unwrapExpression(j, current.object as ASTNode);
  }
  return j.Identifier.check(current) ? current.name : null;
}

/**
 * Unwraps transparent expression wrappers (`(...)`, `!`, and optionally `as`/`satisfies`)
 * around an expression AST node.
 *
 * @returns The underlying unwrapped expression node.
 */
export function unwrapExpression(
  j: JSCodeshift,
  node: ExpressionKind,
  options?: UnwrapExpressionOptions
): ExpressionKind;
/**
 * Unwraps transparent expression wrappers (`(...)`, `!`, and optionally `as`/`satisfies`)
 * around an unknown AST value.
 *
 * @returns The underlying unwrapped AST node.
 */
export function unwrapExpression(
  j: JSCodeshift,
  node: unknown,
  options?: UnwrapExpressionOptions
): ASTNode;
export function unwrapExpression(
  j: JSCodeshift,
  node: unknown,
  options?: UnwrapExpressionOptions
): ASTNode {
  const unwrapNonNull = options?.nonNull ?? true;
  const unwrapTypeAssertions = options?.typeAssertions ?? false;
  let current: unknown = node;

  while (
    j.ParenthesizedExpression.check(current) ||
    (unwrapNonNull && j.TSNonNullExpression.check(current)) ||
    (unwrapTypeAssertions &&
      (j.TSAsExpression.check(current) ||
        j.TSSatisfiesExpression.check(current)))
  ) {
    current = (current as { readonly expression: unknown }).expression;
  }

  return current as ASTNode;
}

/**
 * Extracts the exported identifier or string-literal name from an import specifier.
 *
 * @returns The imported symbol name, or `null` if unavailable.
 */
export function getImportedName(
  j: JSCodeshift,
  specifier: { readonly imported: ASTNode }
): string | null {
  if (j.Identifier.check(specifier.imported)) {
    return specifier.imported.name;
  }
  if (j.StringLiteral.check(specifier.imported)) {
    return specifier.imported.value;
  }
  return null;
}

function createVisibilityChecker(
  j: JSCodeshift,
  root: Collection,
  at: ASTPath | null
): (local: string) => boolean {
  const fileScope = root.paths()[0] as ASTPath | undefined;
  return (local) =>
    at === null ||
    fileScope === undefined ||
    !isShadowed(j, at, {
      scope: fileScope,
      name: local,
      declarator: null,
    });
}

function isTypeImport(declaration: unknown, specifier: unknown): boolean {
  return (
    (declaration as { importKind?: string | null }).importKind === 'type' ||
    (specifier as { importKind?: string | null }).importKind === 'type'
  );
}

function pickFreeLocalName(
  j: JSCodeshift,
  root: Collection,
  baseName: string,
  visibleAt: (local: string) => boolean
): string {
  const taken = topLevelBindings(j, root);
  if (!taken.has(baseName) && visibleAt(baseName)) {
    return baseName;
  }
  const used = new Set<string>([
    ...taken,
    ...root
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
    ...root
      .find(j.JSXIdentifier)
      .nodes()
      .map((node) => node.name),
  ]);
  let index = 2;
  while (used.has(`${baseName}${index}`)) {
    index++;
  }
  return `${baseName}${index}`;
}

function insertImportDeclaration(
  j: JSCodeshift,
  root: Collection,
  declaration: ImportDeclaration
): void {
  const imports = root.find(j.ImportDeclaration);
  if (imports.size() > 0) {
    imports.at(-1).insertAfter(declaration);
    const added = addedImports.get(root) ?? [];
    added.push(declaration);
    addedImports.set(root, added);
  } else {
    root.get().node.program.body.unshift(declaration);
  }
}

function topLevelBindings(j: JSCodeshift, root: Collection): Set<string> {
  const names = new Set<string>();
  for (const statement of root.get().node.program.body as unknown[]) {
    const node =
      (j.ExportNamedDeclaration.check(statement) ||
        j.ExportDefaultDeclaration.check(statement)) &&
      statement.declaration
        ? statement.declaration
        : statement;

    if (j.ImportDeclaration.check(node)) {
      for (const specifier of node.specifiers ?? []) {
        if (j.Identifier.check(specifier.local)) {
          names.add(specifier.local.name);
        }
      }
    } else if (j.VariableDeclaration.check(node)) {
      for (const declarator of node.declarations) {
        if (j.VariableDeclarator.check(declarator)) {
          paramBindings(j, [declarator.id]).forEach((name) => names.add(name));
        }
      }
    } else if (
      (j.FunctionDeclaration.check(node) ||
        j.ClassDeclaration.check(node) ||
        j.TSTypeAliasDeclaration.check(node) ||
        j.TSInterfaceDeclaration.check(node) ||
        j.TSEnumDeclaration.check(node) ||
        j.TSModuleDeclaration.check(node)) &&
      j.Identifier.check(node.id)
    ) {
      names.add(node.id.name);
    }
  }
  return names;
}

function isHookName(name: string): boolean {
  return /^use[A-Z0-9]/.test(name);
}

function isComponentName(name: string): boolean {
  return /^[A-Z]/.test(name);
}

function nameOfFunction(path: ASTPath<FunctionNode>): string | null {
  const node = path.node;
  if ('id' in node && node.id?.type === 'Identifier') {
    return node.id.name;
  }

  let child = path.node as unknown;
  let current: ASTPath | null = path.parent;
  while (current) {
    const parentNode = current.node as { type?: string };
    if (isWrapperPassthroughNode(parentNode)) {
      child = parentNode;
      current = current.parent;
      continue;
    }
    if (
      parentNode.type === 'VariableDeclarator' &&
      (
        current.node as {
          id?: { type?: string; name?: string };
          init?: unknown;
        }
      ).init === child
    ) {
      const id = (current.node as { id?: { type?: string; name?: string } }).id;
      return id?.type === 'Identifier' ? (id.name ?? null) : null;
    }
    return null;
  }
  return null;
}

function isWrappedComponent(path: ASTPath<FunctionNode>): boolean {
  let child: unknown = path.node;
  let current: ASTPath | null = path.parent;
  while (current && isWrapperPassthroughNode(current.node)) {
    child = current.node;
    current = current.parent;
  }

  const parent = current?.node;
  if (!parent || parent.type !== 'CallExpression') {
    return false;
  }

  const callNode = parent as CallExpression;
  if (callNode.arguments[0] !== child) {
    return false;
  }

  const callee = callNode.callee;
  const name =
    callee.type === 'Identifier'
      ? callee.name
      : callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.property.type === 'Identifier'
        ? callee.property.name
        : null;
  return name === 'memo' || name === 'forwardRef' || name === 'observer';
}

function isWrapperPassthroughNode(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const type = (node as { type?: string }).type;
  return (
    type === 'TSAsExpression' ||
    type === 'TSNonNullExpression' ||
    type === 'ParenthesizedExpression' ||
    type === 'TSSatisfiesExpression'
  );
}

function isHookFunctionPath(j: JSCodeshift, path: ASTPath): boolean {
  return (
    j.FunctionDeclaration.check(path.node) ||
    j.FunctionExpression.check(path.node) ||
    j.ArrowFunctionExpression.check(path.node)
  );
}

function isFunctionPath(j: JSCodeshift, path: ASTPath): boolean {
  return (
    isHookFunctionPath(j, path) ||
    j.ClassMethod.check(path.node) ||
    j.ClassPrivateMethod.check(path.node) ||
    j.ObjectMethod.check(path.node)
  );
}

function statementDeclaresName(
  j: JSCodeshift,
  statement: unknown,
  name: string,
  excludedDeclarator?: unknown
): boolean {
  if (
    (j.FunctionDeclaration.check(statement) ||
      j.ClassDeclaration.check(statement)) &&
    j.Identifier.check(statement.id) &&
    statement.id.name === name
  ) {
    return true;
  }
  if (j.VariableDeclaration.check(statement)) {
    return statement.declarations.some(
      (declarator) =>
        declarator !== excludedDeclarator &&
        j.VariableDeclarator.check(declarator) &&
        paramBindings(j, [declarator.id]).has(name)
    );
  }
  return false;
}

function containsHoistedVar(
  j: JSCodeshift,
  node: unknown,
  name: string,
  excludedDeclarator?: unknown
): boolean {
  if (!node || typeof node !== 'object') {
    return false;
  }

  if (j.VariableDeclaration.check(node)) {
    return (
      node.kind === 'var' &&
      node.declarations.some(
        (declarator) =>
          declarator !== excludedDeclarator &&
          j.VariableDeclarator.check(declarator) &&
          paramBindings(j, [declarator.id]).has(name)
      )
    );
  }

  if (j.BlockStatement.check(node) || j.Program.check(node)) {
    return node.body.some((statement) =>
      containsHoistedVar(j, statement, name, excludedDeclarator)
    );
  }

  if (j.IfStatement.check(node)) {
    return (
      containsHoistedVar(j, node.consequent, name, excludedDeclarator) ||
      (node.alternate != null &&
        containsHoistedVar(j, node.alternate, name, excludedDeclarator))
    );
  }

  if (j.SwitchStatement.check(node)) {
    return node.cases.some((switchCase) =>
      switchCase.consequent.some((statement) =>
        containsHoistedVar(j, statement, name, excludedDeclarator)
      )
    );
  }

  if (j.TryStatement.check(node)) {
    return (
      containsHoistedVar(j, node.block, name, excludedDeclarator) ||
      (node.handler != null &&
        containsHoistedVar(j, node.handler.body, name, excludedDeclarator)) ||
      (node.finalizer != null &&
        containsHoistedVar(j, node.finalizer, name, excludedDeclarator))
    );
  }

  if (j.ForStatement.check(node)) {
    return (
      containsHoistedVar(j, node.init, name, excludedDeclarator) ||
      containsHoistedVar(j, node.body, name, excludedDeclarator)
    );
  }

  if (j.ForInStatement.check(node) || j.ForOfStatement.check(node)) {
    return (
      containsHoistedVar(j, node.left, name, excludedDeclarator) ||
      containsHoistedVar(j, node.body, name, excludedDeclarator)
    );
  }

  if (
    j.WhileStatement.check(node) ||
    j.DoWhileStatement.check(node) ||
    j.WithStatement.check(node) ||
    j.LabeledStatement.check(node)
  ) {
    return containsHoistedVar(j, node.body, name, excludedDeclarator);
  }

  if (j.ExportNamedDeclaration.check(node) && node.declaration) {
    return containsHoistedVar(j, node.declaration, name, excludedDeclarator);
  }

  return false;
}

function isBindingIdentifier(j: JSCodeshift, path: ASTPath): boolean {
  let current: ASTPath = path;
  while (current.parent) {
    const parentNode = current.parent.node;
    if (
      (j.ObjectProperty.check(parentNode) || j.Property.check(parentNode)) &&
      (parentNode.value === current.node ||
        (parentNode.shorthand && parentNode.key === current.node))
    ) {
      current = current.parent;
      continue;
    }
    if (
      j.ObjectPattern.check(parentNode) ||
      j.ArrayPattern.check(parentNode) ||
      j.TSParameterProperty.check(parentNode)
    ) {
      current = current.parent;
      continue;
    }
    if (
      j.RestElement.check(parentNode) &&
      parentNode.argument === current.node
    ) {
      current = current.parent;
      continue;
    }
    if (
      j.AssignmentPattern.check(parentNode) &&
      parentNode.left === current.node
    ) {
      current = current.parent;
      continue;
    }
    if (
      j.VariableDeclarator.check(parentNode) &&
      parentNode.id === current.node
    ) {
      return true;
    }
    if (j.CatchClause.check(parentNode) && parentNode.param === current.node) {
      return true;
    }
    if (
      (j.ForInStatement.check(parentNode) ||
        j.ForOfStatement.check(parentNode)) &&
      parentNode.left === current.node
    ) {
      return true;
    }
    if (
      isFunctionPath(j, current.parent) &&
      Array.isArray((parentNode as { params?: unknown[] }).params) &&
      (parentNode as { params: unknown[] }).params.includes(current.node)
    ) {
      return true;
    }
    return false;
  }
  return false;
}

function normalizeCommentText(text: string): string {
  const stripped = text
    .trim()
    .replace(/^\/\/\s?/, '')
    .trim();
  return ` ${stripped}`;
}

function isASTPath(target: ASTPath | ASTNode): target is ASTPath {
  return (
    typeof target === 'object' &&
    target !== null &&
    'node' in target &&
    'parent' in target
  );
}

function resolveCommentTargetPath(j: JSCodeshift, path: ASTPath): ASTPath {
  let statement: ASTPath | null = path;
  while (
    statement &&
    !j.Statement.check(statement.node) &&
    !j.ExportNamedDeclaration.check(statement.node) &&
    !j.ExportDefaultDeclaration.check(statement.node)
  ) {
    statement = statement.parent;
  }
  if (
    statement?.parent &&
    (j.ExportNamedDeclaration.check(statement.parent.node) ||
      j.ExportDefaultDeclaration.check(statement.parent.node))
  ) {
    statement = statement.parent;
  }
  return statement ?? path;
}

function hasPrecedingTrailingComment(
  j: JSCodeshift,
  targetPath: ASTPath,
  targetNode: CommentableNode,
  normalizedTrimmed: string
): boolean {
  const parentNode = targetPath.parent?.node;
  if (!parentNode) {
    return false;
  }

  let statements: readonly unknown[] | null = null;
  if (j.SwitchCase.check(parentNode)) {
    statements = parentNode.consequent;
  } else if (
    'body' in parentNode &&
    Array.isArray((parentNode as { readonly body?: unknown }).body)
  ) {
    statements = (parentNode as { readonly body: readonly unknown[] }).body;
  }

  if (!statements) {
    return false;
  }

  const index = statements.indexOf(targetNode);
  if (index <= 0) {
    return false;
  }

  const prevNode = statements[index - 1] as CommentableNode | undefined;
  return Boolean(
    prevNode?.comments?.some(
      (c) => c.trailing === true && c.value.trim() === normalizedTrimmed
    )
  );
}
