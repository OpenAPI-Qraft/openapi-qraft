import openAPI from '@openapi-qraft/test-fixtures/openapi.json' with { type: 'json' };
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getServices } from './open-api/getServices.js';
import {
  parseOperationNameModifier,
  processOperationNameModifierOption,
} from './processOperationNameModifierOption.js';

describe('# processOperationNameModifierOption', () => {
  describe('parseOperationNameModifier(...)', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('parses operation name modifier without method', () => {
      expect(
        parseOperationNameModifier(
          '/foo,/bar/**:post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ ==> createOne'
        )
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: 'post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+',
          operationNameModifierReplace: 'createOne',
          pathGlobs: '/foo,/bar/**',
        },
      ]);
    });

    it('parses operation name modifier with specified methods', () => {
      expect(
        parseOperationNameModifier(
          'post,get /foo,/bar/**:post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ ==> createOne'
        )
      ).toEqual([
        {
          methods: ['get', 'post'],
          operationNameModifierRegex: 'post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+',
          operationNameModifierReplace: 'createOne',
          pathGlobs: '/foo,/bar/**',
        },
      ]);
    });

    it('parses operation name modifier with trailing spaces anywhere', () => {
      expect(
        parseOperationNameModifier(
          ' /foo,/bar/**  : post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+   ==>   createOne '
        )
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: 'post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+',
          operationNameModifierReplace: 'createOne',
          pathGlobs: '/foo,/bar/**',
        },
      ]);

      expect(
        parseOperationNameModifier(
          '  get ,  , post /foo   ,  /bar/**  : post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+   ==>   createOne '
        )
      ).toEqual([
        {
          methods: ['get', 'post'],
          operationNameModifierRegex: 'post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+',
          operationNameModifierReplace: 'createOne',
          pathGlobs: '/foo,/bar/**',
        },
      ]);
    });

    it('parses => separator syntax including methods, colon paths, regex colons, empty replacements, and YAML mixed ==> values without warnings', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(
        parseOperationNameModifier(
          '/foo,/bar/** => post[A-Z]+ => createOne',
          'post /v1/items:query => ^get$ => find',
          'post /v1/items:archive => (?:get|fetch)(.+) => find$1',
          '/** => ^get => ',
          '/baz => ^post =>',
          '/v1/items:search => ^get$ ==> find'
        )
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: 'post[A-Z]+',
          operationNameModifierReplace: 'createOne',
          pathGlobs: '/foo,/bar/**',
        },
        {
          methods: ['post'],
          operationNameModifierRegex: '^get$',
          operationNameModifierReplace: 'find',
          pathGlobs: '/v1/items:query',
        },
        {
          methods: ['post'],
          operationNameModifierRegex: '(?:get|fetch)(.+)',
          operationNameModifierReplace: 'find$1',
          pathGlobs: '/v1/items:archive',
        },
        {
          methods: undefined,
          operationNameModifierRegex: '^get',
          operationNameModifierReplace: '',
          pathGlobs: '/**',
        },
        {
          methods: undefined,
          operationNameModifierRegex: '^post',
          operationNameModifierReplace: '',
          pathGlobs: '/baz',
        },
        {
          methods: undefined,
          operationNameModifierRegex: '^get$',
          operationNameModifierReplace: 'find',
          pathGlobs: '/v1/items:search',
        },
      ]);

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('parses legacy single-colon + ==> syntax including empty replacements without warnings', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(
        parseOperationNameModifier('/**:^get ==> ', '/baz:^post ==>')
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: '^get',
          operationNameModifierReplace: '',
          pathGlobs: '/**',
        },
        {
          methods: undefined,
          operationNameModifierRegex: '^post',
          operationNameModifierReplace: '',
          pathGlobs: '/baz',
        },
      ]);

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('parses legacy multi-colon before ==> by the last colon and warns suggesting =>', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(
        parseOperationNameModifier(
          '/v1/items:query:^get$ ==> find',
          'post /users/{id}:archive:^archive$ ==> archiveUser'
        )
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: '^get$',
          operationNameModifierReplace: 'find',
          pathGlobs: '/v1/items:query',
        },
        {
          methods: ['post'],
          operationNameModifierRegex: '^archive$',
          operationNameModifierReplace: 'archiveUser',
          pathGlobs: '/users/{id}:archive',
        },
      ]);

      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        '--operation-name-modifier'
      );
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Use ' => '");
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        '/v1/items:query => ^get$ => find'
      );
      expect(String(warnSpy.mock.calls[1]?.[0])).toContain(
        'post /users/{id}:archive => ^archive$ => archiveUser'
      );
    });

    it('ignores colons inside regex groups and character classes in legacy ==> syntax without warnings', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(
        parseOperationNameModifier(
          '/**:(?:get|post)Foo ==> bar',
          '/**:[a-z:]+Foo ==> bar'
        )
      ).toEqual([
        {
          methods: undefined,
          operationNameModifierRegex: '(?:get|post)Foo',
          operationNameModifierReplace: 'bar',
          pathGlobs: '/**',
        },
        {
          methods: undefined,
          operationNameModifierRegex: '[a-z:]+Foo',
          operationNameModifierReplace: 'bar',
          pathGlobs: '/**',
        },
      ]);

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('splits legacy ==> syntax on the last top-level colon when both path and regex group contain colons', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(
        parseOperationNameModifier(
          'post /v1/items:query:(?:get|fetch)$ ==> find'
        )
      ).toEqual([
        {
          methods: ['post'],
          operationNameModifierRegex: '(?:get|fetch)$',
          operationNameModifierReplace: 'find',
          pathGlobs: '/v1/items:query',
        },
      ]);

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        '--operation-name-modifier'
      );
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        'post /v1/items:query => (?:get|fetch)$ => find'
      );
    });

    it('throws on invalid formats without emitting warnings', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const invalidEntries = [
        '/** => ^get$',
        '/foo',
        ' => ^get$ => find',
        '/** =>  => find',
        '/** => ^get$ => find => extra',
        '/foo:^get$ => find',
        '/foo:^get$',
        '/foo ==> find',
      ];

      for (const entry of invalidEntries) {
        expect(() => parseOperationNameModifier(entry)).toThrow(
          /Invalid operation name modifier/
        );
      }

      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe('processOperationNameModifierOption(...)', () => {
    it('applies method-scoped modifiers only to matching operations with the same normalized name', () => {
      const sourceServices = getServices({
        ...openAPI,
        paths: {
          '/items': {
            get: {
              operationId: 'getItems',
              responses: { default: { description: 'Successful response' } },
            },
            post: {
              operationId: 'get_items',
              responses: { default: { description: 'Successful response' } },
            },
          },
        },
      });

      expect(sourceServices[0].operations.map(({ name }) => name)).toEqual([
        'getItems',
        'getItems',
      ]);

      const { services, errors } = processOperationNameModifierOption(
        parseOperationNameModifier('post /**:^getItems$ ==> createItems'),
        sourceServices
      );

      expect(errors).toEqual([]);
      expect(
        services[0].operations.map(({ method, path, name }) => ({
          method,
          path,
          name,
        }))
      ).toEqual([
        { method: 'get', path: '/items', name: 'getItems' },
        { method: 'post', path: '/items', name: 'createItems' },
      ]);
    });

    it('applies path-scoped modifiers only to matching operations with the same normalized name', () => {
      const { services, errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/items/archived:^getItems$ ==> getArchivedItems'
        ),
        getServices({
          ...openAPI,
          paths: {
            '/items': {
              get: {
                operationId: 'getItems',
                responses: { default: { description: 'Successful response' } },
              },
            },
            '/items/archived': {
              get: {
                operationId: 'get_items',
                responses: { default: { description: 'Successful response' } },
              },
            },
          },
        })
      );

      expect(errors).toEqual([]);
      expect(
        services[0].operations.map(({ method, path, name }) => ({
          method,
          path,
          name,
        }))
      ).toEqual([
        { method: 'get', path: '/items', name: 'getItems' },
        { method: 'get', path: '/items/archived', name: 'getArchivedItems' },
      ]);
    });

    it('processes operation name modifier with single modifier', () => {
      const { services, errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/entities/{entity_id}/documents:post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ ==> createOne'
        ),
        getServices(openAPI)
      );

      expect(errors).toEqual([]);
      expect(
        services
          .find(({ name }) => name === 'entities')
          ?.operations.map(({ name }) => ({ name }))
      ).toMatchInlineSnapshot(`
        [
          {
            "name": "createOne",
          },
        ]
      `);
    });

    it('processes operation name modifier with regex capture group', () => {
      const { errors, services } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/entities/{entity_id}/documents:post([A-Z][A-Za-z]+sId[A-Z][A-Za-z]+) ==> $1'
        ),
        getServices(openAPI)
      );

      expect(errors).toEqual([]);
      expect(
        services
          .find(({ name }) => name === 'entities')
          ?.operations.map(({ name }) => ({ name }))
      ).toMatchInlineSnapshot(`
        [
          {
            "name": "entitiesIdDocuments",
          },
        ]
      `);
    });

    it('processes operation name modifier with regex capture group with prefix and suffix', () => {
      const { errors, services } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/**:postEntities(.+) ==> create-$1-insecure'
        ),
        getServices(openAPI)
      );

      expect(errors).toEqual([]);
      expect(
        services
          .find(({ name }) => name === 'entities')
          ?.operations.map(({ name }) => ({ name }))
      ).toMatchInlineSnapshot(`
        [
          {
            "name": "createIdDocumentsInsecure",
          },
        ]
      `);
    });

    it('generates errors for multiple modifiers for the same operation', () => {
      const { errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/entities/{entity_id}/documents:post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ ==> createOne',
          '/**:post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ ==> createSingle'
        ),
        getServices(openAPI)
      );

      expect(errors).toMatchInlineSnapshot(`
        [
          {
            "modifiers": [
              {
                "methods": undefined,
                "operationNameModifierRegex": "post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+",
                "operationNameModifierReplace": "createOne",
                "pathGlobs": "/entities/{entity_id}/documents",
              },
              {
                "methods": undefined,
                "operationNameModifierRegex": "post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+",
                "operationNameModifierReplace": "createSingle",
                "pathGlobs": "/**",
              },
            ],
            "originalOperationName": "postEntitiesIdDocuments",
            "replacedOperationName": "createOne",
            "serviceName": "entities",
            "type": "conflictingOperationNameModifier",
          },
        ]
      `);
    });

    it('generates errors for modifiers with overlapping patterns', () => {
      const { errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/approval_policies/{approval_policy_id}:delete[A-Za-z]+sId ==> deleteOne',
          '/approval_policies/{approval_policy_id}:get[A-Za-z]+Id ==> deleteOne'
        ),
        getServices(openAPI)
      );

      expect(errors).toMatchInlineSnapshot(`
        [
          {
            "modifiers": [
              {
                "methods": undefined,
                "operationNameModifierRegex": "get[A-Za-z]+Id",
                "operationNameModifierReplace": "deleteOne",
                "pathGlobs": "/approval_policies/{approval_policy_id}",
              },
            ],
            "originalOperationName": "getApprovalPoliciesId",
            "replacedOperationName": "deleteOne",
            "serviceName": "approvalPolicies",
            "type": "conflictingOperationNameModifier",
          },
          {
            "modifiers": [
              {
                "methods": undefined,
                "operationNameModifierRegex": "delete[A-Za-z]+sId",
                "operationNameModifierReplace": "deleteOne",
                "pathGlobs": "/approval_policies/{approval_policy_id}",
              },
            ],
            "originalOperationName": "deleteApprovalPoliciesId",
            "replacedOperationName": "deleteOne",
            "serviceName": "approvalPolicies",
            "type": "conflictingOperationNameModifier",
          },
        ]
      `);
    });

    it('generates errors for unused modifiers', () => {
      const { errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          // used modifier
          '/approval_policies/{approval_policy_id}:delete[A-Za-z]+sId ==> deleteOne',
          // unused modifier
          '/some/{unused}/modifier:delete[A-Za-z]+sId ==> deleteOne'
        ),
        getServices(openAPI)
      );

      expect(errors).toMatchInlineSnapshot(`
        [
          {
            "modifier": {
              "methods": undefined,
              "operationNameModifierRegex": "delete[A-Za-z]+sId",
              "operationNameModifierReplace": "deleteOne",
              "pathGlobs": "/some/{unused}/modifier",
            },
            "type": "unusedOperationNameModifier",
          },
        ]
      `);
    });

    it('processes operation name modifier with multiple modifiers', () => {
      const { services, errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          '/approval_policies/{approval_policy_id}:delete[A-Za-z]+sId ==> deleteOne',
          '/approval_policies/{approval_policy_id}:get[A-Za-z]+Id ==> findOne'
        ),
        getServices(openAPI)
      );

      expect(errors).toEqual([]);
      expect(
        services
          .find(({ name }) => name === 'approvalPolicies')
          ?.operations.map(({ name }) => ({ name }))
      ).toMatchInlineSnapshot(`
        [
          {
            "name": "findOne",
          },
          {
            "name": "deleteOne",
          },
          {
            "name": "patchApprovalPoliciesId",
          },
        ]
      `);
    });

    it('applies => syntax modifiers end-to-end with colon paths and prefix stripping', () => {
      const { services, errors } = processOperationNameModifierOption(
        parseOperationNameModifier(
          'post /v1/items:query => ^post => ',
          '/v1/items:archive => ^get(.+)$ => fetch$1'
        ),
        getServices({
          ...openAPI,
          paths: {
            '/v1/items:query': {
              post: {
                operationId: 'postQueryItems',
                responses: { default: { description: 'Successful response' } },
              },
            },
            '/v1/items:archive': {
              get: {
                operationId: 'getArchiveStatus',
                responses: { default: { description: 'Successful response' } },
              },
            },
          },
        })
      );

      expect(errors).toEqual([]);
      expect(
        services[0].operations.map(({ method, path, name }) => ({
          method,
          path,
          name,
        }))
      ).toEqual([
        { method: 'post', path: '/v1/items:query', name: 'queryItems' },
        {
          method: 'get',
          path: '/v1/items:archive',
          name: 'fetchArchiveStatus',
        },
      ]);
    });

    it('not processes services if no modifiers', () => {
      const sourceServices = Object.freeze(getServices(openAPI));

      const { services: processedServices, errors } =
        processOperationNameModifierOption([], getServices(openAPI));

      expect(errors).toEqual([]);
      expect(processedServices).toEqual(sourceServices);
    });
  });
});
