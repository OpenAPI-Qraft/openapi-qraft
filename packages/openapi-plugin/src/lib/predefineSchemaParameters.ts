import type {
  OpenAPI3,
  PathItemObject,
  ReferenceObject,
} from 'openapi-typescript';
import { QraftCliError } from '@qraft/plugin';
import { OperationObject, ParameterObject } from 'openapi-typescript';
import { createServicePathMatch } from './createServicePathMatch.js';
import { replaceRefParametersWithComponent } from './open-api/replaceRefParametersWithComponent.js';
import {
  OperationGlobMethods,
  parseOperationGlobs,
} from './parseOperationGlobs.js';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';
import {
  formatAmbiguousLegacyColonSeparatorWarning,
  hasArrowSeparator,
  splitOperationOptionEntry,
} from './splitOperationOptionEntry.js';

export function predefineSchemaParameters(
  schema: OpenAPI3,
  predefinedParametersGlobs: PredefinedParametersGlob[]
): OpenAPI3 {
  const predefinedSchemaPaths: typeof schema.paths = {};

  for (const path in schema.paths) {
    if (!Object.prototype.hasOwnProperty.call(schema.paths, path)) continue;

    const service = schema.paths[path];

    assertIsPathItemObject(service);

    predefinedSchemaPaths[path] = { ...service };

    for (const _method in service) {
      const method = _method as keyof typeof service;
      if (!Object.prototype.hasOwnProperty.call(service, method)) continue;

      const operation = service[method];
      assertIsOperationObject(operation);

      for (const predefinedParametersGlob of predefinedParametersGlobs) {
        if (!predefinedParametersGlob.paths.includes(path)) {
          continue;
        }

        const predefinedPathItem = predefinedSchemaPaths[path];
        if (predefinedPathItem) assertIsPathItemObject(predefinedPathItem);
        const predefinedOperation = predefinedPathItem?.[method];
        if (predefinedOperation) assertIsOperationObject(predefinedOperation);

        const operationParameters = replaceRefParametersWithComponent(
          predefinedOperation?.parameters ?? operation.parameters,
          schema
        );

        const predefinedParameters = operationParameters?.map(
          (operationParameter) => {
            if (
              findPredefinedOperationParameter(
                operationParameter,
                predefinedParametersGlob.parameters
              )
            ) {
              return {
                ...operationParameter,
                required: false,
              };
            }

            return operationParameter;
          }
        );

        Object.assign(predefinedSchemaPaths[path], {
          [method]: {
            ...operation,
            parameters: predefinedParameters,
          },
        });
      }
    }
  }

  return {
    ...schema,
    paths: predefinedSchemaPaths,
  };
}

/**
 * Parses the given configuration string into a structured format.
 *
 * @param optionItems - The configuration string to parse. Eg. `/foo,/bar/** => header.x-monite-version,query.x-api-key`.
 * @returns The parsed configuration.
 * @throws {QraftCliError} When an entry has an empty operation pattern, duplicate path, or an invalid parameter location prefix.
 *
 * @example
 * ```ts
 * const parsedConfig = parseOperationPredefinedParametersOption("/foo,/bar/** => header.x-monite-version,query.x-api-key");
 * ```
 */
export function parseOperationPredefinedParametersOption(
  ...optionItems: string[]
): ParsedPredefinedParametersOption[] {
  const { items, warnings } =
    parseOperationPredefinedParametersOptionWithWarnings(optionItems);
  for (const warning of warnings) {
    console.warn(warning);
  }
  return items;
}

/**
 * Parses `--operation-predefined-parameters` entries and collects any
 * legacy-separator warnings so CLI callers can route them through `TaskReporter`.
 *
 * @returns Parsed entries and collected warning strings.
 * @throws {QraftCliError} When an entry has an invalid format, duplicate path, or invalid option type.
 */
export function parseOperationPredefinedParametersOptionWithWarnings(
  optionItems: readonly string[]
): {
  items: ParsedPredefinedParametersOption[];
  warnings: string[];
} {
  const globParametersMap = new Map<string, ParsedPredefinedParametersOption>();
  const warnings: string[] = [];

  for (const optionItem of optionItems) {
    const splitResult = splitOperationOptionEntry(optionItem, {
      legacyColonStrategy: 'first',
    });
    const operationGlobsRaw = splitResult.left;
    const parameterGlobs = splitResult.right ?? '';

    if (
      (splitResult.separator !== 'none' && !operationGlobsRaw.trim()) ||
      hasArrowSeparator(parameterGlobs)
    ) {
      throw new QraftCliError(
        `Invalid operation predefined parameters: '${optionItem}' in --operation-predefined-parameters. Expected '<operationPattern> => <params>'.`,
        { code: 'ERR_INVALID_PREDEFINED_PARAMETERS' }
      );
    }

    const parameters: Record<'header' | 'query' | 'cookie', string[]> = {
      header: [],
      query: [],
      cookie: [],
    };

    if (parameterGlobs) {
      splitCommaSeparatedGlobs(parameterGlobs).forEach((option) => {
        const [type, key] = option.split('.').map((s) => s.trim());

        if (type !== 'header' && type !== 'query' && type !== 'cookie')
          throw new QraftCliError(
            `Invalid option type: ${type} in ${option}. Must be one of 'header', 'query', or 'cookie' (check --operation-predefined-parameters)`,
            { code: 'ERR_INVALID_PREDEFINED_PARAMETERS' }
          );

        if (!parameters[type].includes(key)) parameters[type].push(key);
      });
    }

    const { pathGlobs, methods: methodList } =
      parseOperationGlobs(operationGlobsRaw);

    const methods = methodList ? methodList.join(',') : '';

    const globKey = `${methods}${pathGlobs}`;

    if (globParametersMap.has(globKey)) {
      throw new QraftCliError(
        `Duplicate path: ${methods ? methods + ' ' : ''}${pathGlobs} in config string. Check --operation-predefined-parameters.`,
        { code: 'ERR_INVALID_PREDEFINED_PARAMETERS' }
      );
    }

    if (splitResult.ambiguousLegacyColon) {
      warnings.push(
        formatAmbiguousLegacyColonSeparatorWarning({
          optionName: '--operation-predefined-parameters',
          rawEntry: optionItem,
          suggestedEntry: `${operationGlobsRaw.trim()} => ${parameterGlobs.trim()}`,
        })
      );
    }

    globParametersMap.set(globKey, {
      parameters: Object.entries(parameters).flatMap(([inLocation, names]) =>
        names.map((name) => ({ in: inLocation as ParameterObject['in'], name }))
      ),
      methods: methodList,
      pathGlobs,
    });
  }

  return {
    items: Array.from(globParametersMap.values()),
    warnings,
  };
}

export function createPredefinedParametersGlobs(
  schema: OpenAPI3,
  predefinedParameters: ParsedPredefinedParametersOption[]
): Array<PredefinedParametersGlob> {
  const predefinedParametersGlobMap = new Map<
    string,
    PredefinedParametersGlob
  >();

  const servicePredefinedParametersList = predefinedParameters.map(
    ({ pathGlobs, parameters, methods }) => {
      const globs = splitCommaSeparatedGlobs(pathGlobs);
      if (!globs.length)
        throw new QraftCliError(
          `Invalid path glob: ${pathGlobs} in --operation-predefined-parameters. Must be a comma-separated list of globs.`,
          { code: 'ERR_INVALID_PREDEFINED_PARAMETERS' }
        );

      return {
        methods,
        pathGlobs,
        parameters,
        isPathMatch: createServicePathMatch(globs),
      };
    }
  );

  for (const path in schema.paths) {
    if (!Object.prototype.hasOwnProperty.call(schema.paths, path)) continue;
    for (const {
      methods,
      pathGlobs,
      parameters: parametersToPredefine,
      isPathMatch,
    } of servicePredefinedParametersList) {
      if (!isPathMatch(path)) continue;

      const service = schema.paths[path];

      assertIsPathItemObject(service);

      for (const _method in service) {
        const method = _method as OperationGlobMethods;
        if (!Object.prototype.hasOwnProperty.call(service, method)) continue;
        if (
          methods !== undefined &&
          !methods.includes(method as OperationGlobMethods)
        )
          continue;

        const operation = service[method];

        if (!operation) continue;

        assertIsOperationObject(operation);

        const operationParameters = replaceRefParametersWithComponent(
          // @ts-expect-error the issue with custom OpenAPISchemaType
          operation.parameters,
          schema
        );

        const predefinedParametersGlobKey = createOperationGlobsKey(
          pathGlobs,
          methods
        );

        if (!predefinedParametersGlobMap.has(predefinedParametersGlobKey))
          predefinedParametersGlobMap.set(predefinedParametersGlobKey, {
            methods: [],
            paths: [],
            parameters: [],
            errors: [],
            pathGlobs,
          });

        const predefinedPathGlob = predefinedParametersGlobMap.get(
          predefinedParametersGlobKey
        );

        if (!predefinedPathGlob)
          throw new Error('predefinedPathGlob not found');

        for (const parameterSchemaToPredefine of parametersToPredefine) {
          const parameterToPredefine = findPredefinedOperationParameter(
            parameterSchemaToPredefine,
            // @ts-expect-error the issue with custom OpenAPISchemaType
            operationParameters
          );

          if (
            !predefinedPathGlob.methods?.includes(
              method as OperationGlobMethods
            )
          ) {
            predefinedPathGlob.methods.push(method);
          }

          if (!parameterToPredefine) {
            predefinedPathGlob.errors.push(
              `Missing predefined parameter '${parameterSchemaToPredefine.in}' '${parameterSchemaToPredefine.name}' in '${method} ${path}' in '${pathGlobs}'`
            );

            continue;
          }

          const existingParameterToPredefine = findPredefinedOperationParameter(
            parameterToPredefine,
            predefinedPathGlob.parameters
          );

          if (existingParameterToPredefine) {
            if (
              !shallowEqualParameterTypes(
                parameterToPredefine,
                existingParameterToPredefine
              )
            ) {
              predefinedPathGlob.errors.push(
                `Parameter '${parameterSchemaToPredefine.in}' '${parameterToPredefine.name}' in '${method} ${path}' has conflicting types with predefined parameter '${parameterToPredefine.name}' in '${pathGlobs}'`
              );
            } else {
              if (!predefinedPathGlob.paths.includes(path))
                predefinedPathGlob.paths.push(path);
            }
          } else {
            predefinedPathGlob.parameters.push(parameterToPredefine);
            if (!predefinedPathGlob.paths.includes(path))
              predefinedPathGlob.paths.push(path);
          }
        }
      }
    }
  }

  predefinedParameters.forEach(({ pathGlobs, methods }) => {
    const predefinedParametersGlobKey = createOperationGlobsKey(
      pathGlobs,
      methods
    );
    if (!predefinedParametersGlobMap.has(predefinedParametersGlobKey)) {
      predefinedParametersGlobMap.set(predefinedParametersGlobKey, {
        methods: methods ?? [],
        paths: [],
        parameters: [],
        errors: [`No matching paths found for '${pathGlobs}'`],
        pathGlobs,
      });
    }
  });

  return Array.from(predefinedParametersGlobMap.values());

  function createOperationGlobsKey(
    pathGlobs: string,
    methods: OperationGlobMethods[] | undefined
  ) {
    return `${methods?.join(',')}${pathGlobs}`;
  }
}

function findPredefinedOperationParameter(
  parameterSchemaToPredefine: { in: string; name: string },
  operationParameters: Array<ParameterObject>
) {
  return operationParameters.find(
    (operationParameter) =>
      operationParameter.in === parameterSchemaToPredefine.in &&
      operationParameter.name === parameterSchemaToPredefine.name
  );
}

function shallowEqualParameterTypes(a: ParameterObject, b: ParameterObject) {
  if ('schema' in a || 'schema' in b)
    return 'schema' in a && 'schema' in b && a.schema?.type === b.schema?.type;
}

function assertIsPathItemObject(
  pathItem: PathItemObject | ReferenceObject
): asserts pathItem is PathItemObject {
  if ('$ref' in pathItem) {
    throw new QraftCliError(
      `Expected a PathItemObject, but got a ReferenceObject: ${pathItem}`,
      { code: 'ERR_INVALID_SCHEMA' }
    );
  }
}

export function assertIsOperationObject(
  operationItem: OperationObject | ReferenceObject
): asserts operationItem is OperationObject {
  if ('$ref' in operationItem) {
    throw new QraftCliError(
      `Expected a OperationObject, but got a ReferenceObject: ${operationItem}`,
      { code: 'ERR_INVALID_SCHEMA' }
    );
  }
}

type ParsedPredefinedParametersOption = {
  methods: OperationGlobMethods[] | undefined;
  pathGlobs: string;
  parameters: Pick<ParameterObject, 'in' | 'name'>[];
};

export type PredefinedParametersGlob = {
  methods: OperationGlobMethods[];
  paths: string[];
  parameters: Pick<ParameterObject, 'in' | 'name'>[];
  errors: string[];
  pathGlobs: string;
};
