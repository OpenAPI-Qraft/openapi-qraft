import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import transformer from '../transforms/migrate-to-v2.6.0-codemod.js';

describe('migrate-to-v2.6.0-codemod', () => {
  const transformPath = fileURLToPath(
    new URL('../transforms/migrate-to-v2.6.0-codemod.ts', import.meta.url)
  );
  const genericsFixturePath = fileURLToPath(
    new URL(
      './fixtures/migrate-to-v2.6.0-codemod/generics.tsx',
      import.meta.url
    )
  );
  const otherImportsFixturePath = fileURLToPath(
    new URL(
      './fixtures/migrate-to-v2.6.0-codemod/other-imports.tsx',
      import.meta.url
    )
  );
  const mixedImportsFixturePath = fileURLToPath(
    new URL(
      './fixtures/migrate-to-v2.6.0-codemod/mixed-imports.tsx',
      import.meta.url
    )
  );
  const customPackageFixturePath = fileURLToPath(
    new URL(
      './fixtures/migrate-to-v2.6.0-codemod/custom-package.tsx',
      import.meta.url
    )
  );

  it('removes generics from API client', () => {
    const jscodeshift = jscodeshiftModule.withParser('tsx');

    expect(
      transformer(
        {
          source: fs.readFileSync(genericsFixturePath, 'utf-8'),
          path: genericsFixturePath,
        },
        {
          jscodeshift,
          j: jscodeshift,
          stats: () => {},
          report: () => {},
        },
        {}
      )
    ).toMatchSnapshot('generics fixture');
  });

  it('does not modify files where qraftAPIClient is imported from another package', () => {
    const jscodeshift = jscodeshiftModule.withParser('tsx');
    const source = fs.readFileSync(otherImportsFixturePath, 'utf-8');
    const result = transformer(
      {
        source,
        path: otherImportsFixturePath,
      },
      {
        jscodeshift,
        j: jscodeshift,
        stats: () => {},
        report: () => {},
      },
      {}
    );

    // Source code should not be modified
    expect(result).toEqual(source);
    expect(result).toMatchSnapshot('other imports fixture');
  });

  it('correctly handles mixed imports', () => {
    const jscodeshift = jscodeshiftModule.withParser('tsx');

    expect(
      transformer(
        {
          source: fs.readFileSync(mixedImportsFixturePath, 'utf-8'),
          path: mixedImportsFixturePath,
        },
        {
          jscodeshift,
          j: jscodeshift,
          stats: () => {},
          report: () => {},
        },
        {}
      )
    ).toMatchSnapshot('mixed imports fixture');
  });

  it('supports custom package name option', () => {
    const jscodeshift = jscodeshiftModule.withParser('tsx');

    // Check that code is not modified with default settings (not our package)
    const source = fs.readFileSync(customPackageFixturePath, 'utf-8');
    const defaultResult = transformer(
      {
        source,
        path: customPackageFixturePath,
      },
      {
        jscodeshift,
        j: jscodeshift,
        stats: () => {},
        report: () => {},
      },
      {}
    );

    // Code should not be modified with default settings
    expect(defaultResult).toEqual(source);

    // Check that code is modified when correct package name is specified
    const customResult = transformer(
      {
        source,
        path: customPackageFixturePath,
      },
      {
        jscodeshift,
        j: jscodeshift,
        stats: () => {},
        report: () => {},
      },
      {
        packageName: '@custom/package',
      }
    );

    // Code should be modified when correct package name is specified
    expect(customResult).not.toEqual(source);
    expect(customResult).toMatchSnapshot('custom package fixture');
  });

  it('compatible jscodeshift runner', { timeout: 10_000 }, async () => {
    // @ts-expect-error - no types
    const jscodeshift = await import('jscodeshift/src/Runner').then(
      ({ run }) => run
    );

    expect(
      await jscodeshift(transformPath, [genericsFixturePath], {
        dry: true,
        print: false,
        verbose: 0,
        babel: true,
        parser: 'tsx',
      })
    ).toMatchObject({
      error: 0,
      nochange: 0,
      ok: 1,
      skip: 0,
      stats: {},
    });

    // Check with custom package name
    expect(
      await jscodeshift(transformPath, [customPackageFixturePath], {
        dry: true,
        print: false,
        verbose: 0,
        babel: true,
        parser: 'tsx',
        packageName: '@custom/package',
      })
    ).toMatchObject({
      error: 0,
      nochange: 0,
      ok: 1,
      skip: 0,
      stats: {},
    });
  });
});
