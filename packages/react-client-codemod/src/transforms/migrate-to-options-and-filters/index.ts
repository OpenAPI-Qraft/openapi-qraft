import type { API, FileInfo, Options } from 'jscodeshift';
import type { ResolvedCodemodConfig } from '../../config/types.js';
import path from 'node:path';
import { analyzeClients } from '../../ast/clientDetector.js';
import { printSource } from '../../ast/codemod.js';
import { loadCodemodConfig } from '../../config/loadConfig.js';
import { writeShimFile } from '../../shims/writeShimFile.js';
import {
  cleanupUnusedContextClients,
  precomputeContextApiClientScopes,
} from './contextClient.js';
import { dispatchCallTransform, isCallEnabled } from './methodRegistry.js';
import {
  createTransformContext,
  orderCallsInnermostFirst,
} from './transformContext.js';

/** Default jscodeshift parser for the options-and-filters migration codemod. */
export const parser = 'tsx';

/**
 * jscodeshift entrypoint migrating legacy `@openapi-qraft/react` proxy hooks
 * and wrapper methods to native TanStack Query APIs with `queryOptions`,
 * `queryFilter`, and `DataTag` query keys.
 *
 * @returns The transformed source code string when modified, or `undefined` if untouched.
 */
export default function transform(
  fileInfo: FileInfo,
  api: API,
  options: Options = {}
): string | undefined {
  const cwd =
    typeof options.cwd === 'string' && options.cwd.trim()
      ? options.cwd.trim()
      : undefined;
  const config = loadCodemodConfig(options, cwd ? { cwd } : undefined);
  const resolvedFilePath = fileInfo.path ? path.resolve(fileInfo.path) : '';

  if (isShimFile(resolvedFilePath, config)) {
    return undefined;
  }

  const j = api.jscodeshift;
  const root = j(fileInfo.source);
  const analysis = analyzeClients({ j, root }, resolvedFilePath, config);
  const enabledCalls = analysis.calls.filter((call) =>
    isCallEnabled(call, config)
  );

  if (enabledCalls.length === 0) {
    return undefined;
  }

  const ctx = createTransformContext({
    j,
    root,
    filePath: resolvedFilePath,
    source: fileInfo.source,
    config,
    analysis,
  });

  precomputeContextApiClientScopes(ctx, enabledCalls);

  for (const call of orderCallsInnermostFirst(enabledCalls)) {
    dispatchCallTransform(ctx, call);
  }

  cleanupUnusedContextClients(ctx);

  if (!ctx.isModified()) {
    return undefined;
  }

  const output = printSource({ j, root }, fileInfo.source);

  if (ctx.usedShims.size > 0) {
    writeShimFile({
      filePath: config.shim.filePath,
      fileHeader: config.shim.fileHeader,
      dry: config.dry,
      cwd: config.cwd,
    });
  }

  return output;
}

function isShimFile(
  filePath: string | undefined,
  config: ResolvedCodemodConfig
): boolean {
  if (!filePath) {
    return false;
  }
  const resolvedFilePath = path.resolve(filePath);
  const resolvedShimPath = path.resolve(config.cwd, config.shim.filePath);
  return resolvedFilePath === resolvedShimPath;
}
