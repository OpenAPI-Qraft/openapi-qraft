import { createRequire } from 'node:module';
import { rollupConfig } from '@openapi-qraft/rollup-config';
import packageJson from './package.json' with { type: 'json' };

const require = createRequire(import.meta.url);

const TRPC_UPGRADE_MIT_BANNER = `/*!
 * Includes AST manipulation utilities adapted from \`@trpc/upgrade\`
 * (\`packages/upgrade/src/lib/ast/codemod.ts\`).
 * Copyright (c) 2023 Alex Johansson (tRPC)
 * @license MIT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */`;

const moduleDist = {
  import: packageJson['exports']['.']['import'],
  require: packageJson['exports']['.']['require'],
};

const config = [
  rollupConfig(moduleDist, { input: 'src/index.ts' }),
  rollupConfig(moduleDist, { input: 'src/callbacks/index.ts' }),
  rollupConfig(moduleDist, { input: 'src/Unstable_QraftSecureRequestFn.ts' }),
  rollupConfig(moduleDist, {
    input: 'src/qraftPredefinedParametersRequestFn.ts',
  }),
  rollupConfig(moduleDist, { input: 'src/unstable__responseUtils.ts' }),
  codemodRollupConfig({
    input:
      require.resolve('@openapi-qraft/react-client-codemod/transforms/migrate-to-options-and-filters'),
    outputFile: 'dist/codemods/migrate-to-options-and-filters.cjs',
    // Keep named exports (`default` and `parser = 'tsx'`) without MIXED_EXPORTS warnings.
    exports: 'named',
    banner: TRPC_UPGRADE_MIT_BANNER,
  }),
  codemodRollupConfig({
    input:
      require.resolve('@openapi-qraft/react-client-codemod/transforms/migrate-to-v2-codemod'),
    outputFile: 'dist/codemods/migrate-to-v2-codemod.cjs',
    exports: 'auto',
  }),
  codemodRollupConfig({
    input:
      require.resolve('@openapi-qraft/react-client-codemod/transforms/migrate-to-v2.6.0-codemod'),
    outputFile: 'dist/codemods/migrate-to-v2.6.0-codemod.cjs',
    exports: 'auto',
  }),
];

/**
 * Builds a single-file self-contained CommonJS codemod bundle with only `node:*` externals.
 */
function codemodRollupConfig({ input, outputFile, exports, banner }) {
  const baseConfig = rollupConfig(
    { import: moduleDist.import },
    {
      input,
      // Trigger @rollup/plugin-node-resolve, json, and commonjs inside rollupConfig.
      externalDependencies: ['node:'],
      esmOnly: true,
      swc: {
        tsconfig: false,
        swcrc: false,
        sourceMaps: false,
        jsc: { target: 'es2022' },
      },
    }
  );

  return {
    ...baseConfig,
    external: [/^node:/],
    output: {
      file: outputFile,
      format: 'commonjs',
      exports,
      interop: 'auto',
      sourcemap: false,
      ...(banner ? { banner } : {}),
    },
  };
}

export default config;
