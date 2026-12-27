import { describe, expect, test } from 'vitest';
import {
  createApiClientFnDefault,
  parseCreateApiClientFn,
} from './parseCreateApiClientFn.js';

function parseClientSequence(tokens: string[]) {
  return tokens.reduce<ReturnType<typeof parseCreateApiClientFn> | undefined>(
    (acc, token) => parseCreateApiClientFn(token, acc),
    undefined
  );
}

describe('parseCreateApiClientFn', () => {
  test('replaces createApiClientFnDefault on first explicit client argument', () => {
    expect(
      parseCreateApiClientFn('createCustomClient', createApiClientFnDefault)
    ).toEqual([['createCustomClient', {}]]);
  });

  test('preserves an explicit first client matching the default shape when adding a second client', () => {
    expect(
      parseClientSequence([
        'createAPIClient',
        'services:all',
        'callbacks:all',
        'filename:create-api-client',
        'createAdminClient',
      ])
    ).toEqual([
      [
        'createAPIClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['create-api-client'],
        },
      ],
      ['createAdminClient', {}],
    ]);
  });

  test.each(['123badClient', 'create-client', 'class', 'eval', 'arguments'])(
    'rejects invalid or reserved client function name %j',
    (badClientName) => {
      expect(() =>
        parseCreateApiClientFn(badClientName, undefined)
      ).toThrowError(
        expect.objectContaining({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(
            /Invalid function name .* for --create-api-client-fn/
          ),
        })
      );
    }
  );

  test.each([
    ['optionsFn:', /Provide an options function name/],
    ['optionsFn:one,two', /Provide only one optionsFn/],
    ['optionsFn:a:b', /Invalid sub-option value 'optionsFn:a:b'/],
    ['filename:a:b', /Invalid sub-option value 'filename:a:b'/],
    ['filename:', /Provide a non-empty filename/],
    ['context:Foo:Bar', /Invalid sub-option value 'context:Foo:Bar'/],
    ['services:all:extra', /Invalid sub-option value 'services:all:extra'/],
    [
      'callbacks:useQuery:extra',
      /Invalid sub-option value 'callbacks:useQuery:extra'/,
    ],
    ['context:', /Provide a non-empty context name/],
    ['context:class', /Invalid context name 'class'/],
  ] as const)('rejects invalid sub-option %j', (subOption, expectedMessage) => {
    expect(() =>
      parseClientSequence(['createAPIClient', subOption])
    ).toThrowError(
      expect.objectContaining({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(expectedMessage),
      })
    );
  });
});
