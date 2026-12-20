import { describe, expect, test } from 'vitest';
import {
  normalizeAndValidateClientOptions,
  parseCreateApiClientOptionsFn,
} from './createApiClientOptionsFn.js';

describe('createApiClientOptionsFn filename validation', () => {
  test.each([
    'options/client-options',
    'options\\client-options',
    '.',
    '..',
    'bad\0name',
  ])('rejects invalid options filename %j', (filename) => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        createApiClientOptionsFn: parseCreateApiClientOptionsFn(
          `filename:${filename}`,
          undefined
        ),
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_INVALID_FILENAME' }));
  });

  test.each(['client/client-options', 'client\\options', '.', '..'])(
    'rejects invalid client filename %j',
    (filename) => {
      expect(() =>
        normalizeAndValidateClientOptions({
          createApiClientFn: [['createAPIClient', { filename: [filename] }]],
        })
      ).toThrowError(expect.objectContaining({ code: 'ERR_INVALID_FILENAME' }));
    }
  );

  const reservedFilenameCases: Array<
    [string, { filename?: string[]; context?: string[] }]
  > = [
    ['createAPIClient', { filename: ['index'] }],
    ['createAPIClient', { filename: ['services'] }],
    ['createAPIClient', { filename: ['Services/CustomClient'] }],
    ['index', {}],
    ['createAPIClient', { context: ['index'] }],
    ['createAPIClient', { context: ['services'] }],
  ];

  test.each(reservedFilenameCases)(
    'rejects reserved client or context filename for %j',
    (functionName, options) => {
      expect(() =>
        normalizeAndValidateClientOptions({
          createApiClientFn: [[functionName, options]],
        })
      ).toThrowError(
        expect.objectContaining({ code: 'ERR_RESERVED_FILENAME' })
      );
    }
  );
});
