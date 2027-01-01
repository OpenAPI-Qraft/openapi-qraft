import type {
  AsyncAPIContext,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import { QraftCliError } from '@qraft/plugin';
import {
  addJSDocComment,
  BOOLEAN,
  createRef,
  getEntries,
  NEVER,
  NULL,
  NUMBER,
  QUESTION_TOKEN,
  STRING,
  tsArrayLiteralExpression,
  tsEnum,
  tsIntersection,
  tsIsPrimitive,
  tsLiteral,
  tsModifiers,
  tsNullable,
  tsPropertyIndex,
  tsRecord,
  tsUnion,
  tsWithRequired,
  UNDEFINED,
  UNKNOWN,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildEnumValuesRefType,
  buildLocalRefType,
  parseLocalJsonPointer,
} from '../utils/json-pointer.js';
import {
  isMultiFormatSchemaObject,
  unwrapMultiFormatSchema,
} from '../utils/multi-format-schema.js';
import { isSchemaPropertyRequired } from '../utils/schema-optionality.js';
import { isDeprecatedEntry } from '../utils/ts.js';

export interface TransformSchemaOptions {
  path?: string;
  schema?: SchemaObject | ReferenceObject;
  ctx: AsyncAPIContext;
}

export default function transformSchemaObject(
  schemaObject: SchemaObject | ReferenceObject,
  options: TransformSchemaOptions
): ts.TypeNode {
  return transformSchemaObjectInternal(schemaObject, options, false).type;
}

/**
 * Transforms a schema or `$ref` at a property signature site, applying `ctx.transform` once
 * and returning any custom `questionToken` override alongside the resulting type node.
 *
 * @returns The transformed `type` node and `questionToken` flag from `ctx.transform`.
 */
export function transformSchemaObjectWithQuestionToken(
  schemaObject: SchemaObject | ReferenceObject,
  options: TransformSchemaOptions
): { type: ts.TypeNode; questionToken: boolean } {
  return transformSchemaObjectInternal(schemaObject, options, true);
}

function transformSchemaObjectInternal(
  schemaObject: SchemaObject | ReferenceObject,
  options: TransformSchemaOptions,
  allowQuestionToken: boolean
): { type: ts.TypeNode; questionToken: boolean } {
  let type: ts.TypeNode;
  let questionToken = false;

  const customTransform = applyCustomTransform(schemaObject, options);
  if (customTransform) {
    type = customTransform.type;
    questionToken = customTransform.questionToken;
    if (
      type !== UNKNOWN &&
      typeof schemaObject === 'object' &&
      schemaObject !== null &&
      !('$ref' in schemaObject) &&
      (schemaObject.nullable ||
        (Array.isArray(schemaObject.type) &&
          schemaObject.type.some(
            (entry) => entry === 'null' || entry === null
          )))
    ) {
      type = tsNullable([type]);
    }
    if (!allowQuestionToken && questionToken) {
      type = tsUnion([type, UNDEFINED]);
      questionToken = false;
    }
  } else {
    type = transformSchemaObjectWithComposition(schemaObject, options);
  }

  if (typeof options.ctx.postTransform === 'function') {
    const postTransformResult = options.ctx.postTransform(type, options);
    if (postTransformResult) {
      type = postTransformResult;
    }
  }

  return { type, questionToken };
}

function applyCustomTransform(
  schemaObject: SchemaObject | ReferenceObject,
  options: TransformSchemaOptions
): { type: ts.TypeNode; questionToken: boolean } | undefined {
  if (
    typeof options.ctx.transform !== 'function' ||
    !schemaObject ||
    typeof schemaObject !== 'object' ||
    Array.isArray(schemaObject)
  ) {
    return undefined;
  }

  const result = options.ctx.transform(schemaObject as SchemaObject, options);
  if (!result || typeof result !== 'object') {
    return undefined;
  }

  if ('schema' in result) {
    return {
      type: result.schema,
      questionToken: Boolean(result.questionToken),
    };
  }

  return { type: result, questionToken: false };
}

function transformSchemaObjectWithComposition(
  schemaObject: SchemaObject | ReferenceObject,
  options: TransformSchemaOptions
): ts.TypeNode {
  if (!schemaObject) {
    return NEVER;
  }
  if ((schemaObject as unknown) === true) {
    return UNKNOWN;
  }
  if (Array.isArray(schemaObject) || typeof schemaObject !== 'object') {
    throw new QraftCliError(
      `Expected SchemaObject, received ${Array.isArray(schemaObject) ? 'Array' : typeof schemaObject} at ${options.path}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  if ('$ref' in schemaObject) {
    return buildLocalRefType(schemaObject.$ref, options.ctx);
  }

  if (isMultiFormatSchemaObject(schemaObject)) {
    const unwrapped = unwrapMultiFormatSchema(schemaObject);
    if (!unwrapped.supported) {
      return UNKNOWN;
    }

    return transformSchemaObject(
      unwrapped.schema as SchemaObject | ReferenceObject,
      {
        ...options,
        schema: unwrapped.schema as SchemaObject | ReferenceObject,
      }
    );
  }

  if (schemaObject.const !== undefined) {
    return schemaObject.const === null ? NULL : tsLiteral(schemaObject.const);
  }

  if (
    Array.isArray(schemaObject.enum) &&
    (!('type' in schemaObject) || schemaObject.type !== 'object') &&
    !('properties' in schemaObject) &&
    !('additionalProperties' in schemaObject)
  ) {
    if (
      options.ctx.enum &&
      schemaObject.enum.every(
        (v) => typeof v === 'string' || typeof v === 'number' || v === null
      )
    ) {
      const pointer = parseLocalJsonPointer(options.path ?? '') ?? [];
      const enumName = pointer.join('/').replace('components/schemas', '');
      const metadata = schemaObject.enum.map((_, i) => ({
        name:
          schemaObject['x-enum-varnames']?.[i] ??
          schemaObject['x-enumNames']?.[i],
        description:
          schemaObject['x-enum-descriptions']?.[i] ??
          schemaObject['x-enumDescriptions']?.[i],
      }));

      let hasNull = false;
      const validSchemaEnums = schemaObject.enum.filter((enumValue) => {
        if (enumValue === null) {
          hasNull = true;
          return false;
        }
        return true;
      });
      const enumType = tsEnum(
        enumName,
        validSchemaEnums as (string | number)[],
        metadata,
        {
          shouldCache: options.ctx.dedupeEnums,
          export: true,
        }
      );
      if (!options.ctx.injectFooter.includes(enumType)) {
        options.ctx.injectFooter.push(enumType);
      }
      const ref = ts.factory.createTypeReferenceNode(enumType.name);
      return hasNull ? tsUnion([ref, NULL]) : ref;
    }
    const enumType = schemaObject.enum.map(tsLiteral);
    if (
      (Array.isArray(schemaObject.type) &&
        schemaObject.type.includes('null')) ||
      schemaObject.nullable
    ) {
      enumType.push(NULL);
    }

    const unionType = tsUnion(enumType);

    if (
      options.ctx.enumValues &&
      schemaObject.enum.every(
        (v) => typeof v === 'string' || typeof v === 'number'
      )
    ) {
      const pointer = parseLocalJsonPointer(options.path ?? '') ?? [];
      const enumValuesVariableName = `${pointer
        .join('/')
        .replace('components/schemas', '')}Values`;
      const { cleanedPointer, extractProperties } =
        createEnumValuesRefOptions(pointer);

      const enumValuesArray = tsArrayLiteralExpression(
        enumValuesVariableName,
        buildEnumValuesRefType(cleanedPointer, extractProperties),
        schemaObject.enum as (string | number)[],
        {
          export: true,
          readonly: true,
          injectFooter: options.ctx.injectFooter,
        }
      );

      options.ctx.injectFooter.push(enumValuesArray);
    }

    return unionType;
  }

  let typeArrayCoreType: ts.TypeNode | undefined;
  let typeArrayHasNull = false;

  if (Array.isArray(schemaObject.type)) {
    const { nullable: _nullable, ...branchBase } = schemaObject;
    const nonNullTypes: string[] = [];

    for (const typeEntry of schemaObject.type) {
      if (typeEntry === 'null' || typeEntry === null) {
        typeArrayHasNull = true;
      } else {
        nonNullTypes.push(typeEntry);
      }
    }

    const shouldBeNullable = typeArrayHasNull || Boolean(schemaObject.nullable);

    if (nonNullTypes.length === 0) {
      return shouldBeNullable ? NULL : NEVER;
    }

    if (nonNullTypes.length === 1) {
      const nonNullType = transformSchemaObject(
        { ...branchBase, type: nonNullTypes[0] } as SchemaObject,
        options
      );
      return shouldBeNullable ? tsUnion([nonNullType, NULL]) : nonNullType;
    }

    const {
      allOf: _allOf,
      anyOf: _anyOf,
      oneOf: _oneOf,
      ...typeOnlyBase
    } = branchBase;
    typeArrayCoreType = tsUnion(
      nonNullTypes.map((typeEntry) =>
        transformSchemaObject(
          { ...typeOnlyBase, type: typeEntry } as SchemaObject,
          options
        )
      )
    );
  }

  function collectUnionCompositions(
    items: (SchemaObject | ReferenceObject)[],
    unionKey: 'anyOf' | 'oneOf'
  ) {
    const output: ts.TypeNode[] = [];
    for (let index = 0; index < items.length; index++) {
      output.push(
        transformSchemaObject(items[index], {
          ...options,
          path: createRef([options.path, unionKey, String(index)]),
        })
      );
    }
    return output;
  }

  function collectAllOfCompositions(
    items: (SchemaObject | ReferenceObject)[],
    required?: string[]
  ): ts.TypeNode[] {
    const output: ts.TypeNode[] = [];
    for (const item of items) {
      let itemType: ts.TypeNode;
      if ('$ref' in item) {
        itemType = transformSchemaObject(item, options);
        const resolved = options.ctx.resolve<SchemaObject>(item.$ref);
        if (
          resolved &&
          typeof resolved === 'object' &&
          'properties' in resolved
        ) {
          const validRequired = (required ?? []).filter(
            (key) => !!resolved.properties?.[key]
          );
          if (validRequired.length) {
            itemType = tsWithRequired(
              itemType,
              validRequired,
              options.ctx.injectFooter
            );
          }
        }
      } else {
        const itemRequired = [...(required ?? [])];
        if (typeof item === 'object' && Array.isArray(item.required)) {
          itemRequired.push(...item.required);
        }
        itemType = transformSchemaObject(
          { ...item, required: itemRequired },
          options
        );
      }
      output.push(itemType);
    }
    return output;
  }

  let finalType: ts.TypeNode | undefined = undefined;

  const coreObjectType =
    typeArrayCoreType ?? transformSchemaObjectCore(schemaObject, options);
  const allOfType = collectAllOfCompositions(
    schemaObject.allOf ?? [],
    schemaObject.required
  );
  if (coreObjectType || allOfType.length) {
    const allOf: ts.TypeNode | undefined = allOfType.length
      ? tsIntersection(allOfType)
      : undefined;
    finalType = tsIntersection([
      ...(coreObjectType ? [coreObjectType] : []),
      ...(allOf ? [allOf] : []),
    ]);
  }

  const anyOfType = collectUnionCompositions(schemaObject.anyOf ?? [], 'anyOf');
  if (anyOfType.length) {
    finalType = tsUnion([...(finalType ? [finalType] : []), ...anyOfType]);
  }

  const oneOfType = collectUnionCompositions(
    schemaObject.oneOf ||
      ('type' in schemaObject &&
        schemaObject.type === 'object' &&
        (schemaObject.enum as (SchemaObject | ReferenceObject)[])) ||
      [],
    'oneOf'
  );
  if (oneOfType.length) {
    if (oneOfType.every(tsIsPrimitive)) {
      finalType = tsUnion([...(finalType ? [finalType] : []), ...oneOfType]);
    } else {
      finalType = tsIntersection([
        ...(finalType ? [finalType] : []),
        tsUnion(oneOfType),
      ]);
    }
  }

  if (!finalType) {
    if ('type' in schemaObject) {
      if (schemaObject.additionalProperties === false) {
        finalType = tsRecord(STRING, NEVER);
      } else if (options.ctx.additionalProperties) {
        finalType = createAdditionalPropertiesIndexNode(
          UNKNOWN,
          options.ctx.immutable
        );
      } else {
        finalType = tsRecord(
          STRING,
          options.ctx.emptyObjectsUnknown ? UNKNOWN : NEVER
        );
      }
    } else {
      finalType = UNKNOWN;
    }
  }

  if (finalType !== UNKNOWN && (schemaObject.nullable || typeArrayHasNull)) {
    finalType = tsNullable([finalType]);
  }

  return finalType;
}

function transformSchemaObjectCore(
  schemaObject: SchemaObject,
  options: TransformSchemaOptions
): ts.TypeNode | undefined {
  if ('type' in schemaObject && schemaObject.type) {
    if (schemaObject.type === 'null') {
      return NULL;
    }
    if (schemaObject.type === 'string') {
      return STRING;
    }
    if (schemaObject.type === 'number' || schemaObject.type === 'integer') {
      return NUMBER;
    }
    if (schemaObject.type === 'boolean') {
      return BOOLEAN;
    }

    if (schemaObject.type === 'array') {
      let itemType: ts.TypeNode = UNKNOWN;
      if (schemaObject.prefixItems) {
        itemType = ts.factory.createTupleTypeNode(
          schemaObject.prefixItems.map((item) =>
            transformSchemaObject(item, options)
          )
        );
      } else if (Array.isArray(schemaObject.items)) {
        itemType = ts.factory.createTupleTypeNode(
          (schemaObject.items as (SchemaObject | ReferenceObject)[]).map(
            (item) => transformSchemaObject(item, options)
          )
        );
      } else if (schemaObject.items === false) {
        itemType = NEVER;
      } else if (schemaObject.items) {
        if (
          hasKey(schemaObject.items, 'type') &&
          (schemaObject.items as SchemaObject).type === 'array'
        ) {
          itemType = ts.factory.createArrayTypeNode(
            transformSchemaObject(schemaObject.items as SchemaObject, options)
          );
        } else {
          itemType = transformSchemaObject(
            schemaObject.items as SchemaObject | ReferenceObject,
            options
          );
        }
      }

      const finalType =
        ts.isTupleTypeNode(itemType) || ts.isArrayTypeNode(itemType)
          ? itemType
          : ts.factory.createArrayTypeNode(itemType);

      return options.ctx.immutable
        ? ts.factory.createTypeOperatorNode(
            ts.SyntaxKind.ReadonlyKeyword,
            finalType
          )
        : finalType;
    }
  }

  const coreObjectType: ts.TypeElement[] = [];

  if (
    ('properties' in schemaObject &&
      schemaObject.properties &&
      Object.keys(schemaObject.properties).length) ||
    ('additionalProperties' in schemaObject &&
      schemaObject.additionalProperties) ||
    ('$defs' in schemaObject && schemaObject.$defs) ||
    ('definitions' in schemaObject && schemaObject.definitions)
  ) {
    if (Object.keys(schemaObject.properties ?? {}).length) {
      for (const [k, v] of getEntries(
        schemaObject.properties ?? {},
        options.ctx
      )) {
        if (
          v === null ||
          (typeof v !== 'object' && typeof v !== 'boolean') ||
          Array.isArray(v)
        ) {
          throw new QraftCliError(
            `${options.path}: invalid property ${k}. Expected Schema Object or boolean, got ${
              v === null ? 'null' : Array.isArray(v) ? 'Array' : typeof v
            }`,
            { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
          );
        }

        const { $ref, readOnly } =
          typeof v === 'object'
            ? {
                $ref: '$ref' in v && v.$ref,
                readOnly: 'readOnly' in v && v.readOnly,
              }
            : {};

        if (options.ctx.excludeDeprecated) {
          const resolved = $ref
            ? options.ctx.resolve<SchemaObject>($ref as string)
            : v;
          if (
            (resolved as SchemaObject)?.deprecated ||
            isDeprecatedEntry(v, options.ctx)
          ) {
            continue;
          }
        }
        const propOptions: TransformSchemaOptions = {
          ...options,
          path: createRef([options.path, k]),
        };
        const { type, questionToken } = transformSchemaObjectWithQuestionToken(
          v as SchemaObject | ReferenceObject,
          propOptions
        );
        const optional =
          questionToken ||
          !isSchemaPropertyRequired(schemaObject, k, v, options.ctx)
            ? QUESTION_TOKEN
            : undefined;

        const property = ts.factory.createPropertySignature(
          tsModifiers({
            readonly: options.ctx.immutable || readOnly,
          }),
          tsPropertyIndex(k),
          optional,
          type
        );
        if (typeof v === 'object') {
          addJSDocComment(v as any, property);
        }
        coreObjectType.push(property);
      }
    }

    appendSchemaDefinitions(
      coreObjectType,
      '$defs',
      schemaObject.$defs,
      options
    );
    appendSchemaDefinitions(
      coreObjectType,
      'definitions',
      schemaObject.definitions,
      options
    );

    if (
      schemaObject.additionalProperties ||
      (options.ctx.additionalProperties &&
        schemaObject.additionalProperties !== false)
    ) {
      const hasExplicitAdditionalProperties =
        typeof schemaObject.additionalProperties === 'object' &&
        Object.keys(schemaObject.additionalProperties).length;
      const addlType = hasExplicitAdditionalProperties
        ? transformSchemaObject(
            schemaObject.additionalProperties as SchemaObject,
            options
          )
        : UNKNOWN;
      return tsIntersection([
        ...(coreObjectType.length
          ? [ts.factory.createTypeLiteralNode(coreObjectType)]
          : []),
        createAdditionalPropertiesIndexNode(addlType, options.ctx.immutable),
      ]);
    }
  }

  return coreObjectType.length
    ? ts.factory.createTypeLiteralNode(coreObjectType)
    : undefined;
}

function appendSchemaDefinitions(
  target: ts.TypeElement[],
  definitionsKey: '$defs' | 'definitions',
  definitions:
    | Record<string, SchemaObject | ReferenceObject | boolean>
    | undefined,
  options: TransformSchemaOptions
): void {
  if (
    !definitions ||
    typeof definitions !== 'object' ||
    Object.keys(definitions).length === 0
  ) {
    return;
  }

  const definitionKeys: ts.TypeElement[] = [];
  for (const [k, v] of getEntries(definitions, {
    alphabetize: options.ctx.alphabetize,
    excludeDeprecated: false,
  })) {
    if (
      v === null ||
      (typeof v !== 'object' && typeof v !== 'boolean') ||
      Array.isArray(v)
    ) {
      throw new QraftCliError(
        `${options.path}: invalid ${definitionsKey} entry ${k}. Expected Schema Object or boolean, got ${
          v === null ? 'null' : Array.isArray(v) ? 'Array' : typeof v
        }`,
        { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
      );
    }

    const isReadOnly =
      typeof v === 'object' && 'readOnly' in v && Boolean(v.readOnly);
    const property = ts.factory.createPropertySignature(
      tsModifiers({
        readonly: options.ctx.immutable || isReadOnly,
      }),
      tsPropertyIndex(k),
      undefined,
      transformSchemaObject(v as SchemaObject | ReferenceObject, {
        ...options,
        path: createRef([options.path, definitionsKey, k]),
      })
    );
    if (typeof v === 'object') {
      addJSDocComment(v as any, property);
    }
    definitionKeys.push(property);
  }

  target.push(
    ts.factory.createPropertySignature(
      undefined,
      tsPropertyIndex(definitionsKey),
      undefined,
      ts.factory.createTypeLiteralNode(definitionKeys)
    )
  );
}

function createAdditionalPropertiesIndexNode(
  valueType: ts.TypeNode,
  immutable: boolean
): ts.TypeLiteralNode {
  return ts.factory.createTypeLiteralNode([
    ts.factory.createIndexSignature(
      tsModifiers({
        readonly: immutable,
      }),
      [
        ts.factory.createParameterDeclaration(
          undefined,
          undefined,
          ts.factory.createIdentifier('key'),
          undefined,
          STRING
        ),
      ],
      valueType
    ),
  ]);
}

function hasKey<K extends string>(
  possibleObject: unknown,
  key: K
): possibleObject is { [key in K]: unknown } {
  return (
    typeof possibleObject === 'object' &&
    possibleObject !== null &&
    key in possibleObject
  );
}

function createEnumValuesRefOptions(pointer: string[]): {
  cleanedPointer: string[];
  extractProperties: string[];
} {
  // Keep this logic in sync with upstream openapi-typescript enum-values
  // handling:
  // https://github.com/openapi-ts/openapi-typescript/blob/v7.13.0/packages/openapi-typescript/src/transform/schema-object.ts
  const cleanedPointer: string[] = [];
  const extractProperties: string[] = [];

  for (let i = 0; i < pointer.length; i++) {
    const segment = pointer[i];

    if (
      (segment === 'anyOf' || segment === 'oneOf') &&
      i < pointer.length - 1
    ) {
      const next = pointer[i + 1];

      if (/^\d+$/.test(next)) {
        i++;

        // Collect every remaining real property segment after the union index.
        // We skip union markers and numeric indices themselves.
        const remainingSegments = pointer.slice(i + 1);
        for (const seg of remainingSegments) {
          if (seg !== 'anyOf' && seg !== 'oneOf' && !/^\d+$/.test(seg)) {
            extractProperties.push(seg);
          }
        }

        continue;
      }
    }

    if (
      isOperationMessageTupleSegment(pointer, i) &&
      i < pointer.length - 1 &&
      /^\d+$/.test(pointer[i + 1])
    ) {
      cleanedPointer.push(segment);
      i++;

      const remainingSegments = pointer.slice(i + 1);
      for (const seg of remainingSegments) {
        if (seg !== 'anyOf' && seg !== 'oneOf' && !/^\d+$/.test(seg)) {
          extractProperties.push(seg);
        }
      }

      continue;
    }

    cleanedPointer.push(segment);
  }

  return {
    cleanedPointer,
    extractProperties,
  };
}

function isOperationMessageTupleSegment(
  pointer: readonly string[],
  index: number
): boolean {
  if (pointer[index] !== 'messages') {
    return false;
  }

  if (pointer[0] === 'operations') {
    return index === 2 || (index === 3 && pointer[2] === 'reply');
  }

  if (pointer[0] === 'components') {
    if (pointer[1] === 'operations') {
      return index === 3 || (index === 4 && pointer[3] === 'reply');
    }
    if (pointer[1] === 'replies') {
      return index === 3;
    }
    if (pointer[1] === 'operationTraits') {
      return index === 4 && pointer[3] === 'reply';
    }
  }

  return false;
}
