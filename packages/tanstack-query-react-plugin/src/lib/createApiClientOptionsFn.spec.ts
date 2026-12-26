import { describe, expect, test } from 'vitest';
import {
  normalizeAndValidateClientOptions,
  parseCreateApiClientOptionsFn,
  PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME,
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
        createApiClientOptionsFn: [
          ['createAPIClientOptions', { filename: [filename] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_INVALID_FILENAME' }));

    expect(() =>
      parseCreateApiClientOptionsFn(`filename:${filename}`, undefined)
    ).toThrowError(expect.objectContaining({ code: 'ERR_INVALID_FILENAME' }));
  });

  test.each(['index', 'INDEX', 'services', 'Services/CustomOptions'])(
    'rejects reserved options filename %j at parse time',
    (filename) => {
      expect(() =>
        parseCreateApiClientOptionsFn(`filename:${filename}`, undefined)
      ).toThrowError(
        expect.objectContaining({ code: 'ERR_RESERVED_FILENAME' })
      );
    }
  );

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

  test('rejects case-only collisions between client functions without optionsFn', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createApiClient', {}],
          ['createAPIClient', {}],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createClientA', { filename: ['Client'] }],
          ['createClientB', { filename: ['client'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));
  });

  test('rejects case-only collisions between client filename and context without optionsFn', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createClient',
            { filename: ['sharedContext'], context: ['SharedContext'] },
          ],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));
  });

  test('rejects collision with predefined-parameters helper when enabled and allows it otherwise', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createAPIClient',
            { filename: [PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME] },
          ],
        ],
        hasOperationPredefinedParameters: true,
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createAPIClient',
            { filename: ['Create-Predefined-Parameters-Request-Fn'] },
          ],
        ],
        hasOperationPredefinedParameters: true,
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createAPIClient',
            { filename: [PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME] },
          ],
        ],
        hasOperationPredefinedParameters: false,
      })
    ).not.toThrow();

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createAPIClient',
            { filename: [PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME] },
          ],
        ],
      })
    ).not.toThrow();
  });

  test.each([
    {
      additionalFilename: 'schema',
      source: "--openapi-types-file-name 'schema.ts'",
      clientFilename: 'schema',
    },
    {
      additionalFilename: 'openapi',
      source: "--openapi-types-file-name 'openapi.ts'",
      clientFilename: 'openapi',
    },
    {
      additionalFilename: 'schema',
      source: "--openapi-types-file-name 'schema.d.ts'",
      clientFilename: 'Schema',
    },
  ])(
    'rejects collision with additionalGeneratedFiles entry $additionalFilename for client filename $clientFilename',
    ({ additionalFilename, source, clientFilename }) => {
      expect(() =>
        normalizeAndValidateClientOptions({
          createApiClientFn: [
            ['createAPIClient', { filename: [clientFilename] }],
          ],
          additionalGeneratedFiles: [{ filename: additionalFilename, source }],
        })
      ).toThrowError(
        expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' })
      );
    }
  );

  test('allows additionalGeneratedFiles named services without triggering ERR_RESERVED_FILENAME', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        additionalGeneratedFiles: [
          {
            filename: 'services',
            source: "--openapi-types-file-name 'services.ts'",
          },
        ],
      })
    ).not.toThrow();
  });

  test('rejects collisions between additionalGeneratedFiles entries', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        hasOperationPredefinedParameters: true,
        additionalGeneratedFiles: [
          {
            filename: PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME,
            source: `--openapi-types-file-name '${PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME}.ts'`,
          },
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));
  });
});
