import { QraftCliError } from '@qraft/plugin';
import { createServicePathMatch } from './createServicePathMatch.js';
import { getOperationIdName } from './open-api/getOperationName.js';
import { OpenAPIService } from './open-api/OpenAPIService.js';
import {
  OperationGlobMethods,
  parseOperationGlobs,
} from './parseOperationGlobs.js';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';
import {
  formatAmbiguousLegacyColonSeparatorWarning,
  hasArrowSeparator,
  splitOnArrowSeparator,
} from './splitOperationOptionEntry.js';

export const processOperationNameModifierOption = (
  modifiers: OperationNameModifier[],
  services: OpenAPIService[]
) => {
  if (!modifiers.length)
    return {
      errors: [],
      services,
    };

  const availableOperationNameModifiers = modifiers.map((modifier) => ({
    ...modifier,
    isPathMatch: createServicePathMatch(
      splitCommaSeparatedGlobs(modifier.pathGlobs)
    ),
  }));

  type ServiceName = string;
  type ReplacedOperationName = string;
  type OriginalOperationName = string;

  const serviceOperationReplacements = new Map<
    ServiceName,
    Map<
      ReplacedOperationName,
      Map<OriginalOperationName, OperationNameModifier[]>
    >
  >();

  const processedOperationNameModifiers = new Set<(typeof modifiers)[number]>();

  const replacedOperationNamesServices = services.map((service) => {
    const operationReplacements = new Map<
      ReplacedOperationName,
      Map<OriginalOperationName, OperationNameModifier[]>
    >();
    serviceOperationReplacements.set(service.name, operationReplacements);

    return {
      ...service,
      operations: service.operations.map((operation) => {
        const operationNameModifiers = availableOperationNameModifiers.filter(
          (modifier) =>
            modifier.isPathMatch(operation.path) &&
            (modifier.methods === undefined ||
              modifier.methods.includes(operation.method)) &&
            normalizeOperationNameModifierRegex(
              modifier.operationNameModifierRegex
            ).test(operation.name)
        );

        const replacedOperationName = getOperationIdName(
          operationNameModifiers.reduce((operationNameAcc, modifier) => {
            processedOperationNameModifiers.add(modifier);

            return operationNameAcc.replace(
              normalizeOperationNameModifierRegex(
                modifier.operationNameModifierRegex
              ),
              modifier.operationNameModifierReplace
            );
          }, operation.name)
        );

        if (replacedOperationName !== operation.name) {
          if (!operationReplacements.has(replacedOperationName))
            operationReplacements.set(replacedOperationName, new Map());
          operationReplacements.get(replacedOperationName)?.set(
            operation.name,
            operationNameModifiers.map(
              ({ isPathMatch: _, ...operationModifiersRest }) =>
                operationModifiersRest
            )
          );

          return { ...operation, name: replacedOperationName };
        }

        return operation;
      }),
    };
  });

  const errors: Array<
    | {
        type: 'conflictingOperationNameModifier';
        serviceName: string;
        replacedOperationName: string;
        originalOperationName: string | undefined;
        modifiers: OperationNameModifier[];
      }
    | {
        type: 'unusedOperationNameModifier';
        modifier: OperationNameModifier;
      }
  > = Array.from(serviceOperationReplacements).flatMap(
    ([serviceName, modifiedOperations]) =>
      Array.from(modifiedOperations).flatMap(
        ([replacedOperationName, operationModifierMap]) => {
          if (operationModifierMap.size > 1) {
            return Array.from(operationModifierMap).map(
              ([originalOperationName, modifiers]) => ({
                type: 'conflictingOperationNameModifier',
                serviceName,
                replacedOperationName,
                originalOperationName,
                modifiers,
              })
            );
          }

          const [originalOperationName, modifiers] =
            Array.from(operationModifierMap).at(0) ?? [];

          if (modifiers && modifiers.length > 1) {
            return [
              {
                type: 'conflictingOperationNameModifier',
                serviceName,
                replacedOperationName,
                originalOperationName,
                modifiers,
              },
            ];
          }

          return [];
        }
      )
  );

  availableOperationNameModifiers.forEach((modifier) => {
    if (!processedOperationNameModifiers.has(modifier)) {
      errors.push({
        type: 'unusedOperationNameModifier',
        modifier: {
          methods: modifier.methods,
          pathGlobs: modifier.pathGlobs,
          operationNameModifierRegex: modifier.operationNameModifierRegex,
          operationNameModifierReplace: modifier.operationNameModifierReplace,
        },
      });
    }
  });

  return {
    errors,
    services: replacedOperationNamesServices,
  };
};

function normalizeOperationNameModifierRegex(regex: string): RegExp {
  try {
    return new RegExp(regex, 'g');
  } catch (error) {
    throw new QraftCliError(
      `Invalid regular expression '${regex}' in --operation-name-modifier: ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER', cause: error }
    );
  }
}

export type OperationNameModifier = {
  methods: OperationGlobMethods[] | undefined;
  /**
   * Glob pattern to match service paths, eg: `/foo,/bar/**`
   */
  pathGlobs: string;
  /**
   * Regular expression to match operation names
   */
  operationNameModifierRegex: string;
  /**
   * Replacement string for matched operation names
   */
  operationNameModifierReplace: string;
};

/**
 * Parses the given options string into a structured format.
 *
 * @param optionItems - The configuration string to parse. Eg. `/foo,/bar/** => post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ => createOne`.
 * @returns The parsed configuration.
 * @throws {QraftCliError} When an option entry does not match `<operationPattern> => <regex> => <replacement>` (or legacy `<operationPattern>:<regex> ==> <replacement>`) or contains an invalid regular expression.
 *
 * @example
 * ```ts
 * const parsedConfig = parseOperationNameModifier("/foo,/bar/** => post[A-Z][A-Za-z]+sId[A-Z][A-Za-z]+ => createOne");
 * ```
 */
export function parseOperationNameModifier(
  ...optionItems: string[]
): OperationNameModifier[] {
  const { items, warnings } =
    parseOperationNameModifierWithWarnings(optionItems);
  for (const warning of warnings) {
    console.warn(warning);
  }
  return items;
}

/**
 * Parses `--operation-name-modifier` entries and collects any legacy-separator
 * warnings so CLI callers can route them through `TaskReporter`.
 *
 * @returns Parsed modifier entries and collected warning strings.
 * @throws {QraftCliError} When an option entry has an invalid format, path glob, or regular expression.
 */
export function parseOperationNameModifierWithWarnings(
  optionItems: readonly string[]
): {
  items: OperationNameModifier[];
  warnings: string[];
} {
  const globOperationNameModifierMap: Array<OperationNameModifier> = [];
  const warnings: string[] = [];

  for (const optionItem of optionItems) {
    const {
      operationGlobsRaw,
      patternRegex,
      patternReplace,
      ambiguousLegacyColon,
    } = parseOperationNameModifierEntry(optionItem);

    const { methods, pathGlobs } = parseOperationGlobs(operationGlobsRaw);

    if (!splitCommaSeparatedGlobs(pathGlobs).length)
      throw new QraftCliError(
        `Invalid path glob: ${pathGlobs} in --operation-name-modifier. Must be a comma-separated list of globs.`,
        { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
      );

    normalizeOperationNameModifierRegex(patternRegex);

    if (ambiguousLegacyColon) {
      warnings.push(
        formatAmbiguousLegacyColonSeparatorWarning({
          optionName: '--operation-name-modifier',
          rawEntry: optionItem,
          suggestedEntry: `${operationGlobsRaw} => ${patternRegex} => ${patternReplace}`,
        })
      );
    }

    globOperationNameModifierMap.push({
      methods,
      pathGlobs,
      operationNameModifierRegex: patternRegex,
      operationNameModifierReplace: patternReplace,
    });
  }

  return {
    items: globOperationNameModifierMap,
    warnings,
  };
}

function parseOperationNameModifierEntry(optionItem: string): {
  operationGlobsRaw: string;
  patternRegex: string;
  patternReplace: string;
  ambiguousLegacyColon: boolean;
} {
  const arrowParts = splitOnArrowSeparator(optionItem);
  if (arrowParts) {
    const [rawOperationGlobs, modifierPart] = arrowParts;
    const operationGlobsRaw = rawOperationGlobs.trim();
    const regexAndReplacement = splitModifierRegexAndReplacement(modifierPart);

    if (!operationGlobsRaw || !regexAndReplacement) {
      throw new QraftCliError(
        `Invalid operation name modifier: ${optionItem} (in --operation-name-modifier). Expected '<operationPattern> => <regex> => <replacement>'.`,
        { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
      );
    }

    const patternRegex = regexAndReplacement[0].trim();
    const patternReplace = regexAndReplacement[1].trim();
    if (!patternRegex || hasArrowSeparator(patternReplace)) {
      throw new QraftCliError(
        `Invalid operation name modifier: ${optionItem} (in --operation-name-modifier). Expected '<operationPattern> => <regex> => <replacement>'.`,
        { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
      );
    }

    return {
      operationGlobsRaw,
      patternRegex,
      patternReplace,
      ambiguousLegacyColon: false,
    };
  }

  const legacyReplaceIndex = optionItem.indexOf('==>');
  if (legacyReplaceIndex === -1) {
    throw new QraftCliError(
      `Invalid operation name modifier: ${optionItem} (in --operation-name-modifier). Expected '<operationPattern> => <regex> => <replacement>'.`,
      { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
    );
  }

  const beforeReplace = optionItem.slice(0, legacyReplaceIndex);
  const patternReplace = optionItem
    .slice(legacyReplaceIndex + '==>'.length)
    .trim();
  const topLevelColonIndices = findTopLevelColonIndices(beforeReplace);
  const splitColonIndex = topLevelColonIndices.at(-1);

  if (splitColonIndex === undefined) {
    throw new QraftCliError(
      `Invalid operation name modifier: ${optionItem} (in --operation-name-modifier). Expected '<operationPattern> => <regex> => <replacement>'.`,
      { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
    );
  }

  const operationGlobsRaw = beforeReplace.slice(0, splitColonIndex).trim();
  const patternRegex = beforeReplace.slice(splitColonIndex + 1).trim();
  if (!operationGlobsRaw || !patternRegex) {
    throw new QraftCliError(
      `Invalid operation name modifier: ${optionItem} (in --operation-name-modifier). Expected '<operationPattern> => <regex> => <replacement>'.`,
      { code: 'ERR_INVALID_OPERATION_NAME_MODIFIER' }
    );
  }

  return {
    operationGlobsRaw,
    patternRegex,
    patternReplace,
    ambiguousLegacyColon: topLevelColonIndices.length > 1,
  };
}

function findTopLevelColonIndices(value: string): number[] {
  const indices: number[] = [];
  let parenDepth = 0;
  let inCharClass = false;
  let escaped = false;

  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      escaped = true;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
    } else if (ch === '(') {
      parenDepth += 1;
    } else if (ch === ')') {
      if (parenDepth > 0) {
        parenDepth -= 1;
      }
    } else if (ch === ':' && parenDepth === 0) {
      indices.push(i);
    }
  }

  return indices;
}

function splitModifierRegexAndReplacement(
  modifierPart: string
): [regex: string, replacement: string] | undefined {
  const arrowParts = splitOnArrowSeparator(modifierPart);
  if (arrowParts) {
    return arrowParts;
  }

  const legacyReplaceIndex = modifierPart.indexOf('==>');
  if (legacyReplaceIndex === -1) {
    return undefined;
  }

  return [
    modifierPart.slice(0, legacyReplaceIndex),
    modifierPart.slice(legacyReplaceIndex + '==>'.length),
  ];
}
