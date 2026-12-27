import { InvalidArgumentError } from 'commander';
import { describe, expect, it } from 'vitest';
import {
  createSchemaTypesFileNameOptionParser,
  isFlatFilenameSegment,
  isTypeScriptFileName,
  stripTypeScriptExtension,
} from './generatedFilename.js';

describe('generatedFilename', () => {
  describe('isFlatFilenameSegment', () => {
    it.each([
      'schema.ts',
      'schema.d.ts',
      'create-api-client',
      '.hidden',
      'file..name',
    ])('returns true for valid flat filename segment %j', (filename) => {
      expect(isFlatFilenameSegment(filename)).toBe(true);
    });

    it.each([
      '',
      '.',
      '..',
      'dir/schema.ts',
      'dir\\schema.ts',
      'bad\0name',
      '\0',
    ])('returns false for invalid filename segment %j', (filename) => {
      expect(isFlatFilenameSegment(filename)).toBe(false);
    });
  });

  describe('isTypeScriptFileName', () => {
    it.each(['schema.ts', 'schema.d.ts', '.ts'])(
      'returns true for lowercase TypeScript filename %j',
      (filename) => {
        expect(isTypeScriptFileName(filename)).toBe(true);
      }
    );

    it.each([
      'Schema.TS',
      'Schema.D.TS',
      'schema.js',
      'schema.mts',
      'schema.tsx',
      'schema.json',
      '',
    ])('returns false for non-matching filename %j', (filename) => {
      expect(isTypeScriptFileName(filename)).toBe(false);
    });
  });

  describe('stripTypeScriptExtension', () => {
    it.each([
      ['schema.ts', 'schema'],
      ['schema.d.ts', 'schema'],
      ['Schema.TS', 'Schema.TS'],
      ['Schema.D.TS', 'Schema.D.TS'],
      ['api.v2.d.ts', 'api.v2'],
      ['schema.js', 'schema.js'],
    ])('strips extension from %j to %j', (input, expected) => {
      expect(stripTypeScriptExtension(input)).toBe(expected);
    });
  });

  describe('createSchemaTypesFileNameOptionParser', () => {
    const parseOpenApiFileName =
      createSchemaTypesFileNameOptionParser('OpenAPI');

    it('accepts valid .ts and .d.ts filenames', () => {
      expect(parseOpenApiFileName('schema.ts')).toBe('schema.ts');
      expect(parseOpenApiFileName('schema.d.ts')).toBe('schema.d.ts');
    });

    it('rejects filenames with NUL bytes', () => {
      expect(() => parseOpenApiFileName('schema\0.ts')).toThrow(
        InvalidArgumentError
      );
      expect(() => parseOpenApiFileName('schema\0.ts')).toThrow(
        'OpenAPI Schema types file name must not contain null bytes'
      );
      expect(() => parseOpenApiFileName('schema.ts\0')).toThrow(
        'OpenAPI Schema types file name must not contain null bytes'
      );
    });

    it('rejects filenames that do not end with lowercase .ts or .d.ts', () => {
      expect(() => parseOpenApiFileName('schema.js')).toThrow(
        InvalidArgumentError
      );
      expect(() => parseOpenApiFileName('schema.js')).toThrow(
        'OpenAPI Schema types file name must end with ".ts" or ".d.ts"'
      );
      expect(() => parseOpenApiFileName('schema.TS')).toThrow(
        'OpenAPI Schema types file name must end with ".ts" or ".d.ts"'
      );
      expect(() => parseOpenApiFileName('schema.D.TS')).toThrow(
        'OpenAPI Schema types file name must end with ".ts" or ".d.ts"'
      );
    });

    it('rejects filenames containing path separators', () => {
      expect(() => parseOpenApiFileName('dir/schema.ts')).toThrow(
        'OpenAPI Schema types file name must not include path'
      );
      expect(() => parseOpenApiFileName('dir\\schema.ts')).toThrow(
        'OpenAPI Schema types file name must not include path'
      );
    });

    it('rejects filenames starting with "."', () => {
      expect(() => parseOpenApiFileName('.schema.ts')).toThrow(
        'OpenAPI Schema types file name must not start with "."'
      );
      expect(() => parseOpenApiFileName('.ts')).toThrow(
        'OpenAPI Schema types file name must not start with "."'
      );
      expect(() => parseOpenApiFileName('.d.ts')).toThrow(
        'OpenAPI Schema types file name must not start with "."'
      );
    });
  });
});
