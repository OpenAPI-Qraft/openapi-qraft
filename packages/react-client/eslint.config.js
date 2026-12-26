import openAPIQraftConfig from '@openapi-qraft/eslint-config/eslint.vanilla.config';
import pluginQraftQuery from '@openapi-qraft/eslint-plugin-query';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['src/tests/fixtures/api/**/*'] },
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  ...pluginQraftQuery.configs['flat/recommended'],
  ...openAPIQraftConfig,
  {
    ignores: ['src/tests/fixtures/openapi.ts', 'src/tests/fixtures/api/**'],
  },
  {
    files: ['src/tests/qraftAPIClient.test.tsx'],
    rules: {
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
  {
    files: ['src/tests/msw/**', 'src/tests/*.types-test.ts'],
    rules: {
      'import-x/no-extraneous-dependencies': [
        'error',
        {
          devDependencies: true,
          peerDependencies: true,
          includeTypes: true,
        },
      ],
    },
  },
  reactHooks.configs.flat.recommended,
  {
    files: ['src/tests/*.types-test.ts'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },
];
