import type { ASTPath } from 'jscodeshift';
import type {
  EnsureDefaultImportOptions,
  EnsureNamedImportOptions,
  FunctionNode,
} from '../ast/codemod.js';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import {
  addLeadingComment,
  addTodo,
  bodyStatements,
  declaresAtTop,
  ensureDeclaredAtTop,
  ensureDefaultImport,
  ensureNamedImport,
  findHookScope,
  insertAfterDeclarator,
  isInside,
  isShadowed,
  isValueReference,
  paramBindings,
  printSource,
  quoteOf,
  rootIdentifierName,
  staticKeyName,
  uniqueName,
  unwrapExpression,
} from '../ast/codemod.js';

const j = jscodeshiftModule.withParser('tsx');

describe('ast/codemod', () => {
  describe('quoteOf', () => {
    it('detects single, double, side-effect, and fallback quotes', () => {
      expect(quoteOf("import { a } from 'pkg';")).toBe('single');
      expect(quoteOf('import { a } from "pkg";')).toBe('double');
      expect(quoteOf('import "pkg/polyfill";')).toBe('double');
      expect(quoteOf('const x = 1;')).toBe('single');
    });
  });

  describe('ensureNamedImport', () => {
    it('adds, reuses, appends, and avoids type-only/namespace/bare imports', () => {
      const source = [
        "import 'side-effect';",
        "import * as RQAll from '@tanstack/react-query';",
        "import type { QueryClient } from '@tanstack/react-query';",
        "import { useMutation as useRQMutation } from '@tanstack/react-query';",
        '',
        'export function Pet() {',
        '  return null;',
        '}',
      ].join('\n');

      const root = j(source);
      const codemod = { j, root };

      // Reuses existing aliased value import
      const namedImportOptions: EnsureNamedImportOptions = {
        source: '@tanstack/react-query',
        name: 'useMutation',
        at: null,
      };
      expect(ensureNamedImport(codemod, namedImportOptions)).toBe(
        'useRQMutation'
      );

      // Appends new value import to existing value declaration (not type-only, namespace, or bare)
      expect(
        ensureNamedImport(codemod, {
          source: '@tanstack/react-query',
          name: 'useQuery',
          at: null,
        })
      ).toBe('useQuery');

      // Does not reuse `import type { QueryClient }` for a runtime value import
      expect(
        ensureNamedImport(codemod, {
          source: '@tanstack/react-query',
          name: 'QueryClient',
          typeOnly: false,
          at: null,
        })
      ).toBe('QueryClient2');

      // Reuses `import type { QueryClient }` when `typeOnly: true`
      expect(
        ensureNamedImport(codemod, {
          source: '@tanstack/react-query',
          name: 'QueryClient',
          typeOnly: true,
          at: null,
        })
      ).toBe('QueryClient');

      // Prefers adding type-only import to existing `import type` declaration
      expect(
        ensureNamedImport(codemod, {
          source: '@tanstack/react-query',
          name: 'QueryKey',
          typeOnly: true,
          at: null,
        })
      ).toBe('QueryKey');

      // Adds inline `type` specifier onto value declaration when no `import type` exists
      expect(
        ensureNamedImport(codemod, {
          source: 'react',
          name: 'useContext',
          at: null,
        })
      ).toBe('useContext');
      expect(
        ensureNamedImport(codemod, {
          source: 'react',
          name: 'ReactNode',
          typeOnly: true,
          at: null,
        })
      ).toBe('ReactNode');

      const output = printSource(codemod, source);
      expect(output).toContain(
        "import type { QueryClient, QueryKey } from '@tanstack/react-query';"
      );
      expect(output).toContain(
        "import { useMutation as useRQMutation, useQuery, QueryClient as QueryClient2 } from '@tanstack/react-query';"
      );
      expect(output).toContain(
        "import { useContext, type ReactNode } from 'react';"
      );
      // Side-effect import and namespace import stay untouched
      expect(output).toContain("import 'side-effect';");
      expect(output).toContain(
        "import * as RQAll from '@tanstack/react-query';"
      );
      // No blank line between existing and added import declarations
      expect(output).not.toContain("@tanstack/react-query';\n\nimport");
    });

    it('aliases import when local binding shadows the name at usage site', () => {
      const source = [
        "import { other } from 'other';",
        'function Comp(useQuery: unknown) {',
        '  return useQuery;',
        '}',
      ].join('\n');
      const root = j(source);
      const returnPath = root.find(j.ReturnStatement).paths()[0];

      const local = ensureNamedImport(
        { j, root },
        {
          source: '@tanstack/react-query',
          name: 'useQuery',
          at: returnPath,
        }
      );

      expect(local).toBe('useQuery2');
      const output = printSource({ j, root }, source);
      expect(output).toContain(
        "import { useQuery as useQuery2 } from '@tanstack/react-query';"
      );
    });

    it('unshifts import declaration when file has no imports', () => {
      const source = 'const x = 1;';
      const root = j(source);
      const local = ensureNamedImport(
        { j, root },
        {
          source: 'react',
          name: 'useContext',
        }
      );
      expect(local).toBe('useContext');
      expect(printSource({ j, root }, source)).toBe(
        "import { useContext } from 'react';\nconst x = 1;"
      );
    });
  });

  describe('ensureDefaultImport', () => {
    it('reuses existing default or `{ default as x }` imports and handles type-only safely', () => {
      const source = [
        'import myClient from "./client";',
        'import { default as altClient } from "./alt";',
        'import type { SomeType } from "./typed";',
        'import { helper } from "./shared";',
        '',
        'export const x = 1;',
      ].join('\n');
      const root = j(source);
      const codemod = { j, root };

      const defaultImportOptions: EnsureDefaultImportOptions = {
        source: './client',
        preferredName: 'api',
      };
      expect(ensureDefaultImport(codemod, defaultImportOptions)).toBe(
        'myClient'
      );

      expect(
        ensureDefaultImport(codemod, {
          source: './alt',
          preferredName: 'api',
        })
      ).toBe('altClient');

      // Merges into existing value named import
      expect(
        ensureDefaultImport(codemod, {
          source: './shared',
          preferredName: 'sharedClient',
        })
      ).toBe('sharedClient');

      // Does NOT emit invalid `import type Def, { SomeType }` (TS1363)
      expect(
        ensureDefaultImport(codemod, {
          source: './typed',
          preferredName: 'TypedClient',
          typeOnly: true,
        })
      ).toBe('TypedClient');

      // Creates new import when missing, avoiding collision with top-level `x`
      expect(
        ensureDefaultImport(codemod, {
          source: './new-client',
          preferredName: 'x',
        })
      ).toBe('x2');

      const output = printSource(codemod, source);
      expect(output).toContain(
        'import sharedClient, { helper } from "./shared";'
      );
      expect(output).toContain('import type TypedClient from "./typed";');
      expect(output).toContain('import x2 from "./new-client";');
      expect(output).not.toContain('import type TypedClient,');
    });
  });

  describe('printSource', () => {
    it('fixes doubled semicolon on directives and removes blank line before added imports', () => {
      const source = [
        "'use client';",
        '',
        "import { createAPIClient } from './api';",
        '',
        'export function App() {',
        '  return createAPIClient();',
        '}',
      ].join('\n');
      const root = j(source);
      ensureNamedImport(
        { j, root },
        { source: '@tanstack/react-query', name: 'useQuery' }
      );
      root
        .find(j.ReturnStatement)
        .replaceWith(() => j.returnStatement(j.nullLiteral()));

      const output = printSource({ j, root }, source);
      expect(output.startsWith("'use client';\n\nimport")).toBe(true);
      expect(output).not.toContain(';;');
      expect(output).toContain(
        "import { createAPIClient } from './api';\nimport { useQuery } from '@tanstack/react-query';"
      );
    });
  });

  describe('findHookScope, bodyStatements, declaresAtTop, ensureDeclaredAtTop', () => {
    it('identifies components, custom hooks, wrapped components, and excludes async/comparator functions', () => {
      const source = [
        'export function PetCard() {',
        '  const onClick = () => {',
        '    callA();',
        '  };',
        '  return <button onClick={onClick} />;',
        '}',
        'export const usePet = () => {',
        '  callB();',
        '};',
        'export const MemoPet = React.memo((props) => {',
        '  callC();',
        '  return null;',
        '}, (prev, next) => {',
        '  callComparator();',
        '  return prev === next;',
        '});',
        'export const FwdPet = forwardRef(function Inner(props, ref) {',
        '  callD();',
        '  return null;',
        '}) satisfies unknown;',
        'export const ObsPet = observer(() => <div data-test={callE()} />);',
        'export async function loadPet() {',
        '  callAsync();',
        '}',
        'export function refreshPet() {',
        '  callPlain();',
        '}',
      ].join('\n');
      const root = j(source);

      const findCallScope = (
        calleeName: string
      ): ASTPath<FunctionNode> | null => {
        const call = root
          .find(j.CallExpression, { callee: { name: calleeName } })
          .paths()[0];
        return findHookScope(j, call);
      };

      expect(findCallScope('callA')?.node.type).toBe('FunctionDeclaration');
      expect(
        (findCallScope('callA')?.node as { id?: { name: string } }).id?.name
      ).toBe('PetCard');

      expect(findCallScope('callB')?.node.type).toBe('ArrowFunctionExpression');
      expect(findCallScope('callC')?.node.type).toBe('ArrowFunctionExpression');
      // 2nd arg comparator to React.memo must NOT be treated as a component
      expect(findCallScope('callComparator')).toBeNull();
      expect(findCallScope('callD')?.node.type).toBe('FunctionExpression');

      // Concise arrow wrapped by `observer(...)`
      const obsScope = findCallScope('callE');
      expect(obsScope).not.toBeNull();
      expect(j.BlockStatement.check(obsScope!.node.body)).toBe(false);
      ensureDeclaredAtTop(j, obsScope!, {
        name: 'queryClient',
        init: 'useQueryClient',
      });
      expect(j.BlockStatement.check(obsScope!.node.body)).toBe(true);
      expect(declaresAtTop(j, obsScope!, 'queryClient')).toBe(true);
      // Second call is idempotent
      expect(
        ensureDeclaredAtTop(j, obsScope!, {
          name: 'queryClient',
          init: 'useQueryClient',
        })
      ).toBe(false);

      expect(findCallScope('callAsync')).toBeNull();
      expect(findCallScope('callPlain')).toBeNull();

      expect(printSource({ j, root }, source)).toContain(
        'const queryClient = useQueryClient();'
      );
    });

    it('detects destructured, function, and class top declarations and supports ExpressionKind init', () => {
      const source = [
        'function Comp(ctx: { queryClient: unknown }) {',
        '  const { queryClient } = ctx;',
        '  if (true) {',
        '    const innerOnly = 1;',
        '  }',
        '  return innerOnly;',
        '}',
      ].join('\n');
      const root = j(source);
      const fnPath = root.find(j.FunctionDeclaration).paths()[0];

      expect(declaresAtTop(j, fnPath, 'queryClient')).toBe(true);
      expect(declaresAtTop(j, fnPath, 'innerOnly')).toBe(false);

      const inserted = ensureDeclaredAtTop(j, fnPath, {
        name: 'apiOptions',
        init: j.callExpression(j.identifier('useContext'), [
          j.identifier('APIClientContext'),
        ]),
      });
      expect(inserted).toBe(true);
      expect(bodyStatements(j, fnPath).length).toBe(4);
      expect(printSource({ j, root }, source)).toContain(
        'const apiOptions = useContext(APIClientContext);'
      );
    });
  });

  describe('isShadowed & paramBindings', () => {
    it('detects shadowing across parameters, blocks, switches, catches, loops, and named function expressions', () => {
      const source = [
        'function Outer(a: any, { b: aliasB }: any, [c]: any, ...rest: any[]) {',
        '  const direct = api;',
        '  { const api = 1; const inBlock = api; }',
        '  switch (a) { case 1: { const x = 1; } const api = 2; const inSwitch = api; }',
        '  try {} catch (api) { const inCatch = api; }',
        '  for (let api = 0; api < 1; api++) { const inFor = api; }',
        '  for (const api of [1]) { const inForOf = api; }',
        '  const fn = function api() { return api; };',
        '  return direct;',
        '}',
      ].join('\n');
      const root = j(source);
      const program = root.find(j.Program).paths()[0];
      const outerFn = root.find(j.FunctionDeclaration).paths()[0];

      expect(paramBindings(j, outerFn.node.params)).toEqual(
        new Set(['a', 'aliasB', 'c', 'rest'])
      );

      const checkRef = (varName: string) => {
        const declarator = root
          .find(j.VariableDeclarator, { id: { name: varName } })
          .paths()[0];
        const initIdent = declarator.get('init');
        return isShadowed(j, initIdent, {
          scope: program,
          name: 'api',
          declarator: null,
        });
      };

      expect(checkRef('direct')).toBe(false);
      expect(checkRef('inBlock')).toBe(true);
      expect(checkRef('inSwitch')).toBe(true);
      expect(checkRef('inCatch')).toBe(true);
      expect(checkRef('inFor')).toBe(true);
      expect(checkRef('inForOf')).toBe(true);

      const fnReturnIdent = root
        .find(j.FunctionExpression)
        .find(j.Identifier, { name: 'api' })
        .filter((p) => p.parent?.node.type === 'ReturnStatement')
        .paths()[0];
      expect(
        isShadowed(j, fnReturnIdent, {
          scope: program,
          name: 'api',
          declarator: null,
        })
      ).toBe(true);
    });

    it('detects sibling SwitchCase and nested-block hoisted var shadowing without crossing into nested functions', () => {
      const source = [
        'function SwitchHost(x: number) {',
        '  switch (api) {',
        '    case 1:',
        '      const inSiblingCase = api;',
        '      break;',
        '    case 2:',
        '      const api = 2;',
        '      break;',
        '  }',
        '}',
        'function HoistedVarHost(cond: boolean) {',
        '  const beforeIf = api;',
        '  if (cond) {',
        '    var api = 1;',
        '  }',
        '  return beforeIf;',
        '}',
        'function NestedFnVarHost(cond: boolean) {',
        '  const inOuter = api;',
        '  function Inner() {',
        '    if (cond) {',
        '      var api = 1;',
        '    }',
        '  }',
        '  return [inOuter, Inner];',
        '}',
      ].join('\n');
      const root = j(source);
      const program = root.find(j.Program).paths()[0];

      const checkVarInit = (varName: string) => {
        const declarator = root
          .find(j.VariableDeclarator, { id: { name: varName } })
          .paths()[0];
        return isShadowed(j, declarator.get('init'), {
          scope: program,
          name: 'api',
          declarator: null,
        });
      };

      // Switch discriminant is evaluated outside the switch lexical block
      const discriminant = root
        .find(j.SwitchStatement)
        .paths()[0]
        .get('discriminant');
      expect(
        isShadowed(j, discriminant, {
          scope: program,
          name: 'api',
          declarator: null,
        })
      ).toBe(false);

      // Sibling case shares the same lexical block scope
      expect(checkVarInit('inSiblingCase')).toBe(true);
      // Hoisted var inside nested block shadows enclosing function scope
      expect(checkVarInit('beforeIf')).toBe(true);
      // Nested function's hoisted var does NOT shadow outer function scope
      expect(checkVarInit('inOuter')).toBe(false);
    });
  });

  describe('isValueReference', () => {
    it('distinguishes runtime value references from keys, bindings, and types', () => {
      const source = [
        "import { api as importedApi } from './api';",
        'type T1 = api.pet.Type;',
        'type T2 = typeof api.pet;',
        'interface I { api: string }',
        'function test({ api: renamed, x = api }: { api: any; x?: any }) {',
        '  const { api } = obj;',
        '  const literal = { api, nonShorthand: 1, [api]: 2 };',
        '  return obj.api + importedApi;',
        '}',
      ].join('\n');
      const root = j(source);

      const refs = root
        .find(j.Identifier, { name: 'api' })
        .paths()
        .map((p) => ({
          parentType: p.parent?.node.type,
          isValue: isValueReference(j, p),
        }));

      expect(refs).toEqual([
        { parentType: 'ImportSpecifier', isValue: false },
        { parentType: 'TSQualifiedName', isValue: false },
        { parentType: 'TSQualifiedName', isValue: true },
        { parentType: 'TSPropertySignature', isValue: false },
        { parentType: 'ObjectProperty', isValue: false },
        { parentType: 'AssignmentPattern', isValue: true },
        { parentType: 'TSPropertySignature', isValue: false },
        // Shorthand binding `const { api } = obj` emits both key & value Identifiers; neither is a value ref
        { parentType: 'ObjectProperty', isValue: false },
        { parentType: 'ObjectProperty', isValue: false },
        // Shorthand in object literal `{ api }`: key is false, value is true (exactly 1 value ref)
        { parentType: 'ObjectProperty', isValue: false },
        { parentType: 'ObjectProperty', isValue: true },
        // Computed key `{ [api]: 2 }` IS a value ref
        { parentType: 'ObjectProperty', isValue: true },
        { parentType: 'MemberExpression', isValue: false },
      ]);
    });
  });

  describe('comments, splitting declarators, chain helpers', () => {
    it('adds deduplicated TODO comments above exports and splits multi-declarators', () => {
      const source = [
        'const a = make(), b = a;',
        'export const c = api!.pet?.getPetById.getQueriesData();',
        'const d = { foo: 1, "bar-baz": 2, [dyn]: 3 };',
      ].join('\n');
      const root = j(source);
      const fnScope = root.find(j.Program).paths()[0];

      const callPath = root.find(j.CallExpression).filter((p) => {
        const callee = p.node.callee;
        return (
          (callee.type === 'MemberExpression' ||
            callee.type === 'OptionalMemberExpression') &&
          callee.property.type === 'Identifier' &&
          callee.property.name === 'getQueriesData'
        );
      });

      expect(addTodo(j, callPath.paths()[0], 'keep getQueriesData')).toBe(true);
      expect(addTodo(j, callPath.paths()[0], 'keep getQueriesData')).toBe(
        false
      );
      expect(
        addLeadingComment(j, callPath.paths()[0], '// custom marker')
      ).toBe(true);
      expect(addLeadingComment(j, callPath.paths()[0], 'custom marker')).toBe(
        false
      );

      const declA = root
        .find(j.VariableDeclarator, { id: { name: 'a' } })
        .paths()[0];
      insertAfterDeclarator(
        j,
        declA,
        j.expressionStatement(
          j.callExpression(j.identifier('useSideEffect'), [])
        )
      );

      const objectProps = root.find(j.ObjectProperty).nodes();
      expect(objectProps.map((prop) => staticKeyName(j, prop))).toEqual([
        'foo',
        'bar-baz',
        null,
      ]);

      const calleeObj = callPath.paths()[0].get('callee', 'object').node;
      expect(rootIdentifierName(j, calleeObj)).toBe('api');

      const nonNull = unwrapExpression(j, calleeObj);
      expect(nonNull.type).toBe('OptionalMemberExpression');

      expect(isInside(callPath.paths()[0], fnScope)).toBe(true);
      expect(
        uniqueName(
          j,
          j('function F({ client, client2 }: any) { return <client3 />; }')
            .find(j.FunctionDeclaration)
            .paths()[0],
          'client'
        )
      ).toBe('client4');

      const output = printSource({ j, root }, source);
      expect(output).toContain(
        'const a = make();\nuseSideEffect();\nconst b = a;'
      );
      expect(output).toContain(
        '// TODO(@openapi-qraft/codemod): keep getQueriesData\n// custom marker\nexport const c ='
      );
    });

    it('treats ExportSpecifier local references as runtime value refs unless type-only or re-exported (H-B1)', () => {
      const source = [
        'const api = createAPIClient();',
        'const other = 1;',
        'export { api };',
        'export { api as client };',
        'export { other as api };',
        'export type { api as typeApi };',
        'export { type api as inlineTypeApi };',
        "export { api as reexp } from './other';",
      ].join('\n');
      const root = j(source);

      const exportRefs = root
        .find(j.Identifier, { name: 'api' })
        .paths()
        .filter((p) => p.parent?.node.type === 'ExportSpecifier')
        .map((p) => ({
          line: p.node.loc?.start.line,
          isLocal: (p.parent.node as { local?: unknown }).local === p.node,
          isValue: isValueReference(j, p),
        }));

      expect(exportRefs).toEqual([
        { line: 3, isLocal: true, isValue: true },
        { line: 3, isLocal: false, isValue: false },
        { line: 4, isLocal: true, isValue: true },
        { line: 5, isLocal: false, isValue: false },
        { line: 6, isLocal: true, isValue: false },
        { line: 7, isLocal: true, isValue: false },
        { line: 8, isLocal: true, isValue: false },
      ]);
    });

    it('keeps addTodo idempotent on single-line statements across print and re-parse (H-B4)', () => {
      const source = [
        'foo(); bar();',
        'function wrap() { baz(); qux(); }',
      ].join('\n');

      const root1 = j(source);
      const barCall1 = root1
        .find(j.CallExpression, { callee: { name: 'bar' } })
        .paths()[0];
      const quxCall1 = root1
        .find(j.CallExpression, { callee: { name: 'qux' } })
        .paths()[0];

      expect(addTodo(j, barCall1, 'keep bar')).toBe(true);
      expect(addTodo(j, quxCall1, 'keep qux')).toBe(true);

      const printed1 = printSource({ j, root: root1 }, source);

      const root2 = j(printed1);
      const barCall2 = root2
        .find(j.CallExpression, { callee: { name: 'bar' } })
        .paths()[0];
      const quxCall2 = root2
        .find(j.CallExpression, { callee: { name: 'qux' } })
        .paths()[0];

      expect(addTodo(j, barCall2, 'keep bar')).toBe(false);
      expect(addTodo(j, quxCall2, 'keep qux')).toBe(false);

      const printed2 = printSource({ j, root: root2 }, printed1);
      expect(printed2).toBe(printed1);
      expect(
        printed2.match(/TODO\(@openapi-qraft\/codemod\): keep bar/g)
      ).toHaveLength(1);
      expect(
        printed2.match(/TODO\(@openapi-qraft\/codemod\): keep qux/g)
      ).toHaveLength(1);
    });

    it('detects shadowing and bindings in ClassMethod, ClassPrivateMethod, and ObjectMethod without treating them as hook scopes (C-B3)', () => {
      const source = [
        'class Service {',
        '  run(api: any) { return api.pet.getPetById.useQuery(); }',
        '  #priv(api: any) { return api.pet.getPetById.useQuery(); }',
        '  localBody() { const api = 1; return api.pet.getPetById.useQuery(); }',
        '}',
        'const obj = {',
        '  exec(api: any) { return api.pet.getPetById.useQuery(); }',
        '};',
      ].join('\n');
      const root = j(source);
      const program = root.find(j.Program).paths()[0];

      const calls = root
        .find(j.CallExpression, { callee: { property: { name: 'useQuery' } } })
        .paths();
      expect(calls).toHaveLength(4);

      for (const callPath of calls) {
        const objIdent = callPath.get(
          'callee',
          'object',
          'object',
          'object'
        ) as ASTPath;
        expect(
          isShadowed(j, objIdent, {
            scope: program,
            name: 'api',
            declarator: null,
          })
        ).toBe(true);
        expect(findHookScope(j, callPath)).toBeNull();
      }

      const paramIdents = root
        .find(j.Identifier, { name: 'api' })
        .filter(
          (p) =>
            p.parent?.node.type === 'ClassMethod' ||
            p.parent?.node.type === 'ClassPrivateMethod' ||
            p.parent?.node.type === 'ObjectMethod'
        )
        .paths();
      expect(paramIdents).toHaveLength(3);
      for (const paramIdent of paramIdents) {
        expect(isValueReference(j, paramIdent)).toBe(false);
      }

      const localBodyMethod = root
        .find(j.ClassMethod, { key: { name: 'localBody' } })
        .paths()[0];
      expect(declaresAtTop(j, localBodyMethod, 'api')).toBe(true);
    });
  });
});
