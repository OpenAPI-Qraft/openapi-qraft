import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import transformer from '../transforms/migrate-to-v2-codemod.js';

describe('migrate-to-v2-codemod', () => {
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
});
