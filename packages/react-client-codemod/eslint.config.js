import openAPIQraftConfig from '@openapi-qraft/eslint-config/eslint.vanilla.config';
import globals from 'globals';

export default [
  { languageOptions: { globals: globals.node } },
  ...openAPIQraftConfig,
  {
    ignores: ['src/__tests__/fixtures/**'],
  },
  {
    files: ['src/**/*.ts', 'scripts/**/*.mjs'],
    rules: {
      'import-x/no-extraneous-dependencies': [
        'error',
        {
          devDependencies: true,
          optionalDependencies: false,
          peerDependencies: true,
          includeTypes: true,
        },
      ],
    },
  },
  {
    files: ['src/shims/qraftMigrationShims.generated.ts'],
    rules: {
      'prettier/prettier': 'off',
    },
  },
];
