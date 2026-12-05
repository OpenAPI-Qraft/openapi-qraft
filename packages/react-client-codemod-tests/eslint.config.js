import openAPIQraftConfig from '@openapi-qraft/eslint-config/eslint.vanilla.config';
import globals from 'globals';

export default [
  {
    ignores: ['src/*/generated/**', 'src/*/snapshots/**'],
  },
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  ...openAPIQraftConfig,
  {
    files: ['src/**/*.{ts,tsx}'],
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
];
