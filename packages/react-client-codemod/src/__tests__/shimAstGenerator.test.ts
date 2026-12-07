import type { ShimHelperTypeName } from '../shims/qraftMigrationShims.generated.js';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import {
  GENERATED_SHIM_NAMES,
  SHIM_DECLARATION_BUILDERS,
  SHIM_DIRECT_HELPER_TYPE_DEPENDENCIES,
  SHIM_DIRECT_SHIM_DEPENDENCIES,
  SHIM_HELPER_TYPE_BUILDERS,
  SHIM_HELPER_TYPE_DEPENDENCIES,
  SHIM_HELPER_TYPE_NAMES,
} from '../shims/qraftMigrationShims.generated.js';
import { SHIM_NAMES } from '../shims/shimTemplate.js';

const j = jscodeshiftModule.withParser('tsx');

describe('shims/qraftMigrationShims.generated', () => {
  it('exports the expected shim names, helper type names, and builder keys', () => {
    const expectedHelperTypes: readonly ShimHelperTypeName[] = [
      'RegularOperationQueryKeyTuple',
      'InfiniteOperationQueryKeyTuple',
      'DistributiveOmit',
      'SplitOptionsRest',
      'ExtractLegacyQueryOptionsParams',
      'ExtractInfinitePagesValue',
      'ExtractInfinitePages',
    ];

    expect(GENERATED_SHIM_NAMES).toEqual(SHIM_NAMES);
    expect(SHIM_HELPER_TYPE_NAMES).toEqual(expectedHelperTypes);
    expect(Object.keys(SHIM_HELPER_TYPE_BUILDERS)).toEqual(
      SHIM_HELPER_TYPE_NAMES
    );
    expect(Object.keys(SHIM_DECLARATION_BUILDERS)).toEqual(
      GENERATED_SHIM_NAMES
    );
  });

  it('captures exact helper-type and shim dependency graphs without JSDoc false positives', () => {
    expect(SHIM_HELPER_TYPE_DEPENDENCIES).toEqual({
      RegularOperationQueryKeyTuple: [],
      InfiniteOperationQueryKeyTuple: [],
      DistributiveOmit: [],
      SplitOptionsRest: ['DistributiveOmit'],
      ExtractLegacyQueryOptionsParams: [],
      ExtractInfinitePagesValue: [],
      ExtractInfinitePages: ['ExtractInfinitePagesValue'],
    });

    expect(SHIM_DIRECT_HELPER_TYPE_DEPENDENCIES).toEqual({
      qraftShimQueryParams: ['RegularOperationQueryKeyTuple'],
      qraftShimInfiniteQueryParams: ['InfiniteOperationQueryKeyTuple'],
      qraftShimSplitQueryOptions: [
        'SplitOptionsRest',
        'ExtractLegacyQueryOptionsParams',
      ],
      qraftShimSplitInfiniteQueryOptions: [
        'SplitOptionsRest',
        'ExtractLegacyQueryOptionsParams',
      ],
      qraftShimWithInfinitePages: ['ExtractInfinitePages'],
      qraftShimQueryFilter: ['SplitOptionsRest'],
    });

    expect(SHIM_DIRECT_SHIM_DEPENDENCIES).toEqual({
      qraftShimQueryParams: [],
      qraftShimInfiniteQueryParams: [],
      qraftShimSplitQueryOptions: [],
      qraftShimSplitInfiniteQueryOptions: [],
      qraftShimWithInfinitePages: [],
      qraftShimQueryFilter: [],
    });
  });

  it('builds a complete printable and re-parsable program covering all 7 helper types and 6 shims', () => {
    const statements = [
      ...SHIM_HELPER_TYPE_NAMES.map((helperName) =>
        SHIM_HELPER_TYPE_BUILDERS[helperName](j)
      ),
      ...GENERATED_SHIM_NAMES.flatMap((shimName) =>
        SHIM_DECLARATION_BUILDERS[shimName](j)
      ),
    ];

    const printed = j(j.program(statements)).toSource({ quote: 'single' });
    const reparsedBody = j(printed).get().value.program.body;

    expect(reparsedBody).toHaveLength(21);
    expect(
      reparsedBody
        .slice(0, 7)
        .every(
          (statement: { type?: string }) =>
            statement.type === 'TSTypeAliasDeclaration'
        )
    ).toBe(true);
    expect(
      reparsedBody
        .slice(7)
        .every(
          (statement: { type?: string }) =>
            statement.type === 'ExportNamedDeclaration'
        )
    ).toBe(true);

    for (const helperName of SHIM_HELPER_TYPE_NAMES) {
      expect(printed).toMatch(new RegExp(`type ${helperName}\\b`));
    }
    for (const shimName of GENERATED_SHIM_NAMES) {
      expect(printed).toMatch(new RegExp(`export function ${shimName}\\b`));
    }
  });

  it('preserves recast/ast-types workarounds for const type params, parenthesized expressions, rest destructuring, and TS types', () => {
    const splitQueryPrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimSplitQueryOptions(j)
    );
    expect(splitQueryPrinted).toContain('const T extends');
    expect(splitQueryPrinted).toContain('...rest');

    const splitInfinitePrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimSplitInfiniteQueryOptions(j)
    );
    expect(splitInfinitePrinted).toContain('const T extends');
    expect(splitInfinitePrinted).toContain('pages: _pages');
    expect(splitInfinitePrinted).toContain('...rest');

    const splitNodes = SHIM_DECLARATION_BUILDERS.qraftShimSplitQueryOptions(j);
    const constTypeParams = collectMatchingObjects(
      splitNodes,
      (obj) => obj.type === 'TSTypeParameter' && obj.name === 'const T'
    );
    expect(constTypeParams).toHaveLength(1);
    expect('const' in constTypeParams[0]).toBe(false);

    const queryParamsPrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimQueryParams(j)
    );
    expect(queryParamsPrinted).toContain(
      '(Array.isArray(input) ? input[1] : input) as never'
    );

    const infiniteQueryParamsPrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimInfiniteQueryParams(j)
    );
    expect(infiniteQueryParamsPrinted).toContain(
      '(Array.isArray(input) ? input[1] : input) as never'
    );

    const withInfinitePagesPrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimWithInfinitePages(j)
    );
    expect(withInfinitePagesPrinted).toContain("!('pages' in legacyOptions)");
    expect(withInfinitePagesPrinted).not.toContain('!((');

    const queryFilterPrinted = printStatements(
      SHIM_DECLARATION_BUILDERS.qraftShimQueryFilter(j)
    );
    expect(queryFilterPrinted).toContain('(...args: never[]) => boolean');
    expect(queryFilterPrinted).toContain('readonly [key: string]: unknown');
    expect(queryFilterPrinted).toContain('...rest');
  });

  it('preserves @deprecated JSDoc via CommentBlock without leaking Babel comment fields or sharing AST node instances', () => {
    for (const helperName of SHIM_HELPER_TYPE_NAMES) {
      const first = SHIM_HELPER_TYPE_BUILDERS[helperName](j);
      const second = SHIM_HELPER_TYPE_BUILDERS[helperName](j);
      expect(first).not.toBe(second);
      assertNoBabelCommentFields(first);
    }

    for (const shimName of GENERATED_SHIM_NAMES) {
      const first = SHIM_DECLARATION_BUILDERS[shimName](j);
      const second = SHIM_DECLARATION_BUILDERS[shimName](j);
      expect(first[0]).not.toBe(second[0]);
      assertNoBabelCommentFields(first);

      const printed = printStatements(first);
      expect(printed).toContain('@deprecated');
      expect(printed).toContain('How to remove this shim:');

      const commentBlocks = collectMatchingObjects(
        first,
        (obj) => obj.type === 'CommentBlock'
      );
      expect(commentBlocks.length).toBeGreaterThanOrEqual(1);
    }
  });
});

function printStatements(
  statements: ReturnType<
    (typeof SHIM_DECLARATION_BUILDERS)[(typeof GENERATED_SHIM_NAMES)[number]]
  >
): string {
  return j(j.program(statements)).toSource({ quote: 'single' });
}

function assertNoBabelCommentFields(root: unknown): void {
  const leaked = collectMatchingObjects(
    root,
    (obj) =>
      'leadingComments' in obj ||
      'trailingComments' in obj ||
      'innerComments' in obj
  );
  expect(leaked).toEqual([]);
}

function collectMatchingObjects(
  root: unknown,
  predicate: (obj: Record<string, unknown>) => boolean
): Record<string, unknown>[] {
  const matches: Record<string, unknown>[] = [];
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const current = stack.pop();
    if (Array.isArray(current)) {
      for (const item of current) {
        stack.push(item);
      }
      continue;
    }
    if (typeof current !== 'object' || current === null) {
      continue;
    }

    const entries = Object.entries(current);
    const record: Record<string, unknown> = Object.fromEntries(entries);
    if (predicate(record)) {
      matches.push(record);
    }
    for (const [, value] of entries) {
      if (typeof value === 'object' && value !== null) {
        stack.push(value);
      }
    }
  }

  return matches;
}
