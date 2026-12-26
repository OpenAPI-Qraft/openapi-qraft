import type { ParameterObject, ReferenceObject } from 'openapi-typescript';
import openAPI from '@openapi-qraft/test-fixtures/openapi.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import {
  assertIsOperationObject,
  createPredefinedParametersGlobs,
  parseOperationPredefinedParametersOption,
  predefineSchemaParameters,
} from './predefineSchemaParameters.js';

describe('predefineSchemaParameters utils', () => {
  describe('parseOperationPredefinedParametersOption', () => {
    it('parses a simple config string', () => {
      const configString = '/**:header.x-monite-version,query.x-api-key';

      const parsedConfig = parseOperationPredefinedParametersOption([
        configString,
      ]);
      expect(parsedConfig).toEqual({
        items: [
          {
            pathGlobs: '/**',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'query', name: 'x-api-key' },
            ],
          },
        ],
        warnings: [],
      });
    });

    it('parses a config with methods', () => {
      const parsedConfig = parseOperationPredefinedParametersOption([
        'get /**:header.x-monite-version,query.x-api-key',
      ]);
      expect(parsedConfig).toEqual({
        items: [
          {
            methods: ['get'],
            pathGlobs: '/**',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'query', name: 'x-api-key' },
            ],
          },
        ],
        warnings: [],
      });
    });

    it('should handle config strings with no options', () => {
      const parsedConfig = parseOperationPredefinedParametersOption([
        '/user/**,/post/**',
      ]);
      expect(parsedConfig).toEqual({
        items: [
          {
            pathGlobs: '/user/**,/post/**',
            parameters: [],
          },
        ],
        warnings: [],
      });
    });

    it('should handle config strings with multiple headers and queries', () => {
      const configString =
        '/**:query.x-session-id,header.x-monite-version,header.x-monite-entity-id,query.x-api-key,cookie.jwt';

      const parsedConfig = parseOperationPredefinedParametersOption([
        configString,
      ]);
      expect(parsedConfig).toEqual({
        items: [
          {
            pathGlobs: '/**',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'header', name: 'x-monite-entity-id' },
              { in: 'query', name: 'x-session-id' },
              { in: 'query', name: 'x-api-key' },
              { in: 'cookie', name: 'jwt' },
            ],
          },
        ],
        warnings: [],
      });
    });

    it('should handle config strings with multiple paths and no options', () => {
      const configString = '/foo,/bar';

      const parsedConfig = parseOperationPredefinedParametersOption([
        configString,
      ]);
      expect(parsedConfig).toEqual({
        items: [
          {
            pathGlobs: '/foo,/bar',
            parameters: [],
          },
        ],
        warnings: [],
      });
    });

    it('should handle config strings with multiple paths and options', () => {
      const configString = [
        '/foo,/bar:header.x-monite-version,query.x-api-key',
        '/baz:header.x-monite-entity-id',
      ];

      const parsedConfig =
        parseOperationPredefinedParametersOption(configString);
      expect(parsedConfig).toEqual({
        items: [
          {
            pathGlobs: '/foo,/bar',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'query', name: 'x-api-key' },
            ],
          },
          {
            pathGlobs: '/baz',
            parameters: [{ in: 'header', name: 'x-monite-entity-id' }],
          },
        ],
        warnings: [],
      });
    });

    it('should throw an error for duplicate paths', () => {
      const configString = [
        '/foo:header.x-monite-version',
        '/foo:query.x-api-key',
      ];
      expect(() =>
        parseOperationPredefinedParametersOption(configString)
      ).toThrow('Duplicate path: /foo in config string.');
    });

    it('should throw an error for invalid option type', () => {
      const configString = '/foo:invalid.x-monite-version';
      expect(() =>
        parseOperationPredefinedParametersOption([configString])
      ).toThrow(
        "Invalid option type: invalid in invalid.x-monite-version. Must be one of 'header', 'query', or 'cookie'"
      );
    });

    it('parses => separator syntax including methods, multiple parameters, colon paths, and empty params without warnings', () => {
      expect(
        parseOperationPredefinedParametersOption([
          '/** => header.x-monite-version,query.x-api-key',
          'post /v1/items:query => header.x-entity-id',
          '/users/{id}:archive => header.x-entity-id,query.x-api-key',
          '/v1/items:create => ',
        ])
      ).toEqual({
        items: [
          {
            methods: undefined,
            pathGlobs: '/**',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'query', name: 'x-api-key' },
            ],
          },
          {
            methods: ['post'],
            pathGlobs: '/v1/items:query',
            parameters: [{ in: 'header', name: 'x-entity-id' }],
          },
          {
            methods: undefined,
            pathGlobs: '/users/{id}:archive',
            parameters: [
              { in: 'header', name: 'x-entity-id' },
              { in: 'query', name: 'x-api-key' },
            ],
          },
          {
            methods: undefined,
            pathGlobs: '/v1/items:create',
            parameters: [],
          },
        ],
        warnings: [],
      });

      expect(
        parseOperationPredefinedParametersOption([
          'post /v1/items:query => header.x-entity-id,query.filter:status',
        ])
      ).toEqual({
        items: [
          {
            methods: ['post'],
            pathGlobs: '/v1/items:query',
            parameters: [
              { in: 'header', name: 'x-entity-id' },
              { in: 'query', name: 'filter:status' },
            ],
          },
        ],
        warnings: [],
      });
    });

    it('parses single-colon legacy syntax without returning warnings', () => {
      expect(
        parseOperationPredefinedParametersOption([
          '/foo:header.x-monite-version',
        ])
      ).toEqual({
        items: [
          {
            methods: undefined,
            pathGlobs: '/foo',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ],
        warnings: [],
      });

      expect(
        parseOperationPredefinedParametersOption([
          'post /v1/items:query => header.x-entity-id,query.filter:status',
        ])
      ).toEqual({
        items: [
          {
            methods: ['post'],
            pathGlobs: '/v1/items:query',
            parameters: [
              { in: 'header', name: 'x-entity-id' },
              { in: 'query', name: 'filter:status' },
            ],
          },
        ],
        warnings: [],
      });
    });

    it('preserves first-colon splitting in legacy syntax for parameter names containing colons and returns warnings suggesting =>', () => {
      const result = parseOperationPredefinedParametersOption([
        '/**:query.filter:status',
        'get /**:query.filter:status,header.x-tenant:id',
      ]);

      expect(result.items).toEqual([
        {
          methods: undefined,
          pathGlobs: '/**',
          parameters: [{ in: 'query', name: 'filter:status' }],
        },
        {
          methods: ['get'],
          pathGlobs: '/**',
          parameters: [
            { in: 'header', name: 'x-tenant:id' },
            { in: 'query', name: 'filter:status' },
          ],
        },
      ]);

      expect(result.warnings).toHaveLength(2);
      expect(result.warnings[0]).toContain('--operation-predefined-parameters');
      expect(result.warnings[0]).toContain("Use ' => '");
      expect(result.warnings[0]).toContain('/** => query.filter:status');
      expect(result.warnings[1]).toContain(
        'get /** => query.filter:status,header.x-tenant:id'
      );
    });

    it('rejects colon-containing paths when using legacy colon syntax without =>', () => {
      expect(() =>
        parseOperationPredefinedParametersOption([
          '/v1/items:query:header.x-entity-id',
        ])
      ).toThrow(/Invalid option type/);
    });

    it('throws on empty operation pattern or extra => separator', () => {
      expect(() =>
        parseOperationPredefinedParametersOption([' => header.x-foo'])
      ).toThrow(/Invalid operation predefined parameters/);

      expect(() =>
        parseOperationPredefinedParametersOption([
          '/** => header.x-a => header.x-b',
        ])
      ).toThrow(/Invalid operation predefined parameters/);

      expect(
        parseOperationPredefinedParametersOption([
          'post /v1/items:query => header.x-entity-id,query.filter:status',
        ])
      ).toEqual({
        items: [
          {
            methods: ['post'],
            pathGlobs: '/v1/items:query',
            parameters: [
              { in: 'header', name: 'x-entity-id' },
              { in: 'query', name: 'filter:status' },
            ],
          },
        ],
        warnings: [],
      });
    });
  });

  describe('createPredefinedParametersGlobMap', () => {
    it('should correctly create a map of predefined parameters', () => {
      expect(
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/entities/**,/approval_policies/**',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ])
      ).toEqual([
        {
          errors: [],
          methods: ['post', 'get', 'delete', 'patch'],
          parameters: [
            {
              example: '2023-06-04',
              in: 'header',
              name: 'x-monite-version',
              required: true,
              schema: {
                format: 'date',
                type: 'string',
              },
            },
          ],
          pathGlobs: '/entities/**,/approval_policies/**',
          paths: [
            '/entities/{entity_id}/documents',
            '/approval_policies/{approval_policy_id}',
          ],
        },
      ]);
    });

    it('should correctly create a map of predefined parameters with different type', () => {
      expect(
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/files/list',
            parameters: [
              { in: 'header', name: 'x-monite-version' },
              { in: 'query', name: 'id__in' },
            ],
          },
        ])
      ).toEqual([
        {
          errors: [],
          methods: ['get'],
          parameters: [
            {
              example: '2023-06-04',
              in: 'header',
              name: 'x-monite-version',
              required: false,
              schema: {
                format: 'date',
                type: 'string',
              },
            },
            {
              in: 'query',
              name: 'id__in',
              required: false,
              schema: {
                items: {
                  format: 'uuid',
                  type: 'string',
                },
                maxItems: 100,
                type: 'array',
              },
            },
          ],
          pathGlobs: '/files/list',
          paths: ['/files/list'],
        },
      ]);
    });

    it('creates errors for paths with non existing parameters', () => {
      expect(
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/approval_policies/**',
            parameters: [
              { in: 'header', name: 'x-non-existing-parameter' },
              { in: 'header', name: 'x-monite-version' },
            ],
          },
        ])
      ).toEqual([
        {
          methods: ['get', 'delete', 'patch'],
          errors: [
            "Missing predefined parameter 'header' 'x-non-existing-parameter' in 'get /approval_policies/{approval_policy_id}' in '/approval_policies/**'",
            "Missing predefined parameter 'header' 'x-non-existing-parameter' in 'delete /approval_policies/{approval_policy_id}' in '/approval_policies/**'",
            "Missing predefined parameter 'header' 'x-non-existing-parameter' in 'patch /approval_policies/{approval_policy_id}' in '/approval_policies/**'",
          ],
          parameters: [
            {
              example: '2023-06-04',
              in: 'header',
              name: 'x-monite-version',
              required: true,
              schema: {
                format: 'date',
                type: 'string',
              },
            },
          ],
          pathGlobs: '/approval_policies/**',
          paths: ['/approval_policies/{approval_policy_id}'],
        },
      ]);
    });

    it('creates multiple predefined parameters for different paths', () => {
      expect(
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/approval_policies/**',
            parameters: [{ in: 'header', name: 'x-monite-entity-id' }],
          },
          {
            methods: undefined,
            pathGlobs: '/approval_policies/{approval_policy_id}',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ])
      ).toEqual([
        {
          errors: [],
          methods: ['get', 'delete', 'patch'],
          parameters: [
            {
              in: 'header',
              name: 'x-monite-entity-id',
              required: true,
              schema: {
                format: 'uuid',
                type: 'string',
              },
            },
          ],
          pathGlobs: '/approval_policies/**',
          paths: ['/approval_policies/{approval_policy_id}'],
        },
        {
          errors: [],
          methods: ['get', 'delete', 'patch'],
          parameters: [
            {
              example: '2023-06-04',
              in: 'header',
              name: 'x-monite-version',
              required: true,
              schema: {
                format: 'date',
                type: 'string',
              },
            },
          ],
          pathGlobs: '/approval_policies/{approval_policy_id}',
          paths: ['/approval_policies/{approval_policy_id}'],
        },
      ]);
    });

    it('creates errors for paths with conflicting types', () => {
      expect(
        createPredefinedParametersGlobs(
          {
            ...openAPI,
            paths: {
              ...openAPI.paths,
              '/approval_policies/{approval_policy_id}': {
                ...openAPI.paths['/approval_policies/{approval_policy_id}'],
                get: {
                  ...openAPI.paths['/approval_policies/{approval_policy_id}']
                    .get,
                  parameters: [
                    {
                      in: 'header',
                      name: 'x-monite-version',
                      required: true,
                      schema: {
                        type: 'number',
                      },
                    },
                  ],
                },
              },
            },
          } as never,
          [
            {
              parameters: [{ in: 'header', name: 'x-monite-version' }],
              pathGlobs: '/approval_policies/**',
              methods: undefined,
            },
          ]
        )
      ).toEqual([
        {
          methods: ['get', 'delete', 'patch'],
          errors: [
            "Parameter 'header' 'x-monite-version' in 'delete /approval_policies/{approval_policy_id}' has conflicting types with predefined parameter 'x-monite-version' in '/approval_policies/**'",
            "Parameter 'header' 'x-monite-version' in 'patch /approval_policies/{approval_policy_id}' has conflicting types with predefined parameter 'x-monite-version' in '/approval_policies/**'",
          ],
          parameters: [
            {
              in: 'header',
              name: 'x-monite-version',
              required: true,
              schema: {
                type: 'number',
              },
            },
          ],
          pathGlobs: '/approval_policies/**',
          paths: ['/approval_policies/{approval_policy_id}'],
        },
      ]);
    });

    it('creates an error for not matching paths', () => {
      expect(
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/non-existing-path/**',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ])
      ).toEqual([
        {
          errors: ["No matching paths found for '/non-existing-path/**'"],
          pathGlobs: '/non-existing-path/**',
          parameters: [],
          paths: [],
          methods: [],
        },
      ]);
    });
  });

  describe('predefineSchemaParameters', () => {
    it('should correctly predefine parameters in the schema', () => {
      const predefinedSchema = predefineSchemaParameters(
        openAPI as never,
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/approval_policies/**',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ])
      );

      const pathsItem =
        predefinedSchema.paths?.['/approval_policies/{approval_policy_id}'];

      if (!pathsItem || '$ref' in pathsItem)
        throw new Error('Unexpected pathsItem');

      Object.values(pathsItem).forEach((operation) => {
        assertIsOperationObject(operation);
        const parameters = operation.parameters;
        if (!parameters) throw new Error('Unexpected parameters');
        assertIsParameterObjects(parameters);

        expect(
          parameters.find((param) => param.name === 'x-monite-version')
        ).toEqual({
          example: '2023-06-04',
          in: 'header',
          name: 'x-monite-version',
          required: false,
          schema: {
            format: 'date',
            type: 'string',
          },
        });
      });
    });

    it('should keep already predefine parameters in the schema', () => {
      const predefinedSchema = predefineSchemaParameters(
        openAPI as never,
        createPredefinedParametersGlobs(openAPI as never, [
          {
            methods: undefined,
            pathGlobs: '/approval_policies/**',
            parameters: [{ in: 'header', name: 'x-monite-entity-id' }],
          },
          {
            methods: undefined,
            pathGlobs: '/approval_policies/{approval_policy_id}',
            parameters: [{ in: 'header', name: 'x-monite-version' }],
          },
        ])
      );

      const pathsItem =
        predefinedSchema.paths?.['/approval_policies/{approval_policy_id}'];

      if (!pathsItem || '$ref' in pathsItem)
        throw new Error('Unexpected pathsItem');

      Object.values(pathsItem).forEach((operation) => {
        assertIsOperationObject(operation);
        const parameters = operation.parameters;
        if (!parameters) throw new Error('Unexpected parameters');
        assertIsParameterObjects(parameters);

        expect(
          parameters.find((param) => param.name === 'x-monite-entity-id')
        ).toEqual({
          in: 'header',
          name: 'x-monite-entity-id',
          required: false,
          schema: {
            format: 'uuid',
            type: 'string',
          },
        });

        expect(
          parameters.find((param) => param.name === 'x-monite-version')
        ).toEqual({
          example: '2023-06-04',
          in: 'header',
          name: 'x-monite-version',
          required: false,
          schema: {
            format: 'date',
            type: 'string',
          },
        });
      });
    });

    it('should skip predefining parameters in the schema if not needed', () => {
      const predefinedSchema = predefineSchemaParameters(openAPI as never, []);

      const pathsItem =
        predefinedSchema.paths?.['/approval_policies/{approval_policy_id}'];

      if (!pathsItem || '$ref' in pathsItem)
        throw new Error('Unexpected pathsItem');

      Object.values(pathsItem).forEach((operation) => {
        assertIsOperationObject(operation);
        const parameters = operation.parameters;
        if (!parameters) throw new Error('Unexpected parameters');
        assertIsParameterObjects(parameters);

        expect(
          parameters.find((param) => param.name === 'x-monite-version')
        ).toEqual({
          example: '2023-06-04',
          in: 'header',
          name: 'x-monite-version',
          required: true,
          schema: {
            format: 'date',
            type: 'string',
          },
        });
      });
    });
  });
});

function assertIsParameterObjects(
  parameterObjects: Array<ParameterObject | ReferenceObject>
): asserts parameterObjects is Array<ParameterObject> {
  parameterObjects.forEach((parameterObject) => {
    if ('$ref' in parameterObject) {
      throw new Error(
        `Expected a ParameterObject, but got a ReferenceObject: ${parameterObject}`
      );
    }
  });
}
