import type { SourceMapInput } from '@jridgewell/trace-mapping';
import path from 'node:path';
import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping';
import { describe, expect, it } from 'vitest';
import { createFixture, transformQraftTreeShaking } from './harness.js';

const VLQ_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

type SourceMapSegment = {
  generatedLine: number;
  generatedColumn: number;
  originalLine: number;
  originalColumn: number;
};

describe('transformQraftTreeShaking source maps', () => {
  it('maps a rewritten call site back through a shifted incoming source map with column and sourcesContent', async () => {
    const fixture = await createFixture();
    const generatedSourceFile = path.join(fixture, 'src/App.generated.tsx');
    const originalSourceFile = path.join(fixture, 'src/App.tsx');
    const originalSource = [
      '// Original preamble line 1',
      '// Original preamble line 2',
      "import { createAPIClient } from './api';",
      '',
      'const api = createAPIClient();',
      '',
      'export function App() {',
      '      return api.pets.getPets.useQuery();',
      '}',
    ].join('\n');
    const code = [
      "import { createAPIClient } from './api';",
      '',
      'const api = createAPIClient();',
      '',
      'export function App() {',
      '  return api.pets.getPets.useQuery();',
      '}',
    ].join('\n');
    const inputSourceMap = createShiftedSourceMap({
      generatedSourceFile,
      originalSourceFile,
      originalSource,
      segments: [
        {
          generatedLine: 1,
          generatedColumn: 0,
          originalLine: 3,
          originalColumn: 0,
        },
        {
          generatedLine: 3,
          generatedColumn: 0,
          originalLine: 5,
          originalColumn: 0,
        },
        {
          generatedLine: 5,
          generatedColumn: 0,
          originalLine: 7,
          originalColumn: 0,
        },
        // Shift column by +4 (6 spaces in originalSource vs 2 spaces in code).
        {
          generatedLine: 6,
          generatedColumn: 2,
          originalLine: 8,
          originalColumn: 6,
        },
        {
          generatedLine: 6,
          generatedColumn: 9,
          originalLine: 8,
          originalColumn: 13,
        },
        {
          generatedLine: 6,
          generatedColumn: 26,
          originalLine: 8,
          originalColumn: 30,
        },
      ],
    });

    const result = await transformQraftTreeShaking(
      code,
      generatedSourceFile,
      {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      },
      inputSourceMap
    );

    if (!result) {
      throw new Error('Expected transform result');
    }

    const lines = result.code.split('\n');
    const generatedLineIndex = lines.findIndex((line) =>
      line.includes('api_pets_getPets.useQuery()')
    );

    if (generatedLineIndex === -1) {
      throw new Error('Expected rewritten user call site in generated output');
    }

    const generatedLine = generatedLineIndex + 1;
    const generatedLineText = lines[generatedLineIndex];
    const clientColumn = generatedLineText.indexOf('api_pets_getPets');
    const callbackColumn = generatedLineText.indexOf('useQuery');

    const traceMapInput = result.map! as SourceMapInput;
    const traceMap = new TraceMap(traceMapInput);

    expect(
      originalPositionFor(traceMap, {
        line: generatedLine,
        column: clientColumn,
      })
    ).toMatchObject({
      source: originalSourceFile,
      line: 8,
      column: 13,
    });
    expect(
      originalPositionFor(traceMap, {
        line: generatedLine,
        column: callbackColumn,
      })
    ).toMatchObject({
      source: originalSourceFile,
      line: 8,
      column: 30,
    });
    expect(result.map?.sources).toEqual([originalSourceFile]);
    expect(result.map?.sourcesContent).toEqual([originalSource]);
  });

  it('generates a source map with line, column, and sourcesContent without an incoming source map', async () => {
    const fixture = await createFixture();
    const sourceFile = path.join(fixture, 'src/App.tsx');
    const code = [
      "import { createAPIClient } from './api';",
      '',
      'const api = createAPIClient();',
      '',
      'export function App() {',
      '  return api.pets.getPets.useQuery();',
      '}',
    ].join('\n');

    const result = await transformQraftTreeShaking(code, sourceFile, {
      entrypoints: [
        {
          kind: 'clientFactory',
          factory: {
            exportName: 'createAPIClient',
            moduleSpecifier: './api',
          },
          reactContext: {
            exportName: 'APIClientContext',
          },
        },
      ],
    });

    if (!result) {
      throw new Error('Expected transform result');
    }

    expect(result.map).toBeDefined();

    const lines = result.code.split('\n');
    const generatedLineIndex = lines.findIndex((line) =>
      line.includes('api_pets_getPets.useQuery()')
    );

    if (generatedLineIndex === -1) {
      throw new Error('Expected rewritten user call site in generated output');
    }

    const generatedLine = generatedLineIndex + 1;
    const generatedLineText = lines[generatedLineIndex];
    const clientColumn = generatedLineText.indexOf('api_pets_getPets');
    const callbackColumn = generatedLineText.indexOf('useQuery');

    const traceMap = new TraceMap(result.map! as SourceMapInput);

    expect(
      originalPositionFor(traceMap, {
        line: generatedLine,
        column: clientColumn,
      })
    ).toMatchObject({
      source: sourceFile,
      line: 6,
      column: 9,
    });
    expect(
      originalPositionFor(traceMap, {
        line: generatedLine,
        column: callbackColumn,
      })
    ).toMatchObject({
      source: sourceFile,
      line: 6,
      column: 26,
    });
    expect(result.map?.sources).toEqual([sourceFile]);
    expect(result.map?.sourcesContent).toEqual([code]);
  });
});

function encodeVlq(value: number): string {
  let vlq = value < 0 ? (-value << 1) + 1 : value << 1;
  let encoded = '';

  do {
    let digit = vlq & 31;
    vlq >>>= 5;
    if (vlq > 0) digit |= 32;
    encoded += VLQ_CHARS[digit];
  } while (vlq > 0);

  return encoded;
}

function createShiftedSourceMap({
  generatedSourceFile,
  originalSourceFile,
  originalSource,
  segments,
}: {
  generatedSourceFile: string;
  originalSourceFile: string;
  originalSource: string;
  segments: SourceMapSegment[];
}): SourceMapInput {
  const byLine = new Map<number, SourceMapSegment[]>();
  let maxLine = 0;

  for (const segment of segments) {
    maxLine = Math.max(maxLine, segment.generatedLine);
    const lineSegments = byLine.get(segment.generatedLine) ?? [];
    lineSegments.push(segment);
    byLine.set(segment.generatedLine, lineSegments);
  }

  let prevSourceIndex = 0;
  let prevOrigLine = 0;
  let prevOrigCol = 0;
  const lines: string[] = [];

  for (let line = 1; line <= maxLine; line += 1) {
    const lineSegments = [...(byLine.get(line) ?? [])].sort(
      (a, b) => a.generatedColumn - b.generatedColumn
    );
    let prevGenCol = 0;

    const encodedSegments = lineSegments.map((segment) => {
      const originalLineIndex = segment.originalLine - 1;
      const chunk =
        encodeVlq(segment.generatedColumn - prevGenCol) +
        encodeVlq(0 - prevSourceIndex) +
        encodeVlq(originalLineIndex - prevOrigLine) +
        encodeVlq(segment.originalColumn - prevOrigCol);
      prevGenCol = segment.generatedColumn;
      prevSourceIndex = 0;
      prevOrigLine = originalLineIndex;
      prevOrigCol = segment.originalColumn;
      return chunk;
    });

    lines.push(encodedSegments.join(','));
  }

  return {
    version: 3,
    file: generatedSourceFile,
    names: [],
    sources: [originalSourceFile],
    sourcesContent: [originalSource],
    mappings: lines.join(';'),
  };
}
