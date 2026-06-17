import { describe, expect, it } from 'vitest';
import {
  applyConfiguredImportExtension,
  composeImportPath,
  composeResolvedSourceImportPath,
  composeServiceOperationImportPath,
  normalizeResolvedId,
  resolvePrecreatedOptionsImportPath,
  resolveRelativeImportPath,
  stripIndexSourceExtension,
  stripQueryAndHash,
  stripSourceExtension,
} from './path-rendering.js';

describe('path rendering helpers', () => {
  it('drops source extensions and trailing index segments from relative imports', () => {
    expect(
      composeResolvedSourceImportPath(
        '/repo/src/App.tsx',
        '/repo/src/api/services/PetsService.ts'
      )
    ).toBe('./api/services/PetsService');

    expect(
      composeResolvedSourceImportPath(
        '/repo/src/App.tsx',
        '/repo/src/api/services/index.ts'
      )
    ).toBe('./api/services');
  });

  it('keeps bare specifiers unchanged when resolving precreated options imports', () => {
    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        'react-query',
        '/repo/node_modules/react-query/index.js'
      )
    ).toBe('react-query');
  });

  it('renders path-like precreated options imports relative to the importer', () => {
    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        './client-options',
        '/repo/src/client-options/index.ts'
      )
    ).toBe('./client-options');
  });

  it('normalizes resolved ids by removing query and hash suffixes', () => {
    expect(normalizeResolvedId('/repo/src/api.ts?query=1#hash')).toBe(
      '/repo/src/api.ts'
    );
    expect(stripQueryAndHash('/repo/src/api.ts?query=1#hash')).toBe(
      '/repo/src/api.ts'
    );
  });

  it('preserves path joining helpers for relative imports', () => {
    expect(
      composeImportPath('/repo/src/App.tsx', '/repo/src/api/index.ts')
    ).toBe('./api/index.ts');
    expect(
      resolveRelativeImportPath(
        '/repo/src/App.tsx',
        '/repo/src/api/index.ts',
        './services/PetsService.ts'
      )
    ).toBe('./api/services/PetsService.ts');
  });

  it('strips source extensions and trailing index suffixes independently', () => {
    expect(stripSourceExtension('./services/PetsService.ts')).toBe(
      './services/PetsService'
    );
    expect(stripIndexSourceExtension('./services/index')).toBe('./services');
  });

  it('composes public service operation import specifiers from generated metadata', () => {
    expect(
      composeServiceOperationImportPath(
        '@api/my-api',
        './services',
        './PetsService.ts'
      )
    ).toBe('@api/my-api/services/PetsService');

    expect(
      composeServiceOperationImportPath(
        '@api/my-api/public',
        './services',
        './PetsService'
      )
    ).toBe('@api/my-api/public/services/PetsService');

    expect(
      composeServiceOperationImportPath('./api', './services', './PetsService')
    ).toBe('./api/services/PetsService');

    expect(
      composeServiceOperationImportPath(
        '@api/my-api',
        './services',
        './PetsService/index.ts'
      )
    ).toBe('@api/my-api/services/PetsService');

    expect(
      composeServiceOperationImportPath(
        './api',
        './services',
        './Pets.ts',
        '.js'
      )
    ).toBe('./api/services/Pets.js');

    expect(
      composeServiceOperationImportPath(
        './api',
        './services',
        './Pets.js',
        '.js'
      )
    ).toBe('./api/services/Pets.js');
  });

  it('applies configured extensions only to path-like import specifiers', () => {
    expect(applyConfiguredImportExtension('./api/context', '.js')).toBe(
      './api/context.js'
    );
    expect(applyConfiguredImportExtension('./api/context.ts', '.js')).toBe(
      './api/context.js'
    );
    expect(applyConfiguredImportExtension('./api/context.js', '.js')).toBe(
      './api/context.js'
    );
    expect(applyConfiguredImportExtension('./api/context.js?raw', '.js')).toBe(
      './api/context.js?raw'
    );
    expect(
      applyConfiguredImportExtension('./api/context.ts?raw#x', '.js')
    ).toBe('./api/context.js?raw#x');
    expect(applyConfiguredImportExtension('@api/my-api', '.js')).toBe(
      '@api/my-api'
    );
    expect(applyConfiguredImportExtension('@scope/client/options', '.js')).toBe(
      '@scope/client/options'
    );
    expect(applyConfiguredImportExtension('./api/context', '')).toBe(
      './api/context'
    );
  });

  it('applies configured extensions to path-like precreated options imports', () => {
    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        './client-options',
        '/repo/src/client-options.ts',
        '.js'
      )
    ).toBe('./client-options.js');

    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        './client-options.js',
        '/repo/src/client-options.ts',
        '.js'
      )
    ).toBe('./client-options.js');

    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        './client-options?raw#x',
        '/repo/src/client-options.ts',
        '.js'
      )
    ).toBe('./client-options.js?raw#x');

    expect(
      resolvePrecreatedOptionsImportPath(
        '/repo/src/App.tsx',
        '@scope/client/options',
        '/repo/node_modules/@scope/client/options.js',
        '.js'
      )
    ).toBe('@scope/client/options');
  });
});
