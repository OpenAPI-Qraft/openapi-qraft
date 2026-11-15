// eslint-disable-next-line import-x/no-extraneous-dependencies
import type { QraftTreeShakeProjectConfig } from '@openapi-qraft/tree-shaking-plugin/standalone';

const filesApiModule = './fixtures/files-api';

export default {
  include: ['src/tests/**/*.{ts,tsx}'],
  exclude: [
    'src/tests/fixtures/files-api/**',
    'src/tests/fixtures/api/**',
    'src/tests/fixtures/queryable-write-operations-api/**',
    '**/*.d.ts',
  ],
  treeShakeOptions: {
    entrypoints: [
      {
        kind: 'clientFactory',
        factory: {
          exportName: 'createEmbeddedReactAPIClient',
          moduleSpecifier: filesApiModule,
          callbacks: 'partial',
        },
        reactContext: {
          exportName: 'InternalReactAPIClientContext',
          moduleSpecifier: `${filesApiModule}/index`,
          importExtension: '.js',
        },
        services: {
          fileNamePostfix: '',
          importExtension: '.js',
        },
      },
      {
        kind: 'clientFactory',
        factory: {
          exportName: 'createAllCallbacksReactAPIClient',
          moduleSpecifier: filesApiModule,
        },
        // reactContext: {
        //   exportName: 'InternalReactAPIClientContext',
        //   moduleSpecifier: `${filesApiModule}/index`,
        //   importExtension: '.js',
        // },
        services: {
          fileNamePostfix: '',
          importExtension: '.js',
        },
      },

      ///

      // {
      //   kind: 'clientFactory',
      //   factory: {
      //     exportName: 'createInternalNodeAPIClient',
      //     moduleSpecifier: filesApiModule,
      //   },
      // },
      // {
      //   kind: 'clientFactory',
      //   factory: {
      //     exportName: 'createNoCallbacksAPIClient',
      //     moduleSpecifier: filesApiModule,
      //   },
      // },
      // {
      //   kind: 'clientFactory',
      //   factory: {
      //     exportName: 'createMinimalAPIClient',
      //     moduleSpecifier: filesApiModule,
      //   },
      //   services: {
      //     moduleSpecifierBase: filesApiModule,
      //   },
      // },
      // {
      //   kind: 'clientFactory',
      //   factory: {
      //     exportName: 'createAllCallbacksReactAPIClient',
      //     moduleSpecifier: filesApiModule,
      //   },
      //   reactContext: {
      //     exportName: 'InternalReactAPIClientContext',
      //     moduleSpecifier: filesApiModule,
      //   },
      // },
      // {
      //   kind: 'clientFactory',
      //   factory: {
      //     exportName: 'createNoCallbacksReactAPIClient',
      //     moduleSpecifier: filesApiModule,
      //   },
      //   services: {
      //     moduleSpecifierBase: filesApiModule,
      //   },
      //   reactContext: {
      //     exportName: 'InternalReactAPIClientContext',
      //     moduleSpecifier: filesApiModule,
      //   },
      // },
    ],
  },
} satisfies QraftTreeShakeProjectConfig;
