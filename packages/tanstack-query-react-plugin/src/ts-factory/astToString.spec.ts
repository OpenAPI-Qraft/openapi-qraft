import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { astSectionsToString, astToString } from './astToString.js';

const factory = ts.factory;

function createConstStatement(
  name: string,
  value: number
): ts.VariableStatement {
  return factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          factory.createIdentifier(name),
          undefined,
          undefined,
          factory.createNumericLiteral(value)
        ),
      ],
      ts.NodeFlags.Const
    )
  );
}

describe('astToString', () => {
  it('prints a single node and a node array without blank lines between statements', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);

    expect(astToString(a)).toBe('const a = 1;\n');
    expect(astToString([a, b])).toBe('const a = 1;\nconst b = 2;\n');
  });

  it('respects CRLF line endings', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);

    expect(
      astToString([a, b], {
        formatOptions: { newLine: ts.NewLineKind.CarriageReturnLineFeed },
      })
    ).toBe('const a = 1;\r\nconst b = 2;\r\n');
  });
});

describe('astSectionsToString', () => {
  it('returns an empty string for empty input or only empty sections', () => {
    expect(astSectionsToString([])).toBe('');
    expect(astSectionsToString([[]])).toBe('');
    expect(astSectionsToString([[], []])).toBe('');
  });

  it('filters out leading, middle, and trailing empty sections', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);
    const c = createConstStatement('c', 3);

    expect(astSectionsToString([[], [a], [], [b, c], []])).toBe(
      'const a = 1;\n\nconst b = 2;\nconst c = 3;\n'
    );
  });

  it('separates multiple sections with exactly one blank line and keeps one trailing newline', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);
    const c = createConstStatement('c', 3);

    expect(astSectionsToString([[a], [b], [c]])).toBe(
      'const a = 1;\n\nconst b = 2;\n\nconst c = 3;\n'
    );
  });

  it('uses CRLF for section separators and line endings when requested', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);
    const c = createConstStatement('c', 3);

    expect(
      astSectionsToString([[a, b], [c]], {
        formatOptions: { newLine: ts.NewLineKind.CarriageReturnLineFeed },
      })
    ).toBe('const a = 1;\r\nconst b = 2;\r\n\r\nconst c = 3;\r\n');
  });

  it('does not leak synthetic comments or source file state across sections', () => {
    const a = createConstStatement('a', 1);
    ts.addSyntheticLeadingComment(
      a,
      ts.SyntaxKind.MultiLineCommentTrivia,
      '* First comment ',
      true
    );
    const b = createConstStatement('b', 2);

    expect(astSectionsToString([[a], [b]])).toBe(
      '/** First comment */\nconst a = 1;\n\nconst b = 2;\n'
    );
  });

  it('drops sections whose nodes emit no output', () => {
    const notEmitted = factory.createNotEmittedStatement(
      factory.createEmptyStatement()
    );
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);

    expect(astSectionsToString([[notEmitted]])).toBe('');
    expect(
      astSectionsToString([[notEmitted], [a], [notEmitted], [b], [notEmitted]])
    ).toBe('const a = 1;\n\nconst b = 2;\n');
  });

  it('falls back to LF when formatOptions.newLine is explicitly undefined', () => {
    const a = createConstStatement('a', 1);
    const b = createConstStatement('b', 2);

    expect(
      astSectionsToString([[a], [b]], {
        formatOptions: { newLine: undefined },
      })
    ).toBe('const a = 1;\n\nconst b = 2;\n');
  });
});
