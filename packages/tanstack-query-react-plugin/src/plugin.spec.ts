import '@qraft/test-utils/vitestFsMock';
import type { OpenAPISchemaType } from '@openapi-qraft/plugin/lib/open-api/OpenAPISchemaType';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createFileHeader } from '@qraft/cli-utils';
import { beforeAll, describe, expect, test, vi } from 'vitest';

describe('TanStack Query React Client Generation', () => {
  const openAPIDocumentFixturePath = createRequire(process.cwd()).resolve(
    '@openapi-qraft/test-fixtures/openapi.json'
  );
  const rootSecurityOpenAPIDocumentFixturePath = path.resolve(
    process.cwd(),
    '../test-fixtures/root-security-openapi.json'
  );

  describe('--export-openapi-types --explicit-import-extensions --filter-services <blob>', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--explicit-import-extensions',
        '--export-openapi-types',
        '--filter-services',
        '/approval_policies/**,/entities/**,/files/**,!/internal/**',
      ]);
    });

    test('index.ts', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions/index.ts.snapshot.ts'
      );
    });

    test('create-api-client.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/create-api-client.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions/create-api-client.ts.snapshot.ts'
      );
    });

    test('services/ApprovalPoliciesService.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/ApprovalPoliciesService.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions/services/ApprovalPoliciesService.ts.snapshot.ts'
      );
    });

    test('services/FilesService.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/FilesService.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions/services/FilesService.ts.snapshot.ts'
      );
    });

    test('services/index.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/index.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions/services/index.ts.snapshot.ts'
      );
    });
  });

  describe('no "--export-openapi-types"', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('index.ts', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/no-export-openapi-types/index.ts.snapshot.ts'
      );
    });

    test('services/index.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/index.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/no-export-openapi-types/services/index.ts.snapshot.ts'
      );
    });
  });

  describe('--openapi-types-import-path *.d.ts', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('index.ts', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/openapi-types-import-path-d-ts/index.ts.snapshot.ts'
      );
    });
  });

  describe('--openapi-types-import-path *.ts', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--openapi-types-import-path',
        '../../openapi.ts',
      ]);
    });

    test('index.ts', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/openapi-types-import-path-ts/index.ts.snapshot.ts'
      );
    });
  });

  describe('--explicit-import-extensions .ts --openapi-types-import-path ./openapi.d.ts', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--explicit-import-extensions',
        '.ts',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('index.ts', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions-d-ts-imports/index.ts.snapshot.ts'
      );
    });

    test('services/index.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/index.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/explicit-import-extensions-d-ts-imports/services/index.ts.snapshot.ts'
      );
    });
  });

  describe('--operation-predefined-parameters <...patterns> --explicit-import-extensions --openapi-types-import-path ./openapi.d.ts', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--explicit-import-extensions',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--operation-predefined-parameters',
        '/approval_policies/{approval_policy_id}/**:header.x-monite-entity-id',
        '/entities/{entity_id}/documents:header.x-monite-version',
      ]);
    });

    test('create-predefined-parameters-request-fn.ts', async () => {
      expect(
        fs.readFileSync(
          '/mock-fs/create-predefined-parameters-request-fn.ts',
          'utf-8'
        )
      ).toMatchFileSnapshot(
        './__snapshots__/operation-predefined-parameters/create-predefined-parameters-request-fn.ts.snapshot.ts'
      );
    });
  });

  describe('--override-import-type <...patterns> --operation-predefined-parameters <...patterns> --create-api-client-fn <...patterns>', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--operation-predefined-parameters',
        '/approval_policies/{approval_policy_id}/**:header.x-monite-entity-id',
        '/entities/{entity_id}/documents:header.x-monite-version',
        '--override-import-type',
        'createAPIClient',
        '@openapi-qraft/react:CreateAPIQueryClientOptions:../type-overrides/create-query-client-options.js',
        '--override-import-type',
        'create-api-operation-client',
        '@openapi-qraft/react:APIBasicClientServices:../type-overrides/create-query-client-options.js',
        '--override-import-type',
        'services',
        '@openapi-qraft/tanstack-query-react-types:OperationError:../../type-overrides/operation-error.js',
        '@openapi-qraft/tanstack-query-react-types:ServiceOperationUseSuspenseQueryOptions:../../type-overrides/suspense-query.js',
        '@tanstack/react-query:UseSuspenseQueryResult:../../type-overrides/suspense-query.js',
        '@tanstack/react-query:UseInfiniteQueryResult:../../type-overrides/use-infinite-query-result.js',
        '--override-import-type',
        'create-predefined-parameters-request-fn',
        '@openapi-qraft/react:RequestFn:../type-overrides/qraft-predefined-parameters.js',
        '@openapi-qraft/react/qraftPredefinedParametersRequestFn:QraftPredefinedParameterValue:../type-overrides/qraft-predefined-parameters.js',
        '--create-api-client-fn',
        'createApiClient',
        'filename:create-api-client',
        '--create-api-client-fn',
        'createAPIClient',
        '--create-api-client-fn',
        'createAPIOperationClient',
        'callbacks:none',
        'services:all',
        'filename:create-api-operation-client',
      ]);
    });

    test('create-predefined-parameters-request-fn.ts', async () => {
      expect(
        fs.readFileSync(
          '/mock-fs/create-predefined-parameters-request-fn.ts',
          'utf-8'
        )
      ).toMatchFileSnapshot(
        './__snapshots__/override-import-type/create-predefined-parameters-request-fn.ts.snapshot.ts'
      );
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/override-import-type/createAPIClient.ts.snapshot.ts'
      );
    });

    test('create-api-operation-client.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/create-api-operation-client.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/override-import-type/create-api-operation-client.ts.snapshot.ts'
      );
    });

    test('services/ApprovalPoliciesService.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/ApprovalPoliciesService.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/override-import-type/services/ApprovalPoliciesService.ts.snapshot.ts'
      );
    });

    test('services/index.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/index.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/override-import-type/services/index.ts.snapshot.ts'
      );
    });
  });

  describe('--queryable-write-operations', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--queryable-write-operations',
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--explicit-import-extensions',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('generates POST services with an optional `body` in the parameters', async () => {
      const filesService = fs.readFileSync(
        '/mock-fs/services/FilesService.ts',
        'utf-8'
      );

      expect(filesService).not.toContain('@tanstack/query-core');
      const postFilesSection = filesService.slice(
        filesService.indexOf('postFiles: {'),
        filesService.indexOf('schema: PostFilesSchema;')
      );
      expect(postFilesSection).toContain(
        'queryOptions<TData = PostFilesData>('
      );
      expect(postFilesSection).toContain(
        'infiniteQueryOptions<TPageParam extends PostFilesQueryParameters'
      );
      expect(postFilesSection).toContain(
        'queryFilter(filters?: ServiceOperationRegularQueryFilterInput<'
      );
      expect(postFilesSection).toContain(
        'infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<'
      );
      expect(postFilesSection).toContain(
        'ServiceOperationTaggedQueryKey<PostFilesSchema, PostFilesQueryParameters'
      );
      expect(postFilesSection).toContain(
        'ServiceOperationTaggedInfiniteQueryKey<PostFilesSchema, PostFilesQueryParameters'
      );
      expect(postFilesSection).toContain(
        'mutationOptions<TVariables extends PostFilesBody'
      );
      expect(postFilesSection).toContain('mutationFilter<TContext = unknown>(');

      await expect(filesService).toMatchFileSnapshot(
        './__snapshots__/queryable-write-operations/services/FilesService.ts.snapshot.ts'
      );
    });

    test('generates POST services that require a `body` in the parameters', async () => {
      const approvalPoliciesService = fs.readFileSync(
        '/mock-fs/services/ApprovalPoliciesService.ts',
        'utf-8'
      );

      expect(approvalPoliciesService).not.toContain('@tanstack/query-core');
      const patchPolicySection = approvalPoliciesService.slice(
        approvalPoliciesService.indexOf('patchApprovalPoliciesId: {'),
        approvalPoliciesService.indexOf(
          'schema: PatchApprovalPoliciesIdSchema;'
        )
      );
      expect(patchPolicySection).toContain(
        'queryOptions<TData = PatchApprovalPoliciesIdData>('
      );
      expect(patchPolicySection).toContain(
        'infiniteQueryOptions<TPageParam extends PatchApprovalPoliciesIdQueryParameters'
      );
      expect(patchPolicySection).toContain(
        'queryFilter(filters?: ServiceOperationRegularQueryFilterInput<'
      );
      expect(patchPolicySection).toContain(
        'infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<'
      );
      expect(patchPolicySection).toContain(
        'mutationOptions<TVariables extends PatchApprovalPoliciesIdBody'
      );
      expect(patchPolicySection).toContain(
        'mutationFilter<TContext = unknown>('
      );

      await expect(approvalPoliciesService).toMatchFileSnapshot(
        './__snapshots__/queryable-write-operations/services/ApprovalPoliciesService.ts.snapshot.ts'
      );
    });
  });

  describe('--operation-parameters-type-wrapper', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--export-openapi-types',
        '--explicit-import-extensions',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--operation-parameters-type-wrapper',
        'get /files/**',
        'type:ParametersWrapper',
        'import:../../type-overrides/parameters-wrapper.js',
        '--operation-parameters-type-wrapper',
        'delete /approval_policies/{approval_policy_id}',
        'type:ParametersWrapper',
        'import:../../type-overrides/parameters-wrapper.js',
      ]);
    });

    test('services/FilesService.ts with ParametersWrapper for get /files/**', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/FilesService.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/operation-parameters-type-wrapper/services/FilesService.ts.snapshot.ts'
      );
    });

    test('services/ApprovalPoliciesService.ts with ParametersWrapper for delete operation', async () => {
      expect(
        fs.readFileSync('/mock-fs/services/ApprovalPoliciesService.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/operation-parameters-type-wrapper/services/ApprovalPoliciesService.ts.snapshot.ts'
      );
    });
  });

  describe('root-level security inheritance with --root-security', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        rootSecurityOpenAPIDocumentFixturePath,
        '--root-security',
        '--clean',
        '-o',
        '/mock-fs/root-security-inheritance-output',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('emits inherited root-level security into generated service schemas with the flag', () => {
      expect(
        fs.readFileSync(
          '/mock-fs/root-security-inheritance-output/services/AccountsService.ts',
          'utf-8'
        )
      ).toMatchFileSnapshot(
        './__snapshots__/root-level-security-inheritance/services/AccountsService.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn creates multiple clients', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        '--create-api-client-fn',
        'createAPIOperationClient',
        'callbacks:useQuery,useMutation',
        'services:none',
        'filename:create-api-operation-client',
      ]);
    });

    test('create-api-operation-client.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/create-api-operation-client.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/multiple-clients-create-api-operation-client.ts.snapshot.ts'
      );
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/multiple-clients-createAPIClient.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn with specific callbacks and custom filename', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIOperationClient',
        'callbacks:useQuery,useMutation',
        'filename:create-api-operation-client',
      ]);
    });

    test('create-api-operation-client.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/create-api-operation-client.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/specific-hooks-create-api-operation-client.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn with options and filter callbacks', () => {
    test('supports callbacks:queryOptions,mutationOptions,queryFilter and full options/filter callback list', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/options-filter-callbacks',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--tanstack-query-version',
        '5.80.0',
        '--create-api-client-fn',
        'createAPIClient',
        'callbacks:queryOptions,mutationOptions,queryFilter',
        '--create-api-client-fn',
        'createFullOptionsClient',
        'callbacks:queryOptions,infiniteQueryOptions,mutationOptions,queryFilter,infiniteQueryFilter,mutationFilter',
      ]);

      const subsetClient = fs.readFileSync(
        '/mock-fs/options-filter-callbacks/createAPIClient.ts',
        'utf-8'
      );
      expect(subsetClient).toContain(
        'import { queryOptions, mutationOptions, queryFilter } from "@openapi-qraft/react/callbacks/index";'
      );
      expect(subsetClient).toContain(
        [
          'const defaultCallbacks = {',
          '    queryOptions,',
          '    mutationOptions,',
          '    queryFilter',
          '} as const;',
        ].join('\n')
      );

      const fullClient = fs.readFileSync(
        '/mock-fs/options-filter-callbacks/createFullOptionsClient.ts',
        'utf-8'
      );
      expect(fullClient).toContain(
        'import { queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter } from "@openapi-qraft/react/callbacks/index";'
      );
      expect(fullClient).toContain(
        [
          'const defaultCallbacks = {',
          '    queryOptions,',
          '    infiniteQueryOptions,',
          '    mutationOptions,',
          '    queryFilter,',
          '    infiniteQueryFilter,',
          '    mutationFilter',
          '} as const;',
        ].join('\n')
      );
    });
  });

  describe('--create-api-client-fn with "all" value', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        'callbacks:all',
        'services:all',
      ]);
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/all-createAPIClient.ts.snapshot.ts'
      );
    });

    test('filters query and infiniteQuery out of callbacks:all when --tanstack-query-version is below 5.108.1', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');

      const commandLegacy = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(commandLegacy);

      await commandLegacy.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/callbacks-all-legacy',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--tanstack-query-version',
        '5.80.0',
      ]);

      const legacyClient = fs.readFileSync(
        '/mock-fs/callbacks-all-legacy/create-api-client.ts',
        'utf-8'
      );
      expect(legacyClient).not.toContain('import * as allCallbacks');
      const legacyCallbacksBlock = legacyClient.match(
        /const allCallbacks = \{([\s\S]*?)\} as const;/
      )?.[1];
      expect(legacyCallbacksBlock).toBeDefined();
      expect(legacyCallbacksBlock).not.toMatch(/\bquery\b/);
      expect(legacyCallbacksBlock).not.toMatch(/\binfiniteQuery\b/);
      expect(legacyCallbacksBlock).toMatch(/\buseQuery\b/);

      const commandModern = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(commandModern);

      await commandModern.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/callbacks-all-modern',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--tanstack-query-version',
        '5.108.1',
      ]);

      const modernClient = fs.readFileSync(
        '/mock-fs/callbacks-all-modern/create-api-client.ts',
        'utf-8'
      );
      expect(modernClient).not.toContain('import * as allCallbacks');
      expect(modernClient).toContain('const allCallbacks = {');
      expect(modernClient).toContain('    query,');
      expect(modernClient).toContain('    infiniteQuery,');
    });

    test('prunes callbacks filtered out by --filter-callbacks from generated create-api-client.ts', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');

      const commandGlobalFilter = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(commandGlobalFilter);

      await commandGlobalFilter.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/callbacks-all-filtered-global',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--filter-callbacks',
        'queryOptions,mutationOptions',
      ]);

      const globalFilteredClient = fs.readFileSync(
        '/mock-fs/callbacks-all-filtered-global/create-api-client.ts',
        'utf-8'
      );
      expect(globalFilteredClient).toContain(
        'import { mutationOptions, queryOptions } from "@openapi-qraft/react/callbacks/index";'
      );
      expect(globalFilteredClient).toContain(
        [
          'const allCallbacks = {',
          '    mutationOptions,',
          '    queryOptions',
          '} as const;',
        ].join('\n')
      );
      expect(globalFilteredClient).not.toContain('useQuery');
      expect(globalFilteredClient).not.toContain('useMutation');

      const commandPerOpFilter = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(commandPerOpFilter);

      await commandPerOpFilter.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/callbacks-all-filtered-per-op',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--filter-callbacks',
        'none',
        'get /files/** => queryOptions,queryFilter',
        'post /files/** => mutationOptions',
        '--create-api-client-fn',
        'createAPIClient',
        'callbacks:queryOptions',
        'services:all',
      ]);

      const perOpFilteredClient = fs.readFileSync(
        '/mock-fs/callbacks-all-filtered-per-op/createAPIClient.ts',
        'utf-8'
      );
      expect(perOpFilteredClient).toContain(
        'import type { mutationOptions, queryFilter } from "@openapi-qraft/react/callbacks/index";'
      );
      expect(perOpFilteredClient).toContain(
        'import { queryOptions } from "@openapi-qraft/react/callbacks/index";'
      );
      expect(perOpFilteredClient).toContain(
        [
          'type AllCallbacks = {',
          '    mutationOptions: typeof mutationOptions;',
          '    queryFilter: typeof queryFilter;',
          '    queryOptions: typeof queryOptions;',
          '};',
        ].join('\n')
      );
      expect(perOpFilteredClient).not.toContain('useQuery');

      const commandNoneFilter = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(commandNoneFilter);

      await commandNoneFilter.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/callbacks-all-filtered-none',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        '--filter-callbacks',
        'none',
      ]);

      const noneFilteredClient = fs.readFileSync(
        '/mock-fs/callbacks-all-filtered-none/create-api-client.ts',
        'utf-8'
      );
      expect(noneFilteredClient).not.toContain(
        '@openapi-qraft/react/callbacks/index'
      );
      expect(noneFilteredClient).toContain('const allCallbacks = {} as const;');
    });
  });

  describe('--create-api-client-fn with "none" value', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        'callbacks:none',
        'services:none',
      ]);
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/none-createAPIClient.ts.snapshot.ts'
      );
    });
  });

  describe('default behavior (no --create-api-client-fn option)', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
      ]);
    });

    test('create-api-client.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/create-api-client.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/default-create-api-client.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn with context option', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        'callbacks:useQuery,useMutation',
        'context:APIClientContext',
      ]);
    });

    test('APIClientContext.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/APIClientContext.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/context-APIClientContext.ts.snapshot.ts'
      );
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/context-createAPIClient.ts.snapshot.ts'
      );
    });

    test('index.ts exports context', async () => {
      expect(fs.readFileSync('/mock-fs/index.ts', 'utf-8')).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/context-index.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn with context option (none services, none callbacks)', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        'services:none',
        'callbacks:none',
        'context:APIClientContext',
      ]);
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/context-none-createAPIClient.ts.snapshot.ts'
      );
    });
  });

  describe('--create-api-client-fn with context option (all services, all callbacks)', () => {
    beforeAll(async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--create-api-client-fn',
        'createAPIClient',
        'services:all',
        'callbacks:all',
        'context:APIClientContext',
      ]);
    });

    test('createAPIClient.ts', async () => {
      expect(
        fs.readFileSync('/mock-fs/createAPIClient.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/create-api-client-fn/context-all-createAPIClient.ts.snapshot.ts'
      );
    });
  });

  describe('--tanstack-query-version and --tanstack-query-deprecations', () => {
    test('omits query/infiniteQuery and deprecation tags when --tanstack-query-version is 5.80.0', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/tq-5-80',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--explicit-import-extensions',
        '--tanstack-query-version',
        '5.80.0',
        '--filter-services',
        '/files/**',
      ]);

      const filesService = fs.readFileSync(
        '/mock-fs/tq-5-80/services/FilesService.ts',
        'utf-8'
      );

      expect(filesService).not.toContain('imperative-query');
      expect(filesService).not.toContain('query<');
      expect(filesService).not.toContain('infiniteQuery<');
      expect(filesService).not.toContain('Use `query(...)` instead');
      expect(filesService).not.toContain('Use `infiniteQuery(...)` instead');
      expect(filesService).toContain('fetchQuery(');
      expect(filesService).toContain('`fetchQuery(...)` documentation');
      expect(filesService).toContain('@example Fetch query without parameters');
      expect(filesService).toContain('@example Fetch Infinite Query');
    });

    test('generates query/infiniteQuery without deprecation tags when --tanstack-query-deprecations is false', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/tq-no-deprecations',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--tanstack-query-version',
        '5.108.1',
        '--tanstack-query-deprecations',
        'false',
        '--filter-services',
        '/files/**',
      ]);

      const serviceCode = fs.readFileSync(
        '/mock-fs/tq-no-deprecations/services/FilesService.ts',
        'utf-8'
      );

      expect(serviceCode).toContain(
        'from "@openapi-qraft/tanstack-query-react-types/imperative-query"'
      );
      expect(serviceCode).toContain('query<TData = GetFileListData>(');
      expect(serviceCode).toContain('infiniteQuery<TPageParam extends');
      expect(serviceCode).not.toContain('Use `query(...)` instead');
      expect(serviceCode).not.toContain('Use `infiniteQuery(...)` instead');
      // OpenAPI operation-level @deprecated on getFileList is preserved.
      expect(serviceCode).toContain('@deprecated');
    });

    test('merges @deprecated cleanly when both operation and TanStack Query method are deprecated', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/tq-merged-deprecations',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--tanstack-query-version',
        '5.108.1',
        '--tanstack-query-deprecations',
        'true',
        '--filter-services',
        '/files/**',
      ]);

      const serviceCode = fs.readFileSync(
        '/mock-fs/tq-merged-deprecations/services/FilesService.ts',
        'utf-8'
      );

      // getFileList in openapi.json has deprecated: true, whereas getFiles is not deprecated.
      expect(serviceCode).toContain(
        '@deprecated This operation is deprecated. Use `query(...)` instead.'
      );
      expect(serviceCode).toContain('@deprecated Use `query(...)` instead.');

      const getFileListSection = serviceCode.slice(
        serviceCode.indexOf('getFileList: {'),
        serviceCode.indexOf('schema: GetFileListSchema;')
      );
      const fetchQueryIndex = getFileListSection.indexOf('fetchQuery(options:');
      const fetchQueryComment = getFileListSection.slice(
        getFileListSection.lastIndexOf('/**', fetchQueryIndex),
        fetchQueryIndex
      );
      expect(fetchQueryComment.match(/@deprecated/g)).toHaveLength(1);
      expect(fetchQueryComment).toContain('@see');
      expect(fetchQueryComment).toContain(
        '@example Fetch query without parameters'
      );
    });

    test('auto-detects @tanstack/react-query 5.80.0 from outputDir package.json', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      fs.mkdirSync('/mock-fs/legacy-project/src/api', { recursive: true });
      fs.writeFileSync(
        '/mock-fs/legacy-project/package.json',
        JSON.stringify({
          name: 'legacy-project',
          dependencies: {
            '@tanstack/react-query': '5.80.0',
          },
        })
      );

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/legacy-project/src/api',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--filter-services',
        '/files/**',
      ]);

      const filesService = fs.readFileSync(
        '/mock-fs/legacy-project/src/api/services/FilesService.ts',
        'utf-8'
      );

      expect(filesService).not.toContain('imperative-query');
      expect(filesService).not.toContain('query<');
      expect(filesService).not.toContain('infiniteQuery<');
    });

    test('throws when --tanstack-query-deprecations true is used with version < 5.108.1', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await expect(
        command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/tq-err-dep',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--tanstack-query-version',
          '5.80.0',
          '--tanstack-query-deprecations',
          'true',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_UNSUPPORTED_TANSTACK_QUERY_DEPRECATIONS',
      });
    });

    test('throws when query or infiniteQuery callback is requested with version < 5.108.1 regardless of flag order', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await expect(
        command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/tq-err-cb',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--create-api-client-fn',
          'createAPIClient',
          'callbacks:query,infiniteQuery',
          '--tanstack-query-version',
          '5.80.0',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_UNSUPPORTED_CALLBACK',
      });
    });

    test('throws on invalid --tanstack-query-version', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await expect(
        command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/tq-err-ver',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--tanstack-query-version',
          'invalid-version',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_TANSTACK_QUERY_VERSION',
      });
    });
  });

  describe('--service-object-exports', () => {
    test('marks aggregating service exports as @deprecated by default and when explicitly set to deprecated', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');

      for (const [outputSuffix, extraArgs] of [
        ['default', []],
        ['deprecated', ['--service-object-exports', 'deprecated']],
      ] as const) {
        const command = new QraftCommand(undefined, {
          defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
        });
        plugin.setupCommand(command);

        const outputDir = `/mock-fs/service-object-exports-${outputSuffix}`;
        await command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '--clean',
          '-o',
          outputDir,
          '--openapi-types-import-path',
          '../../openapi.js',
          '--explicit-import-extensions',
          ...extraArgs,
          '--filter-services',
          '/files/**',
        ]);

        const filesService = fs.readFileSync(
          `${outputDir}/services/FilesService.ts`,
          'utf-8'
        );
        const servicesIndex = fs.readFileSync(
          `${outputDir}/services/index.ts`,
          'utf-8'
        );
        const rootIndex = fs.readFileSync(`${outputDir}/index.ts`, 'utf-8');

        expect(filesService).toContain(
          [
            '/** @deprecated Import individual operations directly from this module instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */',
            'export const filesService = {',
          ].join('\n')
        );
        expect(servicesIndex).not.toContain('filesService');
        expect(servicesIndex).toContain(
          'import { type FilesService, getFiles as files_getFiles, postFiles as files_postFiles, deleteFiles as files_deleteFiles, trashFiles as files_trashFiles, getFileList as files_getFileList } from "./FilesService.js";'
        );
        expect(servicesIndex).toContain(
          [
            '/** @deprecated Use `typeof services` or import individual service interfaces directly instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */',
            'export type Services = {',
          ].join('\n')
        );
        expect(rootIndex).toContain(
          'export type { Services } from "./services/index.js";'
        );
      }
    });

    test('emits aggregating service exports without @deprecated JSDoc when --service-object-exports is set to true or passed without a value', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');

      for (const [outputSuffix, extraArgs] of [
        ['true', ['--service-object-exports', 'true']],
        ['bare', ['--service-object-exports']],
      ] as const) {
        const command = new QraftCommand(undefined, {
          defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
        });
        plugin.setupCommand(command);

        const outputDir = `/mock-fs/service-object-exports-${outputSuffix}`;
        await command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '--clean',
          '-o',
          outputDir,
          '--openapi-types-import-path',
          '../../openapi.js',
          '--explicit-import-extensions',
          ...extraArgs,
          '--filter-services',
          '/files/**',
        ]);

        const filesService = fs.readFileSync(
          `${outputDir}/services/FilesService.ts`,
          'utf-8'
        );
        const servicesIndex = fs.readFileSync(
          `${outputDir}/services/index.ts`,
          'utf-8'
        );
        const rootIndex = fs.readFileSync(`${outputDir}/index.ts`, 'utf-8');

        expect(filesService).toContain('export const filesService = {');
        expect(filesService).not.toContain(
          '@deprecated Import individual operations directly from this module instead.'
        );
        expect(servicesIndex).toContain(
          'import { type FilesService, getFiles as files_getFiles, postFiles as files_postFiles, deleteFiles as files_deleteFiles, trashFiles as files_trashFiles, getFileList as files_getFileList } from "./FilesService.js";'
        );
        expect(servicesIndex).toContain(
          'export type Services = {\n    files: FilesService;\n};'
        );
        expect(servicesIndex).not.toContain('@deprecated');
        expect(rootIndex).toContain(
          'export type { Services } from "./services/index.js";'
        );
      }
    });

    test('omits aggregating service exports when --service-object-exports is false while preserving types and client files', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        '/mock-fs/service-object-exports-false',
        '--openapi-types-import-path',
        '../../openapi.js',
        '--explicit-import-extensions',
        '--service-object-exports',
        'false',
        '--filter-services',
        '/files/**',
      ]);

      const filesService = fs.readFileSync(
        '/mock-fs/service-object-exports-false/services/FilesService.ts',
        'utf-8'
      );
      const servicesIndex = fs.readFileSync(
        '/mock-fs/service-object-exports-false/services/index.ts',
        'utf-8'
      );
      const rootIndex = fs.readFileSync(
        '/mock-fs/service-object-exports-false/index.ts',
        'utf-8'
      );
      const createApiClient = fs.readFileSync(
        '/mock-fs/service-object-exports-false/create-api-client.ts',
        'utf-8'
      );

      expect(filesService).not.toContain('export const filesService');
      expect(filesService).toContain('export interface FilesService {');
      expect(filesService).toContain('export const getFiles =');
      expect(filesService).toContain('export const postFiles =');
      expect(filesService).toContain('export const deleteFiles =');
      expect(filesService).toContain('export const trashFiles =');
      expect(filesService).toContain('export const getFileList =');

      expect(servicesIndex).not.toContain('filesService');
      expect(servicesIndex).not.toContain('type FilesService');
      expect(servicesIndex).not.toContain('export type Services');
      expect(servicesIndex).toContain('getFiles as files_getFiles');
      expect(rootIndex).toContain(
        'export { services } from "./services/index.js";'
      );
      expect(rootIndex).not.toContain('export type { Services }');
      expect(createApiClient).toContain(
        'import { services } from "./services/index.js";'
      );
      await expect(servicesIndex).toMatchFileSnapshot(
        './__snapshots__/service-object-exports-false/services/index.ts.snapshot.ts'
      );
    });

    test('rejects invalid values for --service-object-exports', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      command.configureOutput({ writeOut: () => {}, writeErr: () => {} });
      plugin.setupCommand(command);

      await expect(
        command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/service-object-exports-invalid',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--service-object-exports',
          'invalid',
        ])
      ).rejects.toThrow(/Allowed choices are deprecated, true, false/i);
    });
  });

  describe('strict boolean options', () => {
    test('accepts bare boolean flags as true while rejecting invalid values', async () => {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');

      const bareCommand = new QraftCommand();
      plugin.setupCommand(bareCommand);
      bareCommand.parse(
        [
          'dummy-node',
          'dummy-qraft-bin',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--export-openapi-types',
          '--queryable-write-operations',
          '--tanstack-query-deprecations',
        ],
        { from: 'node' }
      );

      expect(bareCommand.opts()).toMatchObject({
        exportOpenapiTypes: true,
        queryableWriteOperations: true,
        tanstackQueryDeprecations: true,
      });

      const explicitCommand = new QraftCommand();
      plugin.setupCommand(explicitCommand);
      explicitCommand.parse(
        [
          'dummy-node',
          'dummy-qraft-bin',
          '--openapi-types-import-path',
          '../../openapi.js',
          '--export-openapi-types',
          'FALSE',
          '--queryable-write-operations',
          'True',
          '--tanstack-query-deprecations',
          'false',
        ],
        { from: 'node' }
      );

      expect(explicitCommand.opts()).toMatchObject({
        exportOpenapiTypes: false,
        queryableWriteOperations: true,
        tanstackQueryDeprecations: false,
      });

      for (const [flag, invalidValue] of [
        ['--export-openapi-types', 'yes'],
        ['--queryable-write-operations', 'schema.json'],
        ['--tanstack-query-deprecations', 'maybe'],
      ] as const) {
        const invalidCommand = new QraftCommand();
        invalidCommand.configureOutput({
          writeOut: () => {},
          writeErr: () => {},
        });
        plugin.setupCommand(invalidCommand);

        expect(() =>
          invalidCommand.parse(
            [
              'dummy-node',
              'dummy-qraft-bin',
              '--openapi-types-import-path',
              '../../openapi.js',
              flag,
              invalidValue,
            ],
            { from: 'node' }
          )
        ).toThrow(`Expected "true" or "false", received "${invalidValue}".`);
      }
    });
  });

  describe('--create-api-client-options-fn and optionsFn validation', () => {
    async function runPluginCommand(extraArgs: string[]) {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '-o',
        '/mock-fs/options-fn-tests',
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        ...extraArgs,
      ]);

      return command;
    }

    async function parseAndNormalize(extraArgs: string[]) {
      const { normalizeAndValidateClientOptions } =
        await import('./lib/createApiClientOptionsFn.js');
      const command = await runPluginCommand(extraArgs);
      return {
        command,
        normalized: normalizeAndValidateClientOptions({
          createApiClientFn: command.opts().createApiClientFn,
          createApiClientOptionsFn: command.opts().createApiClientOptionsFn,
        }),
      };
    }

    test('parses bare shorthand with default name, filename, and all brands', async () => {
      const {
        parseCreateApiClientOptionsFn,
        normalizeAndValidateClientOptions,
      } = await import('./lib/createApiClientOptionsFn.js');

      const { command, normalized } = await parseAndNormalize([
        '--create-api-client-options-fn',
      ]);

      expect(command.opts().createApiClientOptionsFn).toEqual([
        ['createAPIClientOptions', { filename: ['create-api-client-options'] }],
      ]);

      expect(normalized.createApiClientOptionsFn).toEqual([
        [
          'createAPIClientOptions',
          {
            filename: 'create-api-client-options',
            brand: ['requestFn', 'baseUrl', 'queryClient'],
          },
        ],
      ]);
      expect(normalized.createApiClientFn).toEqual([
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

      // Sub-option-only shorthand without functionName uses bare defaults unless overridden.
      let subOptionOnly = parseCreateApiClientOptionsFn(
        'brand:requestFn,baseUrl',
        undefined
      );
      expect(
        normalizeAndValidateClientOptions({
          createApiClientFn: [
            ['createAPIClient', { filename: ['create-api-client'] }],
          ],
          createApiClientOptionsFn: subOptionOnly,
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

      subOptionOnly = parseCreateApiClientOptionsFn(
        'filename:custom-opts',
        undefined
      );
      subOptionOnly = parseCreateApiClientOptionsFn(
        'brand:queryClient',
        subOptionOnly
      );
      expect(
        normalizeAndValidateClientOptions({
          createApiClientFn: [
            ['createAPIClient', { filename: ['create-api-client'] }],
          ],
          createApiClientOptionsFn: subOptionOnly,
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

    test('parses named shorthand and explicit createAPIClientOptions with functionName as default filename', async () => {
      const { normalized: named } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createBrandedOptions',
      ]);

      expect(named.createApiClientOptionsFn).toEqual([
        [
          'createBrandedOptions',
          {
            filename: 'createBrandedOptions',
            brand: ['requestFn', 'baseUrl', 'queryClient'],
          },
        ],
      ]);

      // Explicit functionName "createAPIClientOptions" defaults filename to "createAPIClientOptions".
      const { normalized: explicitDefaultName } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createAPIClientOptions',
      ]);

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

    test('parses custom filename, brand subsets, brand:all, and brand deduplication', async () => {
      const { normalized } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createPrimaryOptions',
        'filename:primary-options',
        'brand:requestFn,baseUrl,requestFn',
        '--create-api-client-options-fn',
        'createFullOptions',
        'brand:all',
        '--create-api-client-fn',
        'createPrimaryClient',
        'optionsFn:createPrimaryOptions',
        '--create-api-client-fn',
        'createSecondaryClient',
        'optionsFn:createFullOptions',
        '--create-api-client-fn',
        'createUnbrandedClient',
        'optionsFn:none',
      ]);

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

    test('auto-wires a single options function to all clients unless optionsFn:none is set', async () => {
      const { normalized } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createSharedOptions',
        '--create-api-client-fn',
        'createAutoClientA',
        '--create-api-client-fn',
        'createAutoClientB',
        'optionsFn:createSharedOptions',
        '--create-api-client-fn',
        'createOptOutClient',
        'optionsFn:none',
      ]);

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

    test('supports bare shorthand combined with named options functions in both orders', async () => {
      const { normalized: bareFirst } = await parseAndNormalize([
        '--create-api-client-options-fn',
        '--create-api-client-options-fn',
        'createAdminOptions',
        '--create-api-client-fn',
        'createPublicClient',
        'optionsFn:createAPIClientOptions',
        '--create-api-client-fn',
        'createAdminClient',
        'optionsFn:createAdminOptions',
      ]);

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

      const { normalized: bareSecond } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createAdminOptions',
        '--create-api-client-options-fn',
        '--create-api-client-fn',
        'createPublicClient',
        'optionsFn:createAPIClientOptions',
        '--create-api-client-fn',
        'createAdminClient',
        'optionsFn:createAdminOptions',
      ]);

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

    test('integrates with parseConfigToArgs for Redocly YAML boolean, shorthand, and nested map forms', async () => {
      const { parseConfigToArgs } =
        await import('@qraft/plugin/lib/parseConfigToArgs');

      const trueArgs = parseConfigToArgs({
        'create-api-client-options-fn': true,
      });
      const { normalized: trueNormalized } = await parseAndNormalize(trueArgs);
      expect(trueNormalized.createApiClientOptionsFn).toEqual([
        [
          'createAPIClientOptions',
          {
            filename: 'create-api-client-options',
            brand: ['requestFn', 'baseUrl', 'queryClient'],
          },
        ],
      ]);

      const falseArgs = parseConfigToArgs({
        'create-api-client-options-fn': false,
      });
      const falseCommand = await runPluginCommand(falseArgs);
      expect(falseCommand.opts().createApiClientOptionsFn).toBeUndefined();

      const nestedArgs = parseConfigToArgs({
        'create-api-client-options-fn': {
          createBrandedOptions: {
            filename: 'branded-options',
            brand: ['requestFn', 'baseUrl'],
          },
          createDefaultMapOptions: {},
        },
        'create-api-client-fn': {
          createClientA: {
            optionsFn: 'createBrandedOptions',
          },
          createClientB: {
            optionsFn: 'none',
          },
        },
      });
      const { normalized: normalizedNested } =
        await parseAndNormalize(nestedArgs);

      expect(normalizedNested.createApiClientOptionsFn).toEqual([
        [
          'createBrandedOptions',
          {
            filename: 'branded-options',
            brand: ['requestFn', 'baseUrl'],
          },
        ],
        [
          'createDefaultMapOptions',
          {
            filename: 'createDefaultMapOptions',
            brand: ['requestFn', 'baseUrl', 'queryClient'],
          },
        ],
      ]);
      expect(normalizedNested.createApiClientFn).toEqual([
        [
          'createClientA',
          {
            services: ['all'],
            callbacks: ['all'],
            filename: ['createClientA'],
            context: undefined,
            optionsFn: 'createBrandedOptions',
          },
        ],
        [
          'createClientB',
          {
            services: ['all'],
            callbacks: ['all'],
            filename: ['createClientB'],
            context: undefined,
          },
        ],
      ]);

      const emptyBrandArgs = parseConfigToArgs({
        'create-api-client-options-fn': {
          createBadOptions: {
            brand: [],
          },
        },
      });
      await expect(runPluginCommand(emptyBrandArgs)).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Invalid empty 'brand' sub-option/),
      });
    });

    test('allows multiple clients sharing the same context when resolved optionsFn matches', async () => {
      const { normalized } = await parseAndNormalize([
        '--create-api-client-options-fn',
        'createSharedOptions',
        '--create-api-client-fn',
        'createClientA',
        'context:SharedAPIClientContext',
        '--create-api-client-fn',
        'createClientB',
        'context:SharedAPIClientContext',
        'optionsFn:createSharedOptions',
      ]);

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

    test('allows optionsFn:none when no options functions are configured', async () => {
      const { normalized } = await parseAndNormalize([
        '--create-api-client-fn',
        'createAPIClient',
        'optionsFn:none',
      ]);

      expect(normalized.createApiClientOptionsFn).toEqual([]);
      expect(normalized.createApiClientFn[0][1]).not.toHaveProperty(
        'optionsFn'
      );
    });

    test('throws ERR_AMBIGUOUS_OPTIONS_FN when 2+ options functions exist and default or custom client omits optionsFn', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          '--create-api-client-options-fn',
          'createOptionsB',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_AMBIGUOUS_OPTIONS_FN',
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          '--create-api-client-options-fn',
          'createOptionsB',
          '--create-api-client-fn',
          'createClientA',
          'optionsFn:createOptionsA',
          '--create-api-client-fn',
          'createClientB',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_AMBIGUOUS_OPTIONS_FN',
      });
    });

    test('throws ERR_UNKNOWN_OPTIONS_FN, ERR_INVALID_OPTIONS_FN, and ERR_MULTIPLE_OPTIONS_FN', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:missingOptionsFn',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_UNKNOWN_OPTIONS_FN',
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:createOptionsB',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_UNKNOWN_OPTIONS_FN',
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide an options function name/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:one,two',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide only one optionsFn/),
      });
    });

    test('throws ERR_DUPLICATE_OPTIONS_FN_NAME for duplicate options function names', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createSharedOptions',
          '--create-api-client-options-fn',
          'createSharedOptions',
          'filename:other-file',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_OPTIONS_FN_NAME',
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          '--create-api-client-options-fn',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_OPTIONS_FN_NAME',
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          '--create-api-client-options-fn',
          'createAPIClientOptions',
          'filename:custom-options-file',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_OPTIONS_FN_NAME',
      });
    });

    test('throws ERR_DUPLICATE_FILENAME across options, client, and context files', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:shared-name',
          '--create-api-client-options-fn',
          'createOptionsB',
          'filename:shared-name',
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:none',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Collision with default client filename ("create-api-client").
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:create-api-client',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Collision with custom client filename.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:createCustomClient',
          '--create-api-client-fn',
          'createCustomClient',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Collision between options filename and context filename.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:SharedContext',
          '--create-api-client-fn',
          'createCustomClient',
          'context:SharedContext',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Collision between client filename and context filename.
      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createCustomClient',
          'filename:SharedContext',
          'context:SharedContext',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Collision between two client filenames.
      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createClientA',
          'filename:shared-client',
          '--create-api-client-fn',
          'createClientB',
          'filename:shared-client',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });
    });

    test('throws ERR_CONFLICTING_CONTEXT_OPTIONS_FN when shared context has different resolved optionsFn', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          '--create-api-client-options-fn',
          'createOptionsB',
          '--create-api-client-fn',
          'createClientA',
          'context:SharedContext',
          'optionsFn:createOptionsA',
          '--create-api-client-fn',
          'createClientB',
          'context:SharedContext',
          'optionsFn:createOptionsB',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_CONFLICTING_CONTEXT_OPTIONS_FN',
      });

      // Auto-wired vs explicit optionsFn:none for the same context.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          '--create-api-client-fn',
          'createClientA',
          'context:SharedContext',
          '--create-api-client-fn',
          'createClientB',
          'context:SharedContext',
          'optionsFn:none',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_CONFLICTING_CONTEXT_OPTIONS_FN',
      });
    });

    test('throws ERR_INVALID_BRAND_OPTION for unknown, empty, or none brand values', async () => {
      for (const badBrand of [
        'brand:unknownProp',
        'brand:none',
        'brand:',
        'brand:,',
        'brand:requestFn,invalid',
      ]) {
        await expect(
          runPluginCommand([
            '--create-api-client-options-fn',
            'createOptionsA',
            badBrand,
          ])
        ).rejects.toMatchObject({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(
            /Invalid (empty 'brand'|brand property)/
          ),
        });
      }
    });

    test('throws ERR_INVALID_OPTIONS_FN_NAME and ERR_INVALID_CLIENT_FN_NAME for invalid JS identifiers or reserved words', async () => {
      for (const badName of [
        '123bad',
        'create-options',
        'class',
        'default',
        'false',
        'eval',
        'arguments',
        'none',
      ]) {
        await expect(
          runPluginCommand(['--create-api-client-options-fn', badName])
        ).rejects.toMatchObject({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(
            /Invalid function name .* for --create-api-client-options-fn/
          ),
        });
      }

      for (const badClientName of [
        '123badClient',
        'create-client',
        'class',
        'eval',
        'arguments',
      ]) {
        await expect(
          runPluginCommand(['--create-api-client-fn', badClientName])
        ).rejects.toMatchObject({
          code: 'commander.invalidArgument',
          message: expect.stringMatching(
            /Invalid function name .* for --create-api-client-fn/
          ),
        });
      }
    });

    test('throws ERR_DUPLICATE_FILENAME for case-insensitive filename collisions and ERR_RESERVED_FILENAME for reserved options filenames', async () => {
      // Case-insensitive collision between two options files.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createFoo',
          '--create-api-client-options-fn',
          'CreateFoo',
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:none',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Case-insensitive collision between options filename and client filename.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:Create-API-Client',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      // Reserved filenames for options helper files (case-insensitive).
      for (const reservedFilename of [
        'index',
        'INDEX',
        'services',
        'SERVICES',
        'services/custom-options',
        'Services/CustomOptions',
      ]) {
        await expect(
          runPluginCommand([
            '--create-api-client-options-fn',
            'createOptionsA',
            `filename:${reservedFilename}`,
          ])
        ).rejects.toMatchObject({
          code: 'ERR_RESERVED_FILENAME',
        });
      }
    });

    test('throws ERR_DUPLICATE_EXPORT_SYMBOL for index.ts symbol collisions', async () => {
      // Options function name collides with client function name (distinct filenames).
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createAPIClient',
          'filename:custom-options-file',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });

      // Options function name collides with context name (distinct filenames).
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'SharedContext',
          'filename:custom-options-file',
          '--create-api-client-fn',
          'createCustomClient',
          'context:SharedContext',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });

      // Options function name collides with reserved index.ts exports (services, Services).
      for (const reservedSymbol of ['services', 'Services']) {
        await expect(
          runPluginCommand([
            '--create-api-client-options-fn',
            reservedSymbol,
            'filename:custom-options-file',
          ])
        ).rejects.toMatchObject({
          code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
        });
      }

      // Generated branded interface names collide across options helpers differing only by leading case.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createFoo',
          'filename:foo-lower',
          '--create-api-client-options-fn',
          'CreateFoo',
          'filename:foo-upper',
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:none',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });

      // Generated branded interface name collides with client function name.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createFoo',
          '--create-api-client-fn',
          'CreateFooBrandedQueryClientOptions',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });

      // Generated branded interface name collides with context name.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createFoo',
          '--create-api-client-fn',
          'createCustomClient',
          'context:CreateFooBrandedQueryClientOptions',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });

      // Generated branded interface name collides with another options function name.
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createFoo',
          '--create-api-client-options-fn',
          'CreateFooBrandedQueryClientOptions',
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:none',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_EXPORT_SYMBOL',
      });
    });

    test('throws sub-option errors for unknown sub-options, invalid filenames, and extra colons', async () => {
      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'unknown:value',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Unknown sub-option 'unknown'/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide a non-empty filename/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:a,b',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide only one filename/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-options-fn',
          'createOptionsA',
          'filename:a:b',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'filename:a:b'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'optionsFn:a:b',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'optionsFn:a:b'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'filename:a:b',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'filename:a:b'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'filename:',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide a non-empty filename/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'context:Foo:Bar',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'context:Foo:Bar'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'services:all:extra',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'services:all:extra'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'callbacks:useQuery:extra',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(
          /Invalid sub-option value 'callbacks:useQuery:extra'/
        ),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'context:',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Provide a non-empty context name/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createAPIClient',
          'context:class',
        ])
      ).rejects.toMatchObject({
        code: 'commander.invalidArgument',
        message: expect.stringMatching(/Invalid context name 'class'/),
      });

      await expect(
        runPluginCommand([
          '--create-api-client-fn',
          'createApiClient',
          '--create-api-client-fn',
          'createAPIClient',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const predefinedParamsCommand = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(predefinedParamsCommand);

      await expect(
        predefinedParamsCommand.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/options-fn-tests',
          '--openapi-types-import-path',
          '../../openapi.d.ts',
          '--create-api-client-fn',
          'createAPIClient',
          'filename:create-predefined-parameters-request-fn',
          '--operation-predefined-parameters',
          '/entities/{entity_id}/documents:header.x-monite-version',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });

      for (const [openapiTypesFileName, clientFilename] of [
        ['schema.ts', 'schema'],
        ['openapi.ts', 'openapi'],
        ['schema.d.ts', 'schema'],
        ['schema.ts', 'Schema'],
      ] as const) {
        const typesFileCommand = new QraftCommand(undefined, {
          defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
        });
        plugin.setupCommand(typesFileCommand);
        typesFileCommand.option('--openapi-types-file-name <path>');

        await expect(
          typesFileCommand.parseAsync([
            'dummy-node',
            'dummy-qraft-bin',
            openAPIDocumentFixturePath,
            '-o',
            '/mock-fs/options-fn-tests',
            '--openapi-types-import-path',
            '../../openapi.d.ts',
            '--openapi-types-file-name',
            openapiTypesFileName,
            '--filter-services',
            '/files/**',
            '--create-api-client-fn',
            'createAPIClient',
            `filename:${clientFilename}`,
          ])
        ).rejects.toMatchObject({
          code: 'ERR_DUPLICATE_FILENAME',
        });
      }

      const servicesTypesFileCommand = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(servicesTypesFileCommand);
      servicesTypesFileCommand.option('--openapi-types-file-name <path>');

      await expect(
        servicesTypesFileCommand.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/options-fn-tests-services-types',
          '--explicit-import-extensions',
          '.ts',
          '--openapi-types-import-path',
          '../services.ts',
          '--openapi-types-file-name',
          'services.ts',
          '--filter-services',
          '/files/**',
        ])
      ).resolves.toBeDefined();

      const collidingTypesAndPredefinedCommand = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(collidingTypesAndPredefinedCommand);
      collidingTypesAndPredefinedCommand.option(
        '--openapi-types-file-name <path>'
      );

      await expect(
        collidingTypesAndPredefinedCommand.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          openAPIDocumentFixturePath,
          '-o',
          '/mock-fs/options-fn-tests',
          '--openapi-types-import-path',
          '../../openapi.d.ts',
          '--openapi-types-file-name',
          'create-predefined-parameters-request-fn.ts',
          '--operation-predefined-parameters',
          '/entities/{entity_id}/documents:header.x-monite-version',
        ])
      ).rejects.toMatchObject({
        code: 'ERR_DUPLICATE_FILENAME',
      });
    });
  });

  describe('--create-api-client-options-fn end-to-end codegen', () => {
    async function runBrandedCodegenCommand(
      outputDir: string,
      extraArgs: string[]
    ) {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        outputDir,
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**',
        ...extraArgs,
      ]);
    }

    describe('bare --create-api-client-options-fn with --explicit-import-extensions', () => {
      const outputDir = '/mock-fs/branded-bare';

      beforeAll(async () => {
        await runBrandedCodegenCommand(outputDir, [
          '--explicit-import-extensions',
          '--create-api-client-options-fn',
        ]);
      });

      test('create-api-client-options.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/create-api-client-options.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/bare-create-api-client-options.ts.snapshot.ts'
        );
      });

      test('create-api-client.ts replaces all Qraft option imports with branded types', async () => {
        const content = fs.readFileSync(
          `${outputDir}/create-api-client.ts`,
          'utf-8'
        );
        expect(content).not.toMatch(/\bCreateAPIQueryClientOptions\b/);
        expect(content).not.toMatch(/\bCreateAPIBasicQueryClientOptions\b/);
        expect(content).not.toMatch(/\bCreateAPIBasicClientOptions\b/);
        expect(content).not.toMatch(/\bCreateAPIClientOptions\b/);

        await expect(content).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/bare-create-api-client.ts.snapshot.ts'
        );
      });

      test('index.ts re-exports options helper and branded interfaces', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/index.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/bare-index.ts.snapshot.ts'
        );
      });
    });

    describe('partial brand (requestFn,baseUrl) with context, specific callbacks, and .ts extensions', () => {
      const outputDir = '/mock-fs/branded-partial-context';

      beforeAll(async () => {
        await runBrandedCodegenCommand(outputDir, [
          '--explicit-import-extensions',
          '.ts',
          '--create-api-client-options-fn',
          'createBaseOptions',
          'filename:create-base-options',
          'brand:requestFn,baseUrl',
          '--create-api-client-fn',
          'createAPIClient',
          'callbacks:useQuery,useMutation',
          'context:APIClientContext',
        ]);
      });

      test('create-base-options.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/create-base-options.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/partial-context-create-base-options.ts.snapshot.ts'
        );
      });

      test('APIClientContext.ts imports only branded QueryClientOptions', async () => {
        const content = fs.readFileSync(
          `${outputDir}/APIClientContext.ts`,
          'utf-8'
        );
        expect(content).not.toContain('@openapi-qraft/react');

        await expect(content).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/partial-context-APIClientContext.ts.snapshot.ts'
        );
      });

      test('createAPIClient.ts keeps unbranded CreateAPIBasicQueryClientOptions', async () => {
        const content = fs.readFileSync(
          `${outputDir}/createAPIClient.ts`,
          'utf-8'
        );
        expect(content).toContain('CreateAPIBasicQueryClientOptions');
        expect(content).not.toContain('CreateAPIQueryClientOptions');
        expect(content).not.toContain('CreateAPIBasicClientOptions');
        expect(content).not.toContain('CreateAPIClientOptions');

        await expect(content).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/partial-context-createAPIClient.ts.snapshot.ts'
        );
      });

      test('index.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/index.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/partial-context-index.ts.snapshot.ts'
        );
      });
    });

    describe('queryClient-only brand with services:none and callbacks:none', () => {
      const outputDir = '/mock-fs/branded-query-only';

      beforeAll(async () => {
        await runBrandedCodegenCommand(outputDir, [
          '--create-api-client-options-fn',
          'createQueryOnlyOptions',
          'brand:queryClient',
          '--create-api-client-fn',
          'createQueryOnlyClient',
          'services:none',
          'callbacks:none',
        ]);
      });

      test('createQueryOnlyOptions.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/createQueryOnlyOptions.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/query-only-createQueryOnlyOptions.ts.snapshot.ts'
        );
      });

      test('createQueryOnlyClient.ts keeps unbranded CreateAPIBasicClientOptions', async () => {
        const content = fs.readFileSync(
          `${outputDir}/createQueryOnlyClient.ts`,
          'utf-8'
        );
        expect(content).toContain('CreateAPIBasicClientOptions');
        expect(content).toContain(
          'CreateQueryOnlyOptionsBrandedQueryClientOptions'
        );
        expect(content).toContain(
          'CreateQueryOnlyOptionsBrandedBasicQueryClientOptions'
        );
        expect(content).not.toContain('CreateAPIQueryClientOptions');
        expect(content).not.toContain('CreateAPIBasicQueryClientOptions');
        expect(content).not.toContain('CreateAPIClientOptions');

        await expect(content).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/query-only-createQueryOnlyClient.ts.snapshot.ts'
        );
      });
    });

    describe('multi-client with optionsFn:none and --override-import-type', () => {
      const outputDir = '/mock-fs/branded-multi-client';

      beforeAll(async () => {
        await runBrandedCodegenCommand(outputDir, [
          '--create-api-client-options-fn',
          'createPublicOptions',
          'filename:create-public-options',
          '--create-api-client-options-fn',
          'createAdminOptions',
          '--create-api-client-fn',
          'createPublicClient',
          'optionsFn:createPublicOptions',
          'context:PublicAPIClientContext',
          '--create-api-client-fn',
          'createAdminClient',
          'optionsFn:createAdminOptions',
          'services:none',
          'callbacks:none',
          '--create-api-client-fn',
          'createLegacyClient',
          'optionsFn:none',
          '--override-import-type',
          'create-public-options',
          '@openapi-qraft/react:CreateAPIQueryClientOptions:../type-overrides/create-query-client-options.js',
          '--override-import-type',
          'createPublicClient',
          '@openapi-qraft/react:CreateAPIQueryClientOptions:../type-overrides/unused-option-override.js',
          '@openapi-qraft/react:APIBasicClientMethodsServices:../type-overrides/custom-services.js',
        ]);
      });

      test('create-public-options.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/create-public-options.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-create-public-options.ts.snapshot.ts'
        );
      });

      test('createAdminOptions.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/createAdminOptions.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-createAdminOptions.ts.snapshot.ts'
        );
      });

      test('PublicAPIClientContext.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/PublicAPIClientContext.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-PublicAPIClientContext.ts.snapshot.ts'
        );
      });

      test('createPublicClient.ts skips unused overridden option type and preserves kept overrides', async () => {
        const content = fs.readFileSync(
          `${outputDir}/createPublicClient.ts`,
          'utf-8'
        );
        expect(content).not.toContain('unused-option-override.js');
        expect(content).toContain('custom-services.js');

        await expect(content).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-createPublicClient.ts.snapshot.ts'
        );
      });

      test('createAdminClient.ts', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/createAdminClient.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-createAdminClient.ts.snapshot.ts'
        );
      });

      test('createLegacyClient.ts stays unbranded', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/createLegacyClient.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-createLegacyClient.ts.snapshot.ts'
        );
      });

      test('index.ts exports all clients, context, options helpers, and branded types', async () => {
        await expect(
          fs.readFileSync(`${outputDir}/index.ts`, 'utf-8')
        ).toMatchFileSnapshot(
          './__snapshots__/create-api-client-options-fn/multi-client-index.ts.snapshot.ts'
        );
      });
    });

    describe('shared context deduplication and direct generateCode validation', () => {
      const outputDir = '/mock-fs/branded-shared-context';

      test('deduplicates shared context files and index exports when optionsFn matches', async () => {
        await runBrandedCodegenCommand(outputDir, [
          '--explicit-import-extensions',
          '--create-api-client-options-fn',
          'createSharedOptions',
          '--create-api-client-fn',
          'createClientA',
          'context:SharedAPIClientContext',
          '--create-api-client-fn',
          'createClientB',
          'context:SharedAPIClientContext',
          'optionsFn:createSharedOptions',
        ]);

        const contextContent = fs.readFileSync(
          `${outputDir}/SharedAPIClientContext.ts`,
          'utf-8'
        );
        expect(contextContent).toContain(
          'CreateSharedOptionsBrandedQueryClientOptions'
        );
        expect(contextContent).not.toContain('@openapi-qraft/react');

        const indexContent = fs.readFileSync(`${outputDir}/index.ts`, 'utf-8');
        const contextExportLines = indexContent
          .split('\n')
          .filter((line) => line.includes('SharedAPIClientContext'));
        expect(contextExportLines).toHaveLength(1);
      });

      test('deduplicates shared context and rejects unknown or conflicting optionsFn in direct generateCode calls', async () => {
        const { getServices } =
          await import('@openapi-qraft/plugin/lib/open-api/getServices');
        const { createNoopTaskReporter } = await import('@qraft/plugin');
        const { generateCode } = await import('./generateCode.js');

        const testSchema: OpenAPISchemaType = {
          openapi: '3.1.0',
          info: { title: 'Shared Context Test API', version: '1.0.0' },
          components: { parameters: undefined },
          paths: {
            '/files': {
              get: {
                operationId: 'getFiles',
                responses: {
                  200: {
                    description: 'Files list',
                    content: {
                      'application/json': { schema: { type: 'string' } },
                    },
                  },
                },
              },
            },
          },
        };
        const services = getServices(testSchema);

        const baseParams = {
          reporter: createNoopTaskReporter(),
          services,
          serviceOptions: {
            openapiTypesImportPath: '../../openapi.js',
            queryableWriteOperations: false,
            imperativeQuery: true,
            deprecatedMethods: new Set<never>(),
            operationParametersTypeWrapper: undefined,
            exportServiceObject: 'deprecated' as const,
          },
          overrideImportType: undefined,
        };

        const sharedResult = await generateCode({
          ...baseParams,
          output: {
            dir: pathToFileURL('/mock-fs/direct-shared/'),
            clean: false,
            fileHeader: undefined,
            servicesDirName: 'services',
            explicitImportExtensions: '.js',
            exportSchemaTypes: false,
            operationPredefinedParameters: undefined,
            createApiClientFn: [
              [
                'createClientA',
                {
                  services: ['all'],
                  callbacks: ['all'],
                  filename: ['createClientA'],
                  context: ['SharedContext'],
                  optionsFn: 'createSharedOptions',
                },
              ],
              [
                'createClientB',
                {
                  services: ['all'],
                  callbacks: ['all'],
                  filename: ['createClientB'],
                  context: ['SharedContext'],
                  optionsFn: 'createSharedOptions',
                },
              ],
            ],
            createApiClientOptionsFn: [
              [
                'createSharedOptions',
                {
                  filename: 'createSharedOptions',
                  brand: ['requestFn', 'baseUrl', 'queryClient'],
                },
              ],
            ],
          },
        });

        const contextFiles = sharedResult.filter(
          (item): item is { file: URL; code: string } =>
            'file' in item && item.file.pathname.endsWith('/SharedContext.ts')
        );
        expect(contextFiles).toHaveLength(1);
        expect(contextFiles[0].code).toContain(
          'CreateSharedOptionsBrandedQueryClientOptions'
        );

        await expect(
          generateCode({
            ...baseParams,
            output: {
              dir: pathToFileURL('/mock-fs/direct-unknown/'),
              clean: false,
              fileHeader: undefined,
              servicesDirName: 'services',
              explicitImportExtensions: '.js',
              exportSchemaTypes: false,
              operationPredefinedParameters: undefined,
              createApiClientFn: [
                [
                  'createClientA',
                  {
                    services: ['all'],
                    callbacks: ['all'],
                    filename: ['createClientA'],
                    optionsFn: 'missingOptionsFn',
                  },
                ],
              ],
              createApiClientOptionsFn: [],
            },
          })
        ).rejects.toThrow(/Unknown optionsFn 'missingOptionsFn'/);

        await expect(
          generateCode({
            ...baseParams,
            output: {
              dir: pathToFileURL('/mock-fs/direct-conflict/'),
              clean: false,
              fileHeader: undefined,
              servicesDirName: 'services',
              explicitImportExtensions: '.js',
              exportSchemaTypes: false,
              operationPredefinedParameters: undefined,
              createApiClientFn: [
                [
                  'createClientA',
                  {
                    services: ['all'],
                    callbacks: ['all'],
                    filename: ['createClientA'],
                    context: ['SharedContext'],
                    optionsFn: 'createSharedOptions',
                  },
                ],
                [
                  'createClientB',
                  {
                    services: ['all'],
                    callbacks: ['all'],
                    filename: ['createClientB'],
                    context: ['SharedContext'],
                  },
                ],
              ],
              createApiClientOptionsFn: [
                [
                  'createSharedOptions',
                  {
                    filename: 'createSharedOptions',
                    brand: ['requestFn', 'baseUrl', 'queryClient'],
                  },
                ],
              ],
            },
          })
        ).rejects.toThrow(
          /Context 'SharedContext' is shared by multiple clients with different optionsFn settings/
        );
      });
    });
  });

  describe('--filter-callbacks', () => {
    async function runFilterCallbacksCommand(
      outputDir: string,
      extraArgs: string[]
    ) {
      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { plugin } = await import('./plugin.js');
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        openAPIDocumentFixturePath,
        '--clean',
        '-o',
        outputDir,
        '--openapi-types-import-path',
        '../../openapi.d.ts',
        '--filter-services',
        '/files/**,/approval_policies/**',
        ...extraArgs,
      ]);
    }

    test('filters service operation methods and prunes unused imports', async () => {
      const outputDir = '/mock-fs/filter-callbacks-explicit';
      await runFilterCallbacksCommand(outputDir, [
        '--filter-callbacks',
        'queryOptions,infiniteQueryOptions,mutationOptions',
      ]);

      const filesService = fs.readFileSync(
        `${outputDir}/services/FilesService.ts`,
        'utf-8'
      );

      expect(filesService).toContain('queryOptions<');
      expect(filesService).toContain('infiniteQueryOptions<');
      expect(filesService).toContain('schema: GetFilesSchema;');
      expect(filesService).toContain('types: {');

      expect(filesService).not.toContain('useQuery<');
      expect(filesService).not.toContain('useSuspenseQuery<');
      expect(filesService).not.toContain('fetchQuery<');
      expect(filesService).not.toContain('UseQueryResult');
      expect(filesService).not.toContain('QueryFnOptionsByQueryKey');
      expect(filesService).not.toContain('ServiceOperationMutationFnOptions');
    });

    test('supports glob patterns with exclusions (*,!use*)', async () => {
      const outputDir = '/mock-fs/filter-callbacks-glob-exclude';
      await runFilterCallbacksCommand(outputDir, [
        '--filter-callbacks',
        '*,!use*',
      ]);

      const filesService = fs.readFileSync(
        `${outputDir}/services/FilesService.ts`,
        'utf-8'
      );
      const approvalService = fs.readFileSync(
        `${outputDir}/services/ApprovalPoliciesService.ts`,
        'utf-8'
      );

      expect(filesService).toContain('queryOptions<');
      expect(filesService).toContain('infiniteQueryOptions<');
      expect(filesService).toContain('fetchQuery(');
      expect(filesService).toContain('getQueryKey(');
      expect(filesService).toContain('mutationOptions<');
      expect(filesService).toContain('getMutationKey(');
      expect(filesService).toContain('QueryFnOptionsByQueryKey');
      expect(filesService).not.toMatch(/^\s+use[A-Z]\w*[<(]/m);
      expect(filesService).not.toContain('UseQueryResult');
      expect(filesService).not.toContain('UseMutationResult');

      expect(approvalService).toContain('queryOptions<');
      expect(approvalService).toContain('mutationOptions<');
      expect(approvalService).not.toMatch(/^\s+use[A-Z]\w*[<(]/m);
      expect(approvalService).not.toContain('UseQueryResult');
      expect(approvalService).not.toContain('UseMutationResult');
    });

    test('supports "used" mode across multiple --create-api-client-fn factories', async () => {
      const outputDir = '/mock-fs/filter-callbacks-used';
      await runFilterCallbacksCommand(outputDir, [
        '--filter-callbacks',
        'used',
        '--create-api-client-fn',
        'createQueryOptionsClient',
        'callbacks:queryOptions,infiniteQueryOptions',
        '--create-api-client-fn',
        'createMutationClient',
        'callbacks:useMutation',
      ]);

      const filesService = fs.readFileSync(
        `${outputDir}/services/FilesService.ts`,
        'utf-8'
      );

      expect(filesService).toContain('queryOptions<');
      expect(filesService).toContain('infiniteQueryOptions<');
      expect(filesService).not.toContain('useQuery<');
      expect(filesService).not.toContain('fetchQuery<');

      const approvalService = fs.readFileSync(
        `${outputDir}/services/ApprovalPoliciesService.ts`,
        'utf-8'
      );
      expect(approvalService).toContain('useMutation<');
      expect(approvalService).not.toContain('mutationOptions<');
    });

    test('throws ERR_UNSUPPORTED_CALLBACK with --filter-callbacks used when --create-api-client-fn uses imperative query on version < 5.108.1', async () => {
      await expect(
        runFilterCallbacksCommand(
          '/mock-fs/filter-callbacks-used-unsupported',
          [
            '--filter-callbacks',
            'used',
            '--tanstack-query-version',
            '5.80.0',
            '--create-api-client-fn',
            'createClient',
            'callbacks:query',
          ]
        )
      ).rejects.toMatchObject({
        code: 'ERR_UNSUPPORTED_CALLBACK',
        message: expect.stringMatching(
          /requires @tanstack\/react-query >= 5\.108\.1/
        ),
      });
    });

    test('supports "none" mode keeping only schema and types', async () => {
      const outputDir = '/mock-fs/filter-callbacks-none';
      await runFilterCallbacksCommand(outputDir, [
        '--filter-callbacks',
        'none',
      ]);

      const filesService = fs.readFileSync(
        `${outputDir}/services/FilesService.ts`,
        'utf-8'
      );

      expect(filesService).toContain('schema: GetFilesSchema;');
      expect(filesService).toContain('types: {');
      expect(filesService).toContain(
        'import type { QraftServiceOperation } from "@openapi-qraft/tanstack-query-react-types";'
      );
      expect(filesService).not.toContain('queryOptions<');
      expect(filesService).not.toContain('useQuery<');
      expect(filesService).not.toContain('@tanstack/react-query');
      expect(filesService).not.toContain('MutationFiltersByParameters');

      const approvalService = fs.readFileSync(
        `${outputDir}/services/ApprovalPoliciesService.ts`,
        'utf-8'
      );
      expect(approvalService).toContain('schema: GetApprovalPoliciesIdSchema;');
      expect(approvalService).not.toContain('@tanstack/react-query');

      await expect(filesService).toMatchFileSnapshot(
        './__snapshots__/filter-callbacks/none/services/FilesService.ts.snapshot.ts'
      );
    });

    test('supports per-operation rules (method and path globs) and Redocly YAML mappings', async () => {
      const outputDir = '/mock-fs/filter-callbacks-per-operation';
      const { parseConfigToArgs } =
        await import('@qraft/plugin/lib/parseConfigToArgs');
      const yamlArgs = parseConfigToArgs({
        'filter-callbacks': {
          '/files/**': ['queryOptions', 'infiniteQueryOptions'],
          'patch,delete /approval_policies/**': 'mutationOptions',
          'get /approval_policies/**': 'useQuery',
        },
      });

      await runFilterCallbacksCommand(outputDir, yamlArgs);

      const filesService = fs.readFileSync(
        `${outputDir}/services/FilesService.ts`,
        'utf-8'
      );
      expect(filesService).toContain('queryOptions<');
      expect(filesService).toContain('infiniteQueryOptions<');
      expect(filesService).not.toContain('useQuery<');

      const approvalService = fs.readFileSync(
        `${outputDir}/services/ApprovalPoliciesService.ts`,
        'utf-8'
      );
      expect(approvalService).toContain('mutationOptions<');
      expect(approvalService).toContain('useQuery<');
      expect(approvalService).not.toContain('useMutation<');
      expect(approvalService).not.toContain('queryOptions<');

      await expect(filesService).toMatchFileSnapshot(
        './__snapshots__/filter-callbacks/per-operation/services/FilesService.ts.snapshot.ts'
      );
      await expect(approvalService).toMatchFileSnapshot(
        './__snapshots__/filter-callbacks/per-operation/services/ApprovalPoliciesService.ts.snapshot.ts'
      );
    });

    test('throws when --create-api-client-fn explicitly requests a callback excluded by --filter-callbacks', async () => {
      await expect(
        runFilterCallbacksCommand('/mock-fs/filter-callbacks-conflict', [
          '--filter-callbacks',
          'queryOptions',
          '--create-api-client-fn',
          'createClient',
          'callbacks:queryOptions,useQuery',
        ])
      ).rejects.toThrow(
        /Callback 'useQuery' in --create-api-client-fn 'createClient' is excluded by --filter-callbacks/
      );
    });

    test('supports colon-containing OpenAPI paths via Redocly YAML mappings', async () => {
      const outputDir = '/mock-fs/filter-callbacks-colon-output';
      const colonSchema: OpenAPISchemaType = {
        openapi: '3.1.0',
        info: { title: 'Colon Paths API', version: '1.0.0' },
        components: { parameters: undefined },
        paths: {
          '/v1/items:query': {
            get: {
              operationId: 'queryItems',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
              },
            },
            post: {
              operationId: 'postQueryItems',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
              },
            },
          },
          '/users/{id}:archive': {
            get: {
              operationId: 'getArchiveStatus',
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { type: 'string' },
                },
              ],
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': { schema: { type: 'boolean' } },
                  },
                },
              },
            },
            post: {
              operationId: 'archiveUser',
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { type: 'string' },
                },
              ],
              responses: {
                200: {
                  description: 'Archived',
                  content: {
                    'application/json': { schema: { type: 'boolean' } },
                  },
                },
              },
            },
          },
        },
      };

      const { parseConfigToArgs } =
        await import('@qraft/plugin/lib/parseConfigToArgs');
      const yamlArgs = parseConfigToArgs({
        'filter-callbacks': {
          'get /users/{id}:archive': ['queryOptions'],
          'post /users/{id}:archive': 'mutationOptions',
          '/v1/items:query': 'useQuery',
        },
      });

      const { QraftCommand } =
        await import('@openapi-qraft/plugin/lib/QraftCommand');
      const { getServices } =
        await import('@openapi-qraft/plugin/lib/open-api/getServices');
      const { normalizeOutputDirPath } = await import('@qraft/plugin');
      const { plugin } = await import('./plugin.js');

      class InlineSchemaCommand extends QraftCommand {
        protected override async prepareActionOptions(
          inputs: string[],
          args: Record<string, any>,
          task: import('@qraft/plugin').TaskReporter
        ) {
          return {
            inputs,
            args,
            reporter: task,
            services: getServices(colonSchema),
            schema: colonSchema,
            output: {
              dir: normalizeOutputDirPath(String(args.outputDir)),
              clean: Boolean(args.clean),
            },
          };
        }
      }

      const command = new InlineSchemaCommand(undefined, {
        defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
      });
      plugin.setupCommand(command);

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        await command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          'inline-schema.json',
          '--clean',
          '-o',
          outputDir,
          '--openapi-types-import-path',
          '../../openapi.d.ts',
          ...yamlArgs,
        ]);
      } finally {
        expect(warnSpy).not.toHaveBeenCalled();
        warnSpy.mockRestore();
      }

      const usersService = fs.readFileSync(
        `${outputDir}/services/UsersService.ts`,
        'utf-8'
      );
      expect(usersService).toContain('queryOptions<');
      expect(usersService).toContain('mutationOptions<');
      expect(usersService).not.toContain('useQuery<');
      expect(usersService).not.toContain('useMutation<');

      const v1Service = fs.readFileSync(
        `${outputDir}/services/V1Service.ts`,
        'utf-8'
      );
      expect(v1Service).toContain('useQuery<');
      expect(v1Service).not.toContain('queryOptions<');
      expect(v1Service).not.toContain('useMutation<');
      expect(v1Service).not.toContain('mutationOptions<');
    });

    test('rejects empty Redocly YAML callback arrays with ERR_INVALID_FILTER_CALLBACKS', async () => {
      const { parseConfigToArgs } =
        await import('@qraft/plugin/lib/parseConfigToArgs');
      const yamlArgs = parseConfigToArgs({
        'filter-callbacks': {
          '/files/**': [],
        },
      });

      await expect(
        runFilterCallbacksCommand(
          '/mock-fs/filter-callbacks-empty-yaml-array',
          yamlArgs
        )
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_FILTER_CALLBACKS',
      });
    });

    test('respects --queryable-write-operations during per-operation conflict detection', async () => {
      await expect(
        runFilterCallbacksCommand(
          '/mock-fs/filter-callbacks-queryable-write-conflict',
          [
            '--filter-callbacks',
            'get /**:queryOptions',
            'post /**:useQuery,useMutation',
            '--create-api-client-fn',
            'createClient',
            'callbacks:useQuery',
          ]
        )
      ).rejects.toMatchObject({
        code: 'ERR_FILTERED_OUT_CALLBACK',
      });

      await expect(
        runFilterCallbacksCommand(
          '/mock-fs/filter-callbacks-queryable-write-ok',
          [
            '--queryable-write-operations',
            '--filter-callbacks',
            'get /**:queryOptions',
            'post /**:useQuery,useMutation',
            '--create-api-client-fn',
            'createClient',
            'callbacks:useQuery',
          ]
        )
      ).resolves.toBeUndefined();
    });
  });
});
