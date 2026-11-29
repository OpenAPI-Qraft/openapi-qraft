import type { GeneratorOptions as BabelGeneratorOptions } from '@babel/generator';
// eslint-disable-next-line import-x/no-extraneous-dependencies
import type { SourceMapInput } from '@jridgewell/trace-mapping';
import type { QraftModuleAccess } from './lib/resolvers/common.js';
import type { SourceFilterOptions } from './lib/transform/source-gate.js';
import type { QraftTreeShakeOptions } from './lib/transform/types.js';
import * as generateModule from '@babel/generator';
import { resolveDefaultExport } from './lib/interop/resolve-default-export.js';
import { normalizeEntrypoints } from './lib/transform/entrypoints.js';
import { type GeneratedMetadataCache } from './lib/transform/generated-metadata.js';
import { applyTransformMutations } from './lib/transform/mutate.js';
import { shouldInspectSource } from './lib/transform/source-gate.js';
import { createTransformState } from './lib/transform/state.js';

export type {
  QraftModuleAccess,
  QraftModuleAccessOptions,
  QraftResolver,
} from './lib/resolvers/common.js';
export type {
  DiagnosticsLevel,
  FactoryCallbacksShape,
  FilterPattern,
  ModuleExportTarget,
  OptionsFactoryTarget,
  QraftClientFactoryEntrypointConfig,
  QraftEntrypointConfig,
  QraftPrecreatedClientEntrypointConfig,
  QraftTreeShakeOptions,
  ReactContextTarget,
  ServicesTarget,
} from './lib/transform/types.js';

type GenerateFn = (typeof import('@babel/generator'))['default'];
type GeneratorOptions = Omit<BabelGeneratorOptions, 'inputSourceMap'> & {
  inputSourceMap?: SourceMapInput;
};

const generate = resolveDefaultExport<GenerateFn>(generateModule);

export async function transformQraftTreeShaking(
  code: string,
  id: string,
  options: QraftTreeShakeOptions,
  moduleAccess: QraftModuleAccess,
  inputSourceMap: SourceMapInput | undefined,
  generatedMetadataCache: GeneratedMetadataCache,
  sourceFilters: SourceFilterOptions
) {
  const entrypoints = normalizeEntrypoints(options);
  if (
    !shouldInspectSource({
      code,
      id,
      entrypoints,
      include: sourceFilters.include,
      exclude: sourceFilters.exclude,
    })
  ) {
    return null;
  }

  const state = await createTransformState(
    code,
    id,
    options,
    moduleAccess,
    generatedMetadataCache
  );
  if (
    !state.namedUsages.length &&
    !state.inlineUsages.length &&
    !state.schemaUsages.length
  ) {
    return null;
  }

  applyTransformMutations(state);

  const generatorOptions = {
    sourceMaps: true,
    sourceFileName: id,
    jsescOption: { minimal: true },
    inputSourceMap,
  } satisfies GeneratorOptions;

  const result = generate(state.ast, generatorOptions, code);

  return {
    code: result.code,
    map: result.map,
  };
}
