import {
  dirname,
  isAbsolute,
  normalize,
  relative,
  resolve,
  sep,
} from 'node:path';

export function resolveRelativeImportPath(
  importerId: string,
  baseFile: string,
  importPath: string
) {
  return importPath.startsWith('.')
    ? composeImportPath(importerId, resolve(dirname(baseFile), importPath))
    : importPath;
}

export function composeImportPath(importerId: string, targetFile: string) {
  const relativePath = relative(dirname(importerId), targetFile);
  const normalized = relativePath.split(sep).join('/');
  return normalized.startsWith('.') ? normalized : `./${normalized}`;
}

export function resolvePrecreatedOptionsImportPath(
  importerId: string,
  configuredModule: string,
  resolvedFile: string | null,
  importExtension = ''
) {
  if (!isPathLikeSpecifier(configuredModule)) return configuredModule;
  if (!resolvedFile) {
    return applyConfiguredImportExtension(configuredModule, importExtension);
  }
  const configuredModuleBase = stripQueryAndHash(configuredModule);
  const configuredModuleSuffix = configuredModule.slice(
    configuredModuleBase.length
  );
  const emittedPath = composeResolvedSourceImportPath(importerId, resolvedFile);
  const importPath =
    emittedPath === configuredModuleBase
      ? configuredModule
      : `${emittedPath}${configuredModuleSuffix}`;
  return applyConfiguredImportExtension(importPath, importExtension);
}

export function normalizeResolvedId(resolvedId: string) {
  const withoutQuery = stripQueryAndHash(resolvedId);
  return normalize(withoutQuery);
}

export function stripQueryAndHash(filePath: string) {
  const queryIndex = filePath.search(/[?#]/);
  return queryIndex >= 0 ? filePath.slice(0, queryIndex) : filePath;
}

export function composeResolvedSourceImportPath(
  importerId: string,
  targetFile: string
) {
  const composed = composeImportPath(importerId, targetFile);
  return stripIndexSourceExtension(stripSourceExtension(composed));
}

export function composeServiceOperationImportPath(
  moduleSpecifierBase: string,
  servicesDir: string,
  serviceImportPath: string,
  importExtension = ''
) {
  return applyConfiguredImportExtension(
    joinImportPathSegments(
      moduleSpecifierBase,
      normalizeImportSubpathSegment(servicesDir),
      normalizeImportSubpathSegment(
        stripIndexSourceExtension(stripSourceExtension(serviceImportPath))
      )
    ),
    importExtension
  );
}

export function applyConfiguredImportExtension(
  importPath: string,
  importExtension: string
) {
  if (!importExtension) return importPath;
  if (!isPathLikeSpecifier(importPath)) return importPath;
  const suffixIndex = importPath.search(/[?#]/);
  const basePath =
    suffixIndex >= 0 ? importPath.slice(0, suffixIndex) : importPath;
  const suffix = suffixIndex >= 0 ? importPath.slice(suffixIndex) : '';
  if (basePath.endsWith(importExtension)) return importPath;
  return `${stripSourceExtension(basePath)}${importExtension}${suffix}`;
}

export function stripSourceExtension(importPath: string) {
  return importPath.replace(/\.(?:[cm]?[jt]sx?)$/, '');
}

export function stripIndexSourceExtension(importPath: string) {
  return importPath.replace(/\/index$/, '');
}

function isPathLikeSpecifier(specifier: string) {
  return specifier.startsWith('.') || isAbsolute(specifier);
}

function joinImportPathSegments(...segments: string[]) {
  const [firstSegment, ...remainingSegments] = segments;
  return [
    firstSegment.replace(/\/+$/, ''),
    ...remainingSegments.map(normalizeImportSubpathSegment),
  ].join('/');
}

function normalizeImportSubpathSegment(segment: string) {
  return segment.replace(/^\.?\//, '').replace(/\/+$/, '');
}
