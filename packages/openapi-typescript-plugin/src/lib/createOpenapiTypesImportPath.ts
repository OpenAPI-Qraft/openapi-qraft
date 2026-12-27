import { stripTypeScriptExtension } from '@qraft/plugin/lib/generatedFilename';

/**
 * Create the import path for the OpenAPI types file.
 * @param openapiTypesFileName The file name of the OpenAPI types file. Eg: `schema.d.ts`
 * @param explicitImportExtensions Whether to include explicit `.js` extensions in the import path.
 */
export function createOpenapiTypesImportPath(
  openapiTypesFileName: string,
  explicitImportExtensions: '.ts' | '.js' | undefined
) {
  if (openapiTypesFileName.endsWith('.d.ts'))
    return `../${stripTypeScriptExtension(openapiTypesFileName)}.d.ts`;

  return explicitImportExtensions
    ? `../${stripTypeScriptExtension(openapiTypesFileName)}${explicitImportExtensions}`
    : `../${openapiTypesFileName}`;
}
