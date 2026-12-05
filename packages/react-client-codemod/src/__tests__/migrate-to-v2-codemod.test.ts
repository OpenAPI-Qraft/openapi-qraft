import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import transformer from '../transforms/migrate-to-v2-codemod.js';

describe('migrate-to-v2-codemod', () => {
  const transformPath = fileURLToPath(
    new URL('../transforms/migrate-to-v2-codemod.ts', import.meta.url)
  );
  const fixturePath = fileURLToPath(
    new URL(
      './fixtures/migrate-to-v2-codemod/methods-and-hooks.tsx',
      import.meta.url
    )
  );

  it('transforms methods and hooks', () => {
    const jscodeshift = jscodeshiftModule.withParser('tsx');

    expect(
      transformer(
        {
          source: fs.readFileSync(fixturePath, 'utf-8'),
          path: fixturePath,
        },
        {
          jscodeshift,
          j: jscodeshift,
          stats: () => {},
          report: () => {},
        },
        {
          'api-client-variable-name': 'oldQraft',
        }
      )
    ).toMatchSnapshot();
  });

  it('compatible jscodeshift runner', async () => {
    // @ts-expect-error - no types
    const jscodeshift = await import('jscodeshift/src/Runner').then(
      ({ run }) => run
    );

    expect(
      await jscodeshift(transformPath, [fixturePath], {
        dry: true,
        print: false,
        verbose: 0,
        babel: true,
        parser: 'tsx',
        'api-client-variable-name': 'oldQraft',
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
