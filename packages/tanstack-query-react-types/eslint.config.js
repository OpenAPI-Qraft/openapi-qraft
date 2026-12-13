import openAPIQraftConfig from '@openapi-qraft/eslint-config/eslint.vanilla.config';
import globals from 'globals';

export default [
  { languageOptions: { globals: globals.node } },
  ...openAPIQraftConfig,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/index.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*'],
              importNamePattern: '^(OperationError|RequestFnResponse)$',
              message:
                'Do not import OperationError or RequestFnResponse inside internal types; pass them via generic type parameters from generated service templates.',
            },
          ],
        },
      ],
    },
  },
  {
    // AST-generated service operation templates (see `serviceOperationFiles` in
    // `packages/tanstack-query-react-plugin/generate-ts-factory.mjs`) are inlined
    // into generated `*Service.ts` files, so they may import these types from the
    // package root where `override-import-type` can replace them.
    files: [
      'src/service-operation/ServiceOperation*.ts',
      'src/service-operation/imperative-query/ServiceOperationImperative*.ts',
    ],
    ignores: [
      'src/service-operation/ServiceOperation.ts',
      'src/service-operation/imperative-query/*Options.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['./*', '../*'],
              importNamePattern: '^(OperationError|RequestFnResponse)$',
              message:
                'Service operation templates must import OperationError and RequestFnResponse from "@openapi-qraft/tanstack-query-react-types" so override-import-type can replace them.',
            },
          ],
        },
      ],
    },
  },
];
