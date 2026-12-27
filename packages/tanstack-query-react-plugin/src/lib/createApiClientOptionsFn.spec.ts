import { describe, expect, test } from 'vitest';
import {
  BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
  normalizeAndValidateClientOptions,
  parseCreateApiClientOptionsFn,
  PREDEFINED_PARAMETERS_REQUEST_FN_FILENAME,
} from './createApiClientOptionsFn.js';

function parseOptionsSequence(tokens: string[]) {
  return tokens.reduce<
    ReturnType<typeof parseCreateApiClientOptionsFn> | undefined
  >((acc, token) => parseCreateApiClientOptionsFn(token, acc), undefined);
}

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

  test.each([
    'index',
    'INDEX',
    'services',
    'SERVICES',
    'services/custom-options',
    'Services/CustomOptions',
  ])('rejects reserved options filename %j at parse time', (filename) => {
    expect(() =>
      parseCreateApiClientOptionsFn(`filename:${filename}`, undefined)
    ).toThrowError(expect.objectContaining({ code: 'ERR_RESERVED_FILENAME' }));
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

  test('rejects case-insensitive filename collisions between options files and between options and client files', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [['createAPIClient', { optionsFn: ['none'] }]],
        createApiClientOptionsFn: [
          ['createFoo', {}],
          ['CreateFoo', {}],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        createApiClientOptionsFn: [
          ['createOptionsA', { filename: ['Create-API-Client'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));
  });
});

describe('createApiClientOptionsFn parsing and normalization', () => {
  test('parses bare shorthand and sub-option-only defaults', () => {
    const bareParsed = parseOptionsSequence([
      BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
    ]);
    expect(bareParsed).toEqual([
      ['createAPIClientOptions', { filename: ['create-api-client-options'] }],
    ]);

    const bareNormalized = normalizeAndValidateClientOptions({
      createApiClientFn: [
        ['createAPIClient', { filename: ['create-api-client'] }],
      ],
      createApiClientOptionsFn: bareParsed,
    });
    expect(bareNormalized.createApiClientOptionsFn).toEqual([
      [
        'createAPIClientOptions',
        {
          filename: 'create-api-client-options',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);
    expect(bareNormalized.createApiClientFn).toEqual([
      [
        'createAPIClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['create-api-client'],
          context: undefined,
          optionsFn: 'createAPIClientOptions',
        },
      ],
    ]);

    const subOptionBrandOnly = parseOptionsSequence([
      'brand:requestFn,baseUrl',
    ]);
    expect(
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        createApiClientOptionsFn: subOptionBrandOnly,
      }).createApiClientOptionsFn
    ).toEqual([
      [
        'createAPIClientOptions',
        {
          filename: 'create-api-client-options',
          brand: ['requestFn', 'baseUrl'],
        },
      ],
    ]);

    const subOptionFilenameAndBrand = parseOptionsSequence([
      'filename:custom-opts',
      'brand:queryClient',
    ]);
    expect(
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
        createApiClientOptionsFn: subOptionFilenameAndBrand,
      }).createApiClientOptionsFn
    ).toEqual([
      [
        'createAPIClientOptions',
        {
          filename: 'custom-opts',
          brand: ['queryClient'],
        },
      ],
    ]);
  });

  test('uses functionName as default filename for named and explicit createAPIClientOptions', () => {
    const named = normalizeAndValidateClientOptions({
      createApiClientFn: [
        ['createAPIClient', { filename: ['create-api-client'] }],
      ],
      createApiClientOptionsFn: parseOptionsSequence(['createBrandedOptions']),
    });
    expect(named.createApiClientOptionsFn).toEqual([
      [
        'createBrandedOptions',
        {
          filename: 'createBrandedOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);

    const explicitDefaultName = normalizeAndValidateClientOptions({
      createApiClientFn: [
        ['createAPIClient', { filename: ['create-api-client'] }],
      ],
      createApiClientOptionsFn: parseOptionsSequence([
        'createAPIClientOptions',
      ]),
    });
    expect(explicitDefaultName.createApiClientOptionsFn).toEqual([
      [
        'createAPIClientOptions',
        {
          filename: 'createAPIClientOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);
  });

  test('normalizes custom filename, brand subsets, brand:all, deduplication, and explicit optionsFn wiring', () => {
    const normalized = normalizeAndValidateClientOptions({
      createApiClientOptionsFn: parseOptionsSequence([
        'createPrimaryOptions',
        'filename:primary-options',
        'brand:requestFn,baseUrl,requestFn',
        'createFullOptions',
        'brand:all',
      ]),
      createApiClientFn: [
        ['createPrimaryClient', { optionsFn: ['createPrimaryOptions'] }],
        ['createSecondaryClient', { optionsFn: ['createFullOptions'] }],
        ['createUnbrandedClient', { optionsFn: ['none'] }],
      ],
    });

    expect(normalized.createApiClientOptionsFn).toEqual([
      [
        'createPrimaryOptions',
        {
          filename: 'primary-options',
          brand: ['requestFn', 'baseUrl'],
        },
      ],
      [
        'createFullOptions',
        {
          filename: 'createFullOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);

    expect(normalized.createApiClientFn).toEqual([
      [
        'createPrimaryClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createPrimaryClient'],
          context: undefined,
          optionsFn: 'createPrimaryOptions',
        },
      ],
      [
        'createSecondaryClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createSecondaryClient'],
          context: undefined,
          optionsFn: 'createFullOptions',
        },
      ],
      [
        'createUnbrandedClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createUnbrandedClient'],
          context: undefined,
        },
      ],
    ]);
  });

  test('auto-wires a single options function to all clients unless optionsFn:none is set', () => {
    const normalized = normalizeAndValidateClientOptions({
      createApiClientOptionsFn: parseOptionsSequence(['createSharedOptions']),
      createApiClientFn: [
        ['createAutoClientA', {}],
        ['createAutoClientB', { optionsFn: ['createSharedOptions'] }],
        ['createOptOutClient', { optionsFn: ['none'] }],
      ],
    });

    expect(normalized.createApiClientFn).toEqual([
      [
        'createAutoClientA',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createAutoClientA'],
          context: undefined,
          optionsFn: 'createSharedOptions',
        },
      ],
      [
        'createAutoClientB',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createAutoClientB'],
          context: undefined,
          optionsFn: 'createSharedOptions',
        },
      ],
      [
        'createOptOutClient',
        {
          services: ['all'],
          callbacks: ['all'],
          filename: ['createOptOutClient'],
          context: undefined,
        },
      ],
    ]);
  });

  test('supports bare shorthand combined with named options functions in both orders', () => {
    const bareFirst = normalizeAndValidateClientOptions({
      createApiClientOptionsFn: parseOptionsSequence([
        BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
        'createAdminOptions',
      ]),
      createApiClientFn: [
        ['createPublicClient', { optionsFn: ['createAPIClientOptions'] }],
        ['createAdminClient', { optionsFn: ['createAdminOptions'] }],
      ],
    });
    expect(bareFirst.createApiClientOptionsFn).toEqual([
      [
        'createAPIClientOptions',
        {
          filename: 'create-api-client-options',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
      [
        'createAdminOptions',
        {
          filename: 'createAdminOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);

    const bareSecond = normalizeAndValidateClientOptions({
      createApiClientOptionsFn: parseOptionsSequence([
        'createAdminOptions',
        BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
      ]),
      createApiClientFn: [
        ['createPublicClient', { optionsFn: ['createAPIClientOptions'] }],
        ['createAdminClient', { optionsFn: ['createAdminOptions'] }],
      ],
    });
    expect(bareSecond.createApiClientOptionsFn).toEqual([
      [
        'createAdminOptions',
        {
          filename: 'createAdminOptions',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
      [
        'createAPIClientOptions',
        {
          filename: 'create-api-client-options',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
      ],
    ]);
  });

  test('allows multiple clients sharing the same context when resolved optionsFn matches', () => {
    const normalized = normalizeAndValidateClientOptions({
      createApiClientOptionsFn: [['createSharedOptions', {}]],
      createApiClientFn: [
        ['createClientA', { context: ['SharedAPIClientContext'] }],
        [
          'createClientB',
          {
            context: ['SharedAPIClientContext'],
            optionsFn: ['createSharedOptions'],
          },
        ],
      ],
    });

    expect(
      normalized.createApiClientFn.map(([name, opts]) => [
        name,
        opts.context?.[0],
        opts.optionsFn,
      ])
    ).toEqual([
      ['createClientA', 'SharedAPIClientContext', 'createSharedOptions'],
      ['createClientB', 'SharedAPIClientContext', 'createSharedOptions'],
    ]);
  });

  test('allows optionsFn:none when no options functions are configured', () => {
    const normalized = normalizeAndValidateClientOptions({
      createApiClientFn: [['createAPIClient', { optionsFn: ['none'] }]],
    });

    expect(normalized.createApiClientOptionsFn).toEqual([]);
    expect(normalized.createApiClientFn[0][1]).not.toHaveProperty('optionsFn');
  });

  test('throws ERR_AMBIGUOUS_OPTIONS_FN when multiple options functions exist and a client omits optionsFn', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', {}],
          ['createOptionsB', {}],
        ],
        createApiClientFn: [['createAPIClient', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_AMBIGUOUS_OPTIONS_FN' })
    );

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', {}],
          ['createOptionsB', {}],
        ],
        createApiClientFn: [
          ['createClientA', { optionsFn: ['createOptionsA'] }],
          ['createClientB', {}],
        ],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_AMBIGUOUS_OPTIONS_FN' })
    );
  });

  test('throws ERR_UNKNOWN_OPTIONS_FN for missing options function references', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createAPIClient', { optionsFn: ['missingOptionsFn'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_UNKNOWN_OPTIONS_FN' }));

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [['createOptionsA', {}]],
        createApiClientFn: [
          ['createAPIClient', { optionsFn: ['createOptionsB'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_UNKNOWN_OPTIONS_FN' }));
  });

  test('throws ERR_DUPLICATE_OPTIONS_FN_NAME for duplicate options function names', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createSharedOptions', {}],
          ['createSharedOptions', { filename: ['other-file'] }],
        ],
        createApiClientFn: [['createAPIClient', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_OPTIONS_FN_NAME' })
    );

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: parseOptionsSequence([
          BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
          BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
        ]),
        createApiClientFn: [['createAPIClient', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_OPTIONS_FN_NAME' })
    );

    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: parseOptionsSequence([
          BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET,
          'createAPIClientOptions',
          'filename:custom-options-file',
        ]),
        createApiClientFn: [['createAPIClient', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_OPTIONS_FN_NAME' })
    );
  });

  test('throws ERR_DUPLICATE_FILENAME across options, client, and context files', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', { filename: ['shared-name'] }],
          ['createOptionsB', { filename: ['shared-name'] }],
        ],
        createApiClientFn: [['createAPIClient', { optionsFn: ['none'] }]],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    // Collision with default client filename.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', { filename: ['create-api-client'] }],
        ],
        createApiClientFn: [
          ['createAPIClient', { filename: ['create-api-client'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    // Collision with custom client filename.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', { filename: ['createCustomClient'] }],
        ],
        createApiClientFn: [['createCustomClient', {}]],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    // Collision between options filename and context filename.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', { filename: ['SharedContext'] }],
        ],
        createApiClientFn: [
          ['createCustomClient', { context: ['SharedContext'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    // Collision between client filename and context filename.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          [
            'createCustomClient',
            { filename: ['SharedContext'], context: ['SharedContext'] },
          ],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));

    // Collision between two client filenames.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientFn: [
          ['createClientA', { filename: ['shared-client'] }],
          ['createClientB', { filename: ['shared-client'] }],
        ],
      })
    ).toThrowError(expect.objectContaining({ code: 'ERR_DUPLICATE_FILENAME' }));
  });

  test('throws ERR_CONFLICTING_CONTEXT_OPTIONS_FN when shared context has different resolved optionsFn', () => {
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createOptionsA', {}],
          ['createOptionsB', {}],
        ],
        createApiClientFn: [
          [
            'createClientA',
            { context: ['SharedContext'], optionsFn: ['createOptionsA'] },
          ],
          [
            'createClientB',
            { context: ['SharedContext'], optionsFn: ['createOptionsB'] },
          ],
        ],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_CONFLICTING_CONTEXT_OPTIONS_FN' })
    );

    // Auto-wired vs explicit optionsFn:none for the same context.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [['createOptionsA', {}]],
        createApiClientFn: [
          ['createClientA', { context: ['SharedContext'] }],
          [
            'createClientB',
            { context: ['SharedContext'], optionsFn: ['none'] },
          ],
        ],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_CONFLICTING_CONTEXT_OPTIONS_FN' })
    );
  });

  test.each([
    'brand:unknownProp',
    'brand:none',
    'brand:',
    'brand:,',
    'brand:requestFn,invalid',
  ])('rejects invalid brand value %j at parse time', (badBrand) => {
    expect(() =>
      parseOptionsSequence(['createOptionsA', badBrand])
    ).toThrowError(
      expect.objectContaining({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid (empty 'brand'|brand property)/
        ),
      })
    );
  });

  test.each([
    '123bad',
    'create-options',
    'class',
    'default',
    'false',
    'eval',
    'arguments',
    'none',
  ])(
    'rejects invalid or reserved options function name %j at parse time',
    (badName) => {
      expect(() => parseCreateApiClientOptionsFn(badName, undefined)).toThrow(
        expect.objectContaining({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(
            /Invalid function name .* for --create-api-client-options-fn/
          ),
        })
      );
    }
  );

  test('throws ERR_DUPLICATE_EXPORT_SYMBOL for index.ts symbol collisions', () => {
    // Options function name collides with client function name.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createAPIClient', { filename: ['custom-options-file'] }],
        ],
        createApiClientFn: [['createAPIClient', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );

    // Options function name collides with context name.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['SharedContext', { filename: ['custom-options-file'] }],
        ],
        createApiClientFn: [
          ['createCustomClient', { context: ['SharedContext'] }],
        ],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );

    // Options function name collides with reserved index.ts exports.
    for (const reservedSymbol of ['services', 'Services']) {
      expect(() =>
        normalizeAndValidateClientOptions({
          createApiClientOptionsFn: [
            [reservedSymbol, { filename: ['custom-options-file'] }],
          ],
          createApiClientFn: [['createAPIClient', {}]],
        })
      ).toThrowError(
        expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
      );
    }

    // Generated branded interface names collide across options helpers differing only by leading case.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createFoo', { filename: ['foo-lower'] }],
          ['CreateFoo', { filename: ['foo-upper'] }],
        ],
        createApiClientFn: [['createAPIClient', { optionsFn: ['none'] }]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );

    // Generated branded interface name collides with client function name.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [['createFoo', {}]],
        createApiClientFn: [['CreateFooBrandedQueryClientOptions', {}]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );

    // Generated branded interface name collides with context name.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [['createFoo', {}]],
        createApiClientFn: [
          [
            'createCustomClient',
            { context: ['CreateFooBrandedQueryClientOptions'] },
          ],
        ],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );

    // Generated branded interface name collides with another options function name.
    expect(() =>
      normalizeAndValidateClientOptions({
        createApiClientOptionsFn: [
          ['createFoo', {}],
          ['CreateFooBrandedQueryClientOptions', {}],
        ],
        createApiClientFn: [['createAPIClient', { optionsFn: ['none'] }]],
      })
    ).toThrowError(
      expect.objectContaining({ code: 'ERR_DUPLICATE_EXPORT_SYMBOL' })
    );
  });

  test.each([
    ['unknown:value', /Unknown sub-option 'unknown'/],
    ['filename:', /Provide a non-empty filename/],
    ['filename:a,b', /Provide only one filename/],
    ['filename:a:b', /Invalid sub-option value 'filename:a:b'/],
  ] as const)(
    'rejects invalid options sub-option %j at parse time',
    (subOption, expectedMessage) => {
      expect(() =>
        parseOptionsSequence(['createOptionsA', subOption])
      ).toThrowError(
        expect.objectContaining({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(expectedMessage),
        })
      );
    }
  );
});
