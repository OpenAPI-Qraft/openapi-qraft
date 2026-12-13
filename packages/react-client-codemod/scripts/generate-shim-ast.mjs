import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jscodeshift from 'jscodeshift';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const SHIMS_SOURCE_PATH = path.join(
  PACKAGE_ROOT,
  'src',
  'shims',
  'qraftMigrationShims.ts'
);
const SHIMS_GENERATED_PATH = path.join(
  PACKAGE_ROOT,
  'src',
  'shims',
  'qraftMigrationShims.generated.ts'
);

const ALWAYS_IGNORED_KEYS = new Set([
  'type',
  'loc',
  'start',
  'end',
  'leadingComments',
  'trailingComments',
  'innerComments',
  'extra',
]);

const ALLOWED_EXTRA_KEYS = new Set([
  'parenthesized',
  'parenStart',
  'raw',
  'rawValue',
  'shorthand',
  'trailingComma',
]);

const EXPRESSION_NODE_TYPES = new Set([
  'ArrayExpression',
  'BinaryExpression',
  'BooleanLiteral',
  'CallExpression',
  'ConditionalExpression',
  'Identifier',
  'LogicalExpression',
  'MemberExpression',
  'NumericLiteral',
  'ObjectExpression',
  'StringLiteral',
  'TSAsExpression',
  'UnaryExpression',
]);

const ALLOWED_BINARY_OPERATORS = new Set([
  '==',
  '!=',
  '===',
  '!==',
  '<',
  '<=',
  '>',
  '>=',
  '<<',
  '>>',
  '>>>',
  '+',
  '-',
  '*',
  '/',
  '%',
  '&',
  '|',
  '^',
  'in',
  'instanceof',
  '**',
]);

const ALLOWED_LOGICAL_OPERATORS = new Set(['||', '&&', '??']);

const ALLOWED_UNARY_OPERATORS = new Set([
  '-',
  '+',
  '!',
  '~',
  'typeof',
  'void',
  'delete',
]);

const ALLOWED_VARIABLE_KINDS = new Set(['var', 'let', 'const']);

const TYPE_ONLY_NODE_TYPES = new Set([
  'TSArrayType',
  'TSBooleanKeyword',
  'TSConditionalType',
  'TSFunctionType',
  'TSIndexedAccessType',
  'TSIndexSignature',
  'TSInferType',
  'TSIntersectionType',
  'TSLiteralType',
  'TSNamedTupleMember',
  'TSNeverKeyword',
  'TSNumberKeyword',
  'TSObjectKeyword',
  'TSParenthesizedType',
  'TSPropertySignature',
  'TSStringKeyword',
  'TSTupleType',
  'TSTypeAliasDeclaration',
  'TSTypeAnnotation',
  'TSTypeLiteral',
  'TSTypeOperator',
  'TSTypeParameter',
  'TSTypeParameterDeclaration',
  'TSTypeParameterInstantiation',
  'TSTypeReference',
  'TSUndefinedKeyword',
  'TSUnionType',
  'TSUnknownKeyword',
  'TSVoidKeyword',
]);

const NODE_SPECS = {
  ArrayExpression: {
    allowedKeys: ['elements'],
    emit(node, comments, nodePath) {
      const elements = node.elements.map((element, index) => {
        if (element == null) {
          throw new Error(
            `Unsupported sparse array element at ${nodePath}.elements[${index}]`
          );
        }
        return emitNode(
          element,
          'ArrayExpression',
          `${nodePath}.elements[${index}]`
        );
      });
      const formattedElements = formatArray(elements);
      return emitBuilderCall(
        'j.arrayExpression',
        [formattedElements],
        comments ? { elements: formattedElements, comments } : null
      );
    },
  },
  BinaryExpression: {
    allowedKeys: ['operator', 'left', 'right'],
    emit(node, comments, nodePath) {
      if (!ALLOWED_BINARY_OPERATORS.has(node.operator)) {
        throw new Error(
          `Unsupported BinaryExpression operator "${String(node.operator)}" at ${nodePath}`
        );
      }
      const operator = JSON.stringify(node.operator);
      const left = emitNode(node.left, 'BinaryExpression', `${nodePath}.left`);
      const right = emitNode(
        node.right,
        'BinaryExpression',
        `${nodePath}.right`
      );
      return emitBuilderCall(
        'j.binaryExpression',
        [operator, left, right],
        comments ? { operator, left, right, comments } : null
      );
    },
  },
  BlockStatement: {
    allowedKeys: ['body', 'directives'],
    emit(node, comments, nodePath) {
      if (Array.isArray(node.directives) && node.directives.length > 0) {
        throw new Error(
          `Unsupported directives in BlockStatement at ${nodePath}`
        );
      }
      const body = formatArray(
        node.body.map((statement, index) =>
          emitNode(statement, 'BlockStatement', `${nodePath}.body[${index}]`)
        )
      );
      return emitBuilderCall(
        'j.blockStatement',
        [body],
        comments ? { body, comments } : null
      );
    },
  },
  BooleanLiteral: {
    allowedKeys: ['value'],
    emit(node, comments, nodePath) {
      if (typeof node.value !== 'boolean') {
        throw new Error(
          `Expected boolean value on BooleanLiteral at ${nodePath}`
        );
      }
      const value = JSON.stringify(node.value);
      return emitBuilderCall(
        'j.booleanLiteral',
        [value],
        comments ? { value, comments } : null
      );
    },
  },
  CallExpression: {
    allowedKeys: ['callee', 'arguments'],
    emit(node, comments, nodePath) {
      const callee = emitNode(
        node.callee,
        'CallExpression',
        `${nodePath}.callee`
      );
      const args = formatArray(
        node.arguments.map((arg, index) =>
          emitNode(arg, 'CallExpression', `${nodePath}.arguments[${index}]`)
        )
      );
      return emitBuilderCall(
        'j.callExpression',
        [callee, args],
        comments ? { callee, arguments: args, comments } : null
      );
    },
  },
  ConditionalExpression: {
    allowedKeys: ['test', 'consequent', 'alternate'],
    emit(node, comments, nodePath) {
      const test = emitNode(
        node.test,
        'ConditionalExpression',
        `${nodePath}.test`
      );
      const consequent = emitNode(
        node.consequent,
        'ConditionalExpression',
        `${nodePath}.consequent`
      );
      const alternate = emitNode(
        node.alternate,
        'ConditionalExpression',
        `${nodePath}.alternate`
      );
      return emitBuilderCall(
        'j.conditionalExpression',
        [test, consequent, alternate],
        comments ? { test, consequent, alternate, comments } : null
      );
    },
  },
  ExportNamedDeclaration: {
    allowedKeys: [
      'declaration',
      'specifiers',
      'source',
      'attributes',
      'exportKind',
    ],
    emit(node, comments, nodePath) {
      assertValidExportNamedDeclaration(node, nodePath);
      const declaration = emitNode(
        node.declaration,
        'ExportNamedDeclaration',
        `${nodePath}.declaration`
      );
      return emitFromObject('j.exportNamedDeclaration', {
        declaration,
        ...(comments ? { comments } : {}),
      });
    },
  },
  FunctionDeclaration: {
    allowedKeys: [
      'id',
      'typeParameters',
      'params',
      'returnType',
      'body',
      'async',
      'generator',
    ],
    emit(node, comments, nodePath) {
      if (node.async) {
        throw new Error(`Unsupported async FunctionDeclaration at ${nodePath}`);
      }
      if (node.generator) {
        throw new Error(
          `Unsupported generator FunctionDeclaration at ${nodePath}`
        );
      }
      if (!node.id || node.id.type !== 'Identifier') {
        throw new Error(
          `Expected named FunctionDeclaration identifier at ${nodePath}`
        );
      }
      const id = emitNode(node.id, 'FunctionDeclaration', `${nodePath}.id`);
      const typeParameters = node.typeParameters
        ? emitNode(
            node.typeParameters,
            'FunctionDeclaration',
            `${nodePath}.typeParameters`
          )
        : undefined;
      const params = formatArray(
        node.params.map((param, index) =>
          emitNode(param, 'FunctionDeclaration', `${nodePath}.params[${index}]`)
        )
      );
      const returnType = node.returnType
        ? emitNode(
            node.returnType,
            'FunctionDeclaration',
            `${nodePath}.returnType`
          )
        : undefined;
      const body = emitNode(
        node.body,
        'FunctionDeclaration',
        `${nodePath}.body`
      );
      return emitFromObject('j.functionDeclaration', {
        id,
        ...(typeParameters ? { typeParameters } : {}),
        params,
        ...(returnType ? { returnType } : {}),
        body,
        ...(comments ? { comments } : {}),
      });
    },
  },
  Identifier: {
    allowedKeys: ['name', 'optional', 'typeAnnotation'],
    emit(node, comments, nodePath) {
      if (typeof node.name !== 'string' || node.name.length === 0) {
        throw new Error(
          `Expected non-empty string name on Identifier at ${nodePath}`
        );
      }
      const name = JSON.stringify(node.name);
      const optional = node.optional ? 'true' : undefined;
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'Identifier',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitBuilderCall(
        'j.identifier',
        [name],
        optional || typeAnnotation || comments
          ? {
              name,
              ...(optional ? { optional } : {}),
              ...(typeAnnotation ? { typeAnnotation } : {}),
              ...(comments ? { comments } : {}),
            }
          : null
      );
    },
  },
  IfStatement: {
    allowedKeys: ['test', 'consequent', 'alternate'],
    emit(node, comments, nodePath) {
      const test = emitNode(node.test, 'IfStatement', `${nodePath}.test`);
      const consequent = emitNode(
        node.consequent,
        'IfStatement',
        `${nodePath}.consequent`
      );
      const alternate = node.alternate
        ? emitNode(node.alternate, 'IfStatement', `${nodePath}.alternate`)
        : undefined;
      const args = alternate
        ? [test, consequent, alternate]
        : [test, consequent];
      return emitBuilderCall(
        'j.ifStatement',
        args,
        comments
          ? {
              test,
              consequent,
              ...(alternate ? { alternate } : {}),
              comments,
            }
          : null
      );
    },
  },
  LogicalExpression: {
    allowedKeys: ['operator', 'left', 'right'],
    emit(node, comments, nodePath) {
      if (!ALLOWED_LOGICAL_OPERATORS.has(node.operator)) {
        throw new Error(
          `Unsupported LogicalExpression operator "${String(node.operator)}" at ${nodePath}`
        );
      }
      const operator = JSON.stringify(node.operator);
      const left = emitNode(node.left, 'LogicalExpression', `${nodePath}.left`);
      const right = emitNode(
        node.right,
        'LogicalExpression',
        `${nodePath}.right`
      );
      return emitBuilderCall(
        'j.logicalExpression',
        [operator, left, right],
        comments ? { operator, left, right, comments } : null
      );
    },
  },
  MemberExpression: {
    allowedKeys: ['object', 'property', 'computed'],
    emit(node, comments, nodePath) {
      const object = emitNode(
        node.object,
        'MemberExpression',
        `${nodePath}.object`
      );
      const property = emitNode(
        node.property,
        'MemberExpression',
        `${nodePath}.property`
      );
      const computed = Boolean(node.computed);
      const args = computed ? [object, property, 'true'] : [object, property];
      return emitBuilderCall(
        'j.memberExpression',
        args,
        comments
          ? {
              object,
              property,
              ...(computed ? { computed: 'true' } : {}),
              comments,
            }
          : null
      );
    },
  },
  NumericLiteral: {
    allowedKeys: ['value'],
    emit(node, comments, nodePath) {
      if (typeof node.value !== 'number' || !Number.isFinite(node.value)) {
        throw new Error(
          `Expected finite number value on NumericLiteral at ${nodePath}`
        );
      }
      const value = JSON.stringify(node.value);
      return emitBuilderCall(
        'j.numericLiteral',
        [value],
        comments ? { value, comments } : null
      );
    },
  },
  ObjectExpression: {
    allowedKeys: ['properties'],
    emit(node, comments, nodePath) {
      const properties = formatArray(
        node.properties.map((property, index) =>
          emitNode(
            property,
            'ObjectExpression',
            `${nodePath}.properties[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.objectExpression',
        [properties],
        comments ? { properties, comments } : null
      );
    },
  },
  ObjectPattern: {
    allowedKeys: ['properties', 'typeAnnotation'],
    emit(node, comments, nodePath) {
      const properties = formatArray(
        node.properties.map((property, index) =>
          emitNode(
            property,
            'ObjectPattern',
            `${nodePath}.properties[${index}]`
          )
        )
      );
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'ObjectPattern',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitBuilderCall(
        'j.objectPattern',
        [properties],
        typeAnnotation || comments
          ? {
              properties,
              ...(typeAnnotation ? { typeAnnotation } : {}),
              ...(comments ? { comments } : {}),
            }
          : null
      );
    },
  },
  ObjectProperty: {
    allowedKeys: ['key', 'value', 'computed', 'shorthand', 'method'],
    emit(node, comments, nodePath) {
      if (node.method) {
        throw new Error(`Unsupported method ObjectProperty at ${nodePath}`);
      }
      const key = emitNode(node.key, 'ObjectProperty', `${nodePath}.key`);
      const value = emitNode(node.value, 'ObjectProperty', `${nodePath}.value`);
      return emitFromObject('j.objectProperty', {
        key,
        value,
        ...(node.computed ? { computed: 'true' } : {}),
        ...(node.shorthand ? { shorthand: 'true' } : {}),
        ...(comments ? { comments } : {}),
      });
    },
  },
  RestElement: {
    allowedKeys: ['argument', 'typeAnnotation'],
    emit(node, comments, nodePath, parentType) {
      if (parentType === 'ObjectPattern') {
        if (node.typeAnnotation) {
          throw new Error(
            `Unexpected typeAnnotation on RestElement inside ObjectPattern at ${nodePath}`
          );
        }
        if (!node.argument || node.argument.type !== 'Identifier') {
          throw new Error(
            `Expected Identifier argument on RestElement inside ObjectPattern at ${nodePath}`
          );
        }
        const argument = emitNode(
          node.argument,
          'RestElement',
          `${nodePath}.argument`
        );
        return emitBuilderCall(
          'j.restProperty',
          [argument],
          comments ? { argument, comments } : null
        );
      }

      const argument = emitNode(
        node.argument,
        'RestElement',
        `${nodePath}.argument`
      );
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'RestElement',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitBuilderCall(
        'j.restElement',
        [argument],
        typeAnnotation || comments
          ? {
              argument,
              ...(typeAnnotation ? { typeAnnotation } : {}),
              ...(comments ? { comments } : {}),
            }
          : null
      );
    },
  },
  ReturnStatement: {
    allowedKeys: ['argument'],
    emit(node, comments, nodePath) {
      const argument = node.argument
        ? emitNode(node.argument, 'ReturnStatement', `${nodePath}.argument`)
        : 'null';
      return emitBuilderCall(
        'j.returnStatement',
        [argument],
        comments ? { argument, comments } : null
      );
    },
  },
  SpreadElement: {
    allowedKeys: ['argument'],
    emit(node, comments, nodePath) {
      const argument = emitNode(
        node.argument,
        'SpreadElement',
        `${nodePath}.argument`
      );
      return emitBuilderCall(
        'j.spreadElement',
        [argument],
        comments ? { argument, comments } : null
      );
    },
  },
  StringLiteral: {
    allowedKeys: ['value'],
    emit(node, comments, nodePath) {
      if (typeof node.value !== 'string') {
        throw new Error(
          `Expected string value on StringLiteral at ${nodePath}`
        );
      }
      const value = JSON.stringify(node.value);
      return emitBuilderCall(
        'j.stringLiteral',
        [value],
        comments ? { value, comments } : null
      );
    },
  },
  TSArrayType: {
    allowedKeys: ['elementType'],
    emit(node, comments, nodePath) {
      const elementType = emitNode(
        node.elementType,
        'TSArrayType',
        `${nodePath}.elementType`
      );
      return emitBuilderCall(
        'j.tsArrayType',
        [elementType],
        comments ? { elementType, comments } : null
      );
    },
  },
  TSAsExpression: {
    allowedKeys: ['expression', 'typeAnnotation'],
    emit(node, comments, nodePath) {
      const expression = emitNode(
        node.expression,
        'TSAsExpression',
        `${nodePath}.expression`
      );
      const typeAnnotation = emitNode(
        node.typeAnnotation,
        'TSAsExpression',
        `${nodePath}.typeAnnotation`
      );
      return emitBuilderCall(
        'j.tsAsExpression',
        [expression, typeAnnotation],
        comments ? { expression, typeAnnotation, comments } : null
      );
    },
  },
  TSBooleanKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsBooleanKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSConditionalType: {
    allowedKeys: ['checkType', 'extendsType', 'trueType', 'falseType'],
    emit(node, comments, nodePath) {
      const checkType = emitNode(
        node.checkType,
        'TSConditionalType',
        `${nodePath}.checkType`
      );
      const extendsType = emitNode(
        node.extendsType,
        'TSConditionalType',
        `${nodePath}.extendsType`
      );
      const trueType = emitNode(
        node.trueType,
        'TSConditionalType',
        `${nodePath}.trueType`
      );
      const falseType = emitNode(
        node.falseType,
        'TSConditionalType',
        `${nodePath}.falseType`
      );
      return emitBuilderCall(
        'j.tsConditionalType',
        [checkType, extendsType, trueType, falseType],
        comments
          ? { checkType, extendsType, trueType, falseType, comments }
          : null
      );
    },
  },
  TSDeclareFunction: {
    allowedKeys: [
      'id',
      'typeParameters',
      'params',
      'returnType',
      'async',
      'generator',
      'declare',
    ],
    emit(node, comments, nodePath) {
      if (node.async) {
        throw new Error(`Unsupported async TSDeclareFunction at ${nodePath}`);
      }
      if (node.generator) {
        throw new Error(
          `Unsupported generator TSDeclareFunction at ${nodePath}`
        );
      }
      if (node.declare) {
        throw new Error(`Unsupported declare TSDeclareFunction at ${nodePath}`);
      }
      if (!node.id || node.id.type !== 'Identifier') {
        throw new Error(
          `Expected named TSDeclareFunction identifier at ${nodePath}`
        );
      }
      const id = emitNode(node.id, 'TSDeclareFunction', `${nodePath}.id`);
      const typeParameters = node.typeParameters
        ? emitNode(
            node.typeParameters,
            'TSDeclareFunction',
            `${nodePath}.typeParameters`
          )
        : undefined;
      const params = formatArray(
        node.params.map((param, index) =>
          emitNode(param, 'TSDeclareFunction', `${nodePath}.params[${index}]`)
        )
      );
      const returnType = node.returnType
        ? emitNode(
            node.returnType,
            'TSDeclareFunction',
            `${nodePath}.returnType`
          )
        : undefined;
      return emitFromObject('j.tsDeclareFunction', {
        id,
        ...(typeParameters ? { typeParameters } : {}),
        params,
        ...(returnType ? { returnType } : {}),
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSFunctionType: {
    allowedKeys: ['typeParameters', 'parameters', 'typeAnnotation'],
    emit(node, comments, nodePath) {
      const typeParameters = node.typeParameters
        ? emitNode(
            node.typeParameters,
            'TSFunctionType',
            `${nodePath}.typeParameters`
          )
        : undefined;
      const parameters = formatArray(
        node.parameters.map((parameter, index) =>
          emitNode(
            parameter,
            'TSFunctionType',
            `${nodePath}.parameters[${index}]`
          )
        )
      );
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'TSFunctionType',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitFromObject('j.tsFunctionType', {
        ...(typeParameters ? { typeParameters } : {}),
        parameters,
        ...(typeAnnotation ? { typeAnnotation } : {}),
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSIndexedAccessType: {
    allowedKeys: ['objectType', 'indexType'],
    emit(node, comments, nodePath) {
      const objectType = emitNode(
        node.objectType,
        'TSIndexedAccessType',
        `${nodePath}.objectType`
      );
      const indexType = emitNode(
        node.indexType,
        'TSIndexedAccessType',
        `${nodePath}.indexType`
      );
      return emitBuilderCall(
        'j.tsIndexedAccessType',
        [objectType, indexType],
        comments ? { objectType, indexType, comments } : null
      );
    },
  },
  TSIndexSignature: {
    allowedKeys: ['parameters', 'typeAnnotation', 'readonly'],
    emit(node, comments, nodePath) {
      const parameters = formatArray(
        node.parameters.map((parameter, index) =>
          emitNode(
            parameter,
            'TSIndexSignature',
            `${nodePath}.parameters[${index}]`
          )
        )
      );
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'TSIndexSignature',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitFromObject('j.tsIndexSignature', {
        parameters,
        ...(typeAnnotation ? { typeAnnotation } : {}),
        ...(node.readonly ? { readonly: 'true' } : {}),
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSInferType: {
    allowedKeys: ['typeParameter'],
    emit(node, comments, nodePath) {
      const typeParameter = emitNode(
        node.typeParameter,
        'TSInferType',
        `${nodePath}.typeParameter`
      );
      return emitBuilderCall(
        'j.tsInferType',
        [typeParameter],
        comments ? { typeParameter, comments } : null
      );
    },
  },
  TSIntersectionType: {
    allowedKeys: ['types'],
    emit(node, comments, nodePath) {
      const types = formatArray(
        node.types.map((typeNode, index) =>
          emitNode(
            typeNode,
            'TSIntersectionType',
            `${nodePath}.types[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.tsIntersectionType',
        [types],
        comments ? { types, comments } : null
      );
    },
  },
  TSLiteralType: {
    allowedKeys: ['literal'],
    emit(node, comments, nodePath) {
      const literal = emitNode(
        node.literal,
        'TSLiteralType',
        `${nodePath}.literal`
      );
      return emitBuilderCall(
        'j.tsLiteralType',
        [literal],
        comments ? { literal, comments } : null
      );
    },
  },
  TSNamedTupleMember: {
    allowedKeys: ['label', 'elementType', 'optional'],
    emit(node, comments, nodePath) {
      const label = emitNode(
        node.label,
        'TSNamedTupleMember',
        `${nodePath}.label`
      );
      const elementType = emitNode(
        node.elementType,
        'TSNamedTupleMember',
        `${nodePath}.elementType`
      );
      const optional = Boolean(node.optional);
      const args = optional
        ? [label, elementType, 'true']
        : [label, elementType];
      return emitBuilderCall(
        'j.tsNamedTupleMember',
        args,
        comments
          ? {
              label,
              elementType,
              ...(optional ? { optional: 'true' } : {}),
              comments,
            }
          : null
      );
    },
  },
  TSNeverKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsNeverKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSNumberKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsNumberKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSObjectKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsObjectKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSParenthesizedType: {
    allowedKeys: ['typeAnnotation'],
    emit(node, comments, nodePath) {
      const typeAnnotation = emitNode(
        node.typeAnnotation,
        'TSParenthesizedType',
        `${nodePath}.typeAnnotation`
      );
      return emitBuilderCall(
        'j.tsParenthesizedType',
        [typeAnnotation],
        comments ? { typeAnnotation, comments } : null
      );
    },
  },
  TSPropertySignature: {
    allowedKeys: ['key', 'typeAnnotation', 'computed', 'optional', 'readonly'],
    emit(node, comments, nodePath) {
      const key = emitNode(node.key, 'TSPropertySignature', `${nodePath}.key`);
      const typeAnnotation = node.typeAnnotation
        ? emitNode(
            node.typeAnnotation,
            'TSPropertySignature',
            `${nodePath}.typeAnnotation`
          )
        : undefined;
      return emitFromObject('j.tsPropertySignature', {
        key,
        ...(typeAnnotation ? { typeAnnotation } : {}),
        ...(node.computed ? { computed: 'true' } : {}),
        ...(node.optional ? { optional: 'true' } : {}),
        ...(node.readonly ? { readonly: 'true' } : {}),
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSStringKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsStringKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSTupleType: {
    allowedKeys: ['elementTypes'],
    emit(node, comments, nodePath) {
      const elementTypes = formatArray(
        node.elementTypes.map((elementType, index) =>
          emitNode(
            elementType,
            'TSTupleType',
            `${nodePath}.elementTypes[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.tsTupleType',
        [elementTypes],
        comments ? { elementTypes, comments } : null
      );
    },
  },
  TSTypeAliasDeclaration: {
    allowedKeys: ['id', 'typeParameters', 'typeAnnotation', 'declare'],
    emit(node, comments, nodePath) {
      if (node.declare) {
        throw new Error(
          `Unsupported declare TSTypeAliasDeclaration at ${nodePath}`
        );
      }
      const id = emitNode(node.id, 'TSTypeAliasDeclaration', `${nodePath}.id`);
      const typeParameters = node.typeParameters
        ? emitNode(
            node.typeParameters,
            'TSTypeAliasDeclaration',
            `${nodePath}.typeParameters`
          )
        : undefined;
      const typeAnnotation = emitNode(
        node.typeAnnotation,
        'TSTypeAliasDeclaration',
        `${nodePath}.typeAnnotation`
      );
      return emitFromObject('j.tsTypeAliasDeclaration', {
        id,
        ...(typeParameters ? { typeParameters } : {}),
        typeAnnotation,
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSTypeAnnotation: {
    allowedKeys: ['typeAnnotation'],
    emit(node, comments, nodePath) {
      const typeAnnotation = emitNode(
        node.typeAnnotation,
        'TSTypeAnnotation',
        `${nodePath}.typeAnnotation`
      );
      return emitBuilderCall(
        'j.tsTypeAnnotation',
        [typeAnnotation],
        comments ? { typeAnnotation, comments } : null
      );
    },
  },
  TSTypeLiteral: {
    allowedKeys: ['members'],
    emit(node, comments, nodePath) {
      const members = formatArray(
        node.members.map((member, index) =>
          emitNode(member, 'TSTypeLiteral', `${nodePath}.members[${index}]`)
        )
      );
      return emitBuilderCall(
        'j.tsTypeLiteral',
        [members],
        comments ? { members, comments } : null
      );
    },
  },
  TSTypeOperator: {
    allowedKeys: ['operator', 'typeAnnotation'],
    emit(node, comments, nodePath) {
      if (typeof node.operator !== 'string' || node.operator.length === 0) {
        throw new Error(
          `Expected non-empty operator on TSTypeOperator at ${nodePath}`
        );
      }
      const operator = JSON.stringify(node.operator);
      const typeAnnotation = emitNode(
        node.typeAnnotation,
        'TSTypeOperator',
        `${nodePath}.typeAnnotation`
      );
      return emitFromObject('j.tsTypeOperator', {
        operator,
        typeAnnotation,
        ...(comments ? { comments } : {}),
      });
    },
  },
  TSTypeParameter: {
    allowedKeys: ['name', 'constraint', 'default', 'const', 'in', 'out'],
    emit(node, comments, nodePath) {
      if (typeof node.name !== 'string' || node.name.length === 0) {
        throw new Error(
          `Expected non-empty string name on TSTypeParameter at ${nodePath}`
        );
      }
      // Encode TS 5.0+ `const` and variance modifiers directly in `name`
      // because recast@0.20.5 / ast-types@0.14.2 print only `TSTypeParameter.name`.
      const encodedName = [
        node.const ? 'const' : null,
        node.in ? 'in' : null,
        node.out ? 'out' : null,
        node.name,
      ]
        .filter(Boolean)
        .join(' ');
      const name = JSON.stringify(encodedName);
      const constraint = node.constraint
        ? emitNode(node.constraint, 'TSTypeParameter', `${nodePath}.constraint`)
        : undefined;
      const defaultType = node.default
        ? emitNode(node.default, 'TSTypeParameter', `${nodePath}.default`)
        : undefined;
      return emitBuilderCall(
        'j.tsTypeParameter',
        [name],
        constraint || defaultType || comments
          ? {
              name,
              ...(constraint ? { constraint } : {}),
              ...(defaultType ? { default: defaultType } : {}),
              ...(comments ? { comments } : {}),
            }
          : null
      );
    },
  },
  TSTypeParameterDeclaration: {
    allowedKeys: ['params'],
    emit(node, comments, nodePath) {
      const params = formatArray(
        node.params.map((param, index) =>
          emitNode(
            param,
            'TSTypeParameterDeclaration',
            `${nodePath}.params[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.tsTypeParameterDeclaration',
        [params],
        comments ? { params, comments } : null
      );
    },
  },
  TSTypeParameterInstantiation: {
    allowedKeys: ['params'],
    emit(node, comments, nodePath) {
      const params = formatArray(
        node.params.map((param, index) =>
          emitNode(
            param,
            'TSTypeParameterInstantiation',
            `${nodePath}.params[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.tsTypeParameterInstantiation',
        [params],
        comments ? { params, comments } : null
      );
    },
  },
  TSTypeReference: {
    allowedKeys: ['typeName', 'typeParameters'],
    emit(node, comments, nodePath) {
      const typeName = emitNode(
        node.typeName,
        'TSTypeReference',
        `${nodePath}.typeName`
      );
      const typeParameters = node.typeParameters
        ? emitNode(
            node.typeParameters,
            'TSTypeReference',
            `${nodePath}.typeParameters`
          )
        : undefined;
      const args = typeParameters ? [typeName, typeParameters] : [typeName];
      return emitBuilderCall(
        'j.tsTypeReference',
        args,
        comments
          ? {
              typeName,
              ...(typeParameters ? { typeParameters } : {}),
              comments,
            }
          : null
      );
    },
  },
  TSUndefinedKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsUndefinedKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSUnionType: {
    allowedKeys: ['types'],
    emit(node, comments, nodePath) {
      const types = formatArray(
        node.types.map((typeNode, index) =>
          emitNode(typeNode, 'TSUnionType', `${nodePath}.types[${index}]`)
        )
      );
      return emitBuilderCall(
        'j.tsUnionType',
        [types],
        comments ? { types, comments } : null
      );
    },
  },
  TSUnknownKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsUnknownKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  TSVoidKeyword: {
    allowedKeys: [],
    emit(_node, comments) {
      return emitBuilderCall(
        'j.tsVoidKeyword',
        [],
        comments ? { comments } : null
      );
    },
  },
  UnaryExpression: {
    allowedKeys: ['operator', 'argument', 'prefix'],
    emit(node, comments, nodePath) {
      if (!ALLOWED_UNARY_OPERATORS.has(node.operator)) {
        throw new Error(
          `Unsupported UnaryExpression operator "${String(node.operator)}" at ${nodePath}`
        );
      }
      if (node.prefix === false) {
        throw new Error(`Unsupported postfix UnaryExpression at ${nodePath}`);
      }
      const operator = JSON.stringify(node.operator);
      const argument = emitNode(
        node.argument,
        'UnaryExpression',
        `${nodePath}.argument`
      );
      return emitBuilderCall(
        'j.unaryExpression',
        [operator, argument],
        comments ? { operator, argument, comments } : null
      );
    },
  },
  VariableDeclaration: {
    allowedKeys: ['kind', 'declarations'],
    emit(node, comments, nodePath) {
      if (!ALLOWED_VARIABLE_KINDS.has(node.kind)) {
        throw new Error(
          `Unsupported VariableDeclaration kind "${String(node.kind)}" at ${nodePath}`
        );
      }
      const kind = JSON.stringify(node.kind);
      const declarations = formatArray(
        node.declarations.map((declarator, index) =>
          emitNode(
            declarator,
            'VariableDeclaration',
            `${nodePath}.declarations[${index}]`
          )
        )
      );
      return emitBuilderCall(
        'j.variableDeclaration',
        [kind, declarations],
        comments ? { kind, declarations, comments } : null
      );
    },
  },
  VariableDeclarator: {
    allowedKeys: ['id', 'init'],
    emit(node, comments, nodePath) {
      const id = emitNode(node.id, 'VariableDeclarator', `${nodePath}.id`);
      const init = node.init
        ? emitNode(node.init, 'VariableDeclarator', `${nodePath}.init`)
        : undefined;
      const args = init ? [id, init] : [id];
      return emitBuilderCall(
        'j.variableDeclarator',
        args,
        comments ? { id, ...(init ? { init } : {}), comments } : null
      );
    },
  },
};

function main() {
  const source = fs
    .readFileSync(SHIMS_SOURCE_PATH, 'utf-8')
    .replace(/\r\n?/g, '\n');
  const generated = generateShimAstModuleSource(source);
  fs.writeFileSync(SHIMS_GENERATED_PATH, generated, 'utf-8');
}

/**
 * Parses `qraftMigrationShims.ts` and generates a self-contained TypeScript module
 * containing `jscodeshift` AST builders and dependency metadata for each shim.
 *
 * @param {string} source - Normalized LF source text of `qraftMigrationShims.ts`.
 * @returns {string} Generated TypeScript source ending with a newline.
 */
function generateShimAstModuleSource(source) {
  const j = jscodeshift.withParser('tsx');
  const program = j(source).get().value.program;
  const { helperTypes, shims } = parseTopLevelDeclarations(program);

  const helperTypeOrder = helperTypes.map((helper) => helper.name);
  const helperTypeSet = new Set(helperTypeOrder);
  const shimOrder = shims.map((shim) => shim.name);
  const shimSet = new Set(shimOrder);

  const helperTypeDependencies = Object.fromEntries(
    helperTypes.map((helper) => [
      helper.name,
      collectReferencedHelperTypes(
        [helper.node],
        helperTypeOrder,
        helperTypeSet,
        helper.name
      ),
    ])
  );

  const shimDirectHelperTypeDependencies = Object.fromEntries(
    shims.map((shim) => [
      shim.name,
      collectReferencedHelperTypes(
        shim.statements,
        helperTypeOrder,
        helperTypeSet
      ),
    ])
  );

  const shimDirectShimDependencies = Object.fromEntries(
    shims.map((shim) => [
      shim.name,
      collectReferencedShims(shim.statements, shimOrder, shimSet, shim.name),
    ])
  );

  const lines = [
    '// This file is auto-generated by scripts/generate-shim-ast.mjs from src/shims/qraftMigrationShims.ts.',
    '// Do not edit manually. Run `yarn turbo run codegen --filter=@openapi-qraft/react-client-codemod` to regenerate.',
    '',
    'import type {',
    '  ExportNamedDeclaration,',
    '  JSCodeshift,',
    '  TSTypeAliasDeclaration,',
    "} from 'jscodeshift';",
    '',
    `export const GENERATED_SHIM_NAMES: ${formatStringTupleType(shimOrder)} = ${formatStringArray(shimOrder)};`,
    '',
    `export const SHIM_HELPER_TYPE_NAMES: ${formatStringTupleType(helperTypeOrder)} = ${formatStringArray(helperTypeOrder)};`,
    '',
    'export type ShimHelperTypeName = (typeof SHIM_HELPER_TYPE_NAMES)[number];',
    '',
    'export const SHIM_HELPER_TYPE_DEPENDENCIES: Readonly<',
    '  Record<ShimHelperTypeName, readonly ShimHelperTypeName[]>',
    `> = ${formatDependencyRecord(helperTypeOrder, helperTypeDependencies)};`,
    '',
    'export const SHIM_DIRECT_HELPER_TYPE_DEPENDENCIES: Readonly<',
    '  Record<(typeof GENERATED_SHIM_NAMES)[number], readonly ShimHelperTypeName[]>',
    `> = ${formatDependencyRecord(shimOrder, shimDirectHelperTypeDependencies)};`,
    '',
    'export const SHIM_DIRECT_SHIM_DEPENDENCIES: Readonly<',
    '  Record<',
    '    (typeof GENERATED_SHIM_NAMES)[number],',
    '    readonly (typeof GENERATED_SHIM_NAMES)[number][]',
    '  >',
    `> = ${formatDependencyRecord(shimOrder, shimDirectShimDependencies)};`,
    '',
    'export const SHIM_HELPER_TYPE_BUILDERS: Readonly<',
    '  Record<ShimHelperTypeName, (j: JSCodeshift) => TSTypeAliasDeclaration>',
    `> = ${formatBuilderRecord(helperTypeOrder, 'buildHelperType')};`,
    '',
    'export const SHIM_DECLARATION_BUILDERS: Readonly<',
    '  Record<',
    '    (typeof GENERATED_SHIM_NAMES)[number],',
    '    (j: JSCodeshift) => ExportNamedDeclaration[]',
    '  >',
    `> = ${formatBuilderRecord(shimOrder, 'buildShim')};`,
  ];

  for (const helper of helperTypes) {
    const fnName = toBuilderFunctionName('buildHelperType', helper.name);
    const expr = emitNode(helper.node, 'Program', `helperTypes.${helper.name}`);
    lines.push(
      '',
      `function ${fnName}(j: JSCodeshift): TSTypeAliasDeclaration {`,
      `  return ${expr};`,
      '}'
    );
  }

  for (const shim of shims) {
    const fnName = toBuilderFunctionName('buildShim', shim.name);
    const statementsCode = shim.statements
      .map((statement, index) =>
        emitNode(statement, 'Program', `shims.${shim.name}[${index}]`)
      )
      .join(',\n    ');
    lines.push(
      '',
      `function ${fnName}(j: JSCodeshift): ExportNamedDeclaration[] {`,
      '  return [',
      `    ${statementsCode},`,
      '  ];',
      '}'
    );
  }

  lines.push('');
  return lines.join('\n');
}

function parseTopLevelDeclarations(program) {
  if (!program || program.type !== 'Program') {
    throw new Error('Expected parsed Program root node.');
  }
  if (Array.isArray(program.directives) && program.directives.length > 0) {
    throw new Error(
      'Unexpected top-level directives in qraftMigrationShims.ts.'
    );
  }
  if (program.interpreter != null) {
    throw new Error(
      'Unexpected interpreter directive in qraftMigrationShims.ts.'
    );
  }
  if (Array.isArray(program.comments) && program.comments.length > 0) {
    throw new Error(
      'Unexpected program-level comments in qraftMigrationShims.ts.'
    );
  }

  const helperTypes = [];
  const helperTypeNames = new Set();
  const shims = [];
  const shimByName = new Map();
  let activeShimName = null;

  for (const [index, statement] of program.body.entries()) {
    const nodePath = `program.body[${index}]`;

    if (statement.type === 'TSTypeAliasDeclaration') {
      if (activeShimName !== null) {
        const activeGroup = shimByName.get(activeShimName);
        if (!activeGroup?.hasImplementation) {
          throw new Error(
            `Shim "${activeShimName}" is missing its FunctionDeclaration implementation before ${nodePath}.`
          );
        }
        activeShimName = null;
      }

      if (statement.declare) {
        throw new Error(`Unexpected ambient type declaration at ${nodePath}.`);
      }
      if (!statement.id || statement.id.type !== 'Identifier') {
        throw new Error(
          `Expected Identifier id on TSTypeAliasDeclaration at ${nodePath}.`
        );
      }

      const name = statement.id.name;
      if (helperTypeNames.has(name) || shimByName.has(name)) {
        throw new Error(
          `Duplicate top-level declaration name "${name}" at ${nodePath}.`
        );
      }

      helperTypeNames.add(name);
      helperTypes.push({ name, node: statement });
      continue;
    }

    if (statement.type === 'ExportNamedDeclaration') {
      assertValidExportNamedDeclaration(statement, nodePath);
      const decl = statement.declaration;
      if (
        decl.type !== 'TSDeclareFunction' &&
        decl.type !== 'FunctionDeclaration'
      ) {
        throw new Error(
          `Unsupported exported declaration "${decl.type}" at ${nodePath}; expected TSDeclareFunction or FunctionDeclaration.`
        );
      }
      if (!decl.id || decl.id.type !== 'Identifier') {
        throw new Error(
          `Expected Identifier id on exported ${decl.type} at ${nodePath}.`
        );
      }

      const name = decl.id.name;
      if (helperTypeNames.has(name)) {
        throw new Error(
          `Shim name "${name}" collides with helper type at ${nodePath}.`
        );
      }

      const existingGroup = shimByName.get(name);
      if (existingGroup) {
        if (activeShimName !== name) {
          throw new Error(
            `Non-contiguous declaration for shim "${name}" at ${nodePath}.`
          );
        }
        if (existingGroup.hasImplementation) {
          throw new Error(
            `Unexpected declaration after FunctionDeclaration implementation for shim "${name}" at ${nodePath}.`
          );
        }
        existingGroup.statements.push(statement);
        if (decl.type === 'FunctionDeclaration') {
          existingGroup.hasImplementation = true;
        }
        continue;
      }

      if (activeShimName !== null) {
        const activeGroup = shimByName.get(activeShimName);
        if (!activeGroup?.hasImplementation) {
          throw new Error(
            `Shim "${activeShimName}" is missing its FunctionDeclaration implementation before "${name}" at ${nodePath}.`
          );
        }
      }

      const group = {
        name,
        statements: [statement],
        hasImplementation: decl.type === 'FunctionDeclaration',
      };
      shimByName.set(name, group);
      shims.push(group);
      activeShimName = name;
      continue;
    }

    throw new Error(
      `Unsupported top-level statement "${statement.type}" at ${nodePath}.`
    );
  }

  if (shims.length === 0) {
    throw new Error(
      'Expected at least one exported shim in qraftMigrationShims.ts.'
    );
  }

  for (const shim of shims) {
    if (!shim.hasImplementation) {
      throw new Error(
        `Shim "${shim.name}" is missing a FunctionDeclaration implementation.`
      );
    }
  }

  return { helperTypes, shims };
}

function assertValidExportNamedDeclaration(statement, nodePath) {
  if (statement.source != null) {
    throw new Error(
      `Unsupported re-export source on ExportNamedDeclaration at ${nodePath}.`
    );
  }
  if (Array.isArray(statement.specifiers) && statement.specifiers.length > 0) {
    throw new Error(
      `Unsupported export specifiers on ExportNamedDeclaration at ${nodePath}.`
    );
  }
  if (Array.isArray(statement.attributes) && statement.attributes.length > 0) {
    throw new Error(
      `Unsupported import/export attributes on ExportNamedDeclaration at ${nodePath}.`
    );
  }
  if (statement.exportKind !== undefined && statement.exportKind !== 'value') {
    throw new Error(
      `Unsupported exportKind "${String(statement.exportKind)}" on ExportNamedDeclaration at ${nodePath}.`
    );
  }
  if (!statement.declaration) {
    throw new Error(
      `Expected declaration on ExportNamedDeclaration at ${nodePath}.`
    );
  }
}

function collectReferencedHelperTypes(
  nodes,
  helperTypeOrder,
  helperTypeSet,
  selfName = null
) {
  const found = new Set();

  function visit(node, boundTypeParams) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item, boundTypeParams);
      }
      return;
    }

    if (
      (node.type === 'TSTypeAliasDeclaration' ||
        node.type === 'FunctionDeclaration' ||
        node.type === 'TSDeclareFunction' ||
        node.type === 'TSFunctionType') &&
      node.typeParameters?.params
    ) {
      const nextBound = new Set(boundTypeParams);
      for (const param of node.typeParameters.params) {
        if (typeof param?.name === 'string') {
          nextBound.add(param.name);
        }
      }
      visitNodeChildren(node, nextBound);
      return;
    }

    if (node.type === 'TSConditionalType') {
      visit(node.checkType, boundTypeParams);
      visit(node.extendsType, boundTypeParams);
      const inferredNames = collectInferredTypeParamNames(node.extendsType);
      const trueBound =
        inferredNames.size > 0
          ? new Set([...boundTypeParams, ...inferredNames])
          : boundTypeParams;
      visit(node.trueType, trueBound);
      visit(node.falseType, boundTypeParams);
      return;
    }

    if (node.type === 'TSTypeReference') {
      const rootName = getLeftmostTypeReferenceName(node.typeName);
      if (
        rootName &&
        helperTypeSet.has(rootName) &&
        rootName !== selfName &&
        !boundTypeParams.has(rootName)
      ) {
        found.add(rootName);
      }
      visit(node.typeParameters, boundTypeParams);
      return;
    }

    visitNodeChildren(node, boundTypeParams);
  }

  function visitNodeChildren(node, boundTypeParams) {
    for (const [key, value] of Object.entries(node)) {
      if (ALWAYS_IGNORED_KEYS.has(key) || key === 'comments') {
        continue;
      }
      visit(value, boundTypeParams);
    }
  }

  visit(nodes, new Set());
  return helperTypeOrder.filter((name) => found.has(name));
}

function collectInferredTypeParamNames(node) {
  const names = new Set();

  function walk(current) {
    if (!current || typeof current !== 'object') {
      return;
    }
    if (Array.isArray(current)) {
      for (const item of current) {
        walk(item);
      }
      return;
    }
    if (current.type === 'TSConditionalType') {
      // Nested conditional types introduce their own inner infer scope.
      return;
    }
    if (
      current.type === 'TSInferType' &&
      typeof current.typeParameter?.name === 'string'
    ) {
      names.add(current.typeParameter.name);
    }
    for (const [key, value] of Object.entries(current)) {
      if (ALWAYS_IGNORED_KEYS.has(key) || key === 'comments') {
        continue;
      }
      walk(value);
    }
  }

  walk(node);
  return names;
}

function getLeftmostTypeReferenceName(typeName) {
  let current = typeName;
  while (current && current.type === 'TSQualifiedName') {
    current = current.left;
  }
  return current?.type === 'Identifier' ? current.name : null;
}

function collectReferencedShims(statements, shimOrder, shimSet, selfName) {
  const found = new Set();

  function visitTypeOnly(node) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        visitTypeOnly(item);
      }
      return;
    }
    if (node.type === 'TSTypeQuery') {
      const rootName = getLeftmostTypeReferenceName(node.exprName);
      if (rootName && shimSet.has(rootName) && rootName !== selfName) {
        found.add(rootName);
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (ALWAYS_IGNORED_KEYS.has(key) || key === 'comments') {
        continue;
      }
      visitTypeOnly(value);
    }
  }

  function visitValue(node, scope) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        visitValue(item, scope);
      }
      return;
    }

    if (TYPE_ONLY_NODE_TYPES.has(node.type)) {
      visitTypeOnly(node);
      return;
    }

    switch (node.type) {
      case 'ExportNamedDeclaration':
        visitValue(node.declaration, scope);
        return;
      case 'TSDeclareFunction':
        visitTypeOnly(node.typeParameters);
        for (const param of node.params) {
          visitTypeOnly(param.typeAnnotation);
        }
        visitTypeOnly(node.returnType);
        return;
      case 'FunctionDeclaration': {
        const fnScope = new Set(scope);
        for (const param of node.params) {
          collectPatternBindingNames(param, fnScope);
          visitPatternDefaultsAndTypes(param, fnScope);
        }
        visitTypeOnly(node.returnType);
        visitValue(node.body, fnScope);
        return;
      }
      case 'BlockStatement': {
        const blockScope = new Set(scope);
        for (const stmt of node.body) {
          if (stmt.type === 'VariableDeclaration') {
            for (const declarator of stmt.declarations) {
              collectPatternBindingNames(declarator.id, blockScope);
            }
          } else if (
            stmt.type === 'FunctionDeclaration' &&
            stmt.id?.type === 'Identifier'
          ) {
            blockScope.add(stmt.id.name);
          }
        }
        for (const stmt of node.body) {
          visitValue(stmt, blockScope);
        }
        return;
      }
      case 'VariableDeclaration':
        for (const declarator of node.declarations) {
          visitPatternDefaultsAndTypes(declarator.id, scope);
          visitValue(declarator.init, scope);
        }
        return;
      case 'Identifier':
        if (
          !scope.has(node.name) &&
          shimSet.has(node.name) &&
          node.name !== selfName
        ) {
          found.add(node.name);
        }
        return;
      case 'MemberExpression':
        visitValue(node.object, scope);
        if (node.computed) {
          visitValue(node.property, scope);
        }
        return;
      case 'ObjectProperty':
        if (node.computed) {
          visitValue(node.key, scope);
        }
        visitValue(node.value, scope);
        return;
      case 'TSAsExpression':
        visitValue(node.expression, scope);
        visitTypeOnly(node.typeAnnotation);
        return;
      default:
        for (const [key, value] of Object.entries(node)) {
          if (ALWAYS_IGNORED_KEYS.has(key) || key === 'comments') {
            continue;
          }
          visitValue(value, scope);
        }
    }
  }

  function visitPatternDefaultsAndTypes(pattern, scope) {
    if (!pattern || typeof pattern !== 'object') {
      return;
    }
    visitTypeOnly(pattern.typeAnnotation);
    if (pattern.type === 'ObjectPattern') {
      for (const prop of pattern.properties) {
        if (prop.type === 'RestElement') {
          visitPatternDefaultsAndTypes(prop.argument, scope);
        } else {
          if (prop.computed) {
            visitValue(prop.key, scope);
          }
          visitPatternDefaultsAndTypes(prop.value, scope);
        }
      }
    } else if (pattern.type === 'ArrayPattern') {
      for (const element of pattern.elements) {
        if (element) {
          visitPatternDefaultsAndTypes(element, scope);
        }
      }
    } else if (pattern.type === 'AssignmentPattern') {
      visitPatternDefaultsAndTypes(pattern.left, scope);
      visitValue(pattern.right, scope);
    } else if (pattern.type === 'RestElement') {
      visitPatternDefaultsAndTypes(pattern.argument, scope);
    }
  }

  visitValue(statements, new Set());
  return shimOrder.filter((name) => found.has(name));
}

function collectPatternBindingNames(pattern, scope) {
  if (!pattern || typeof pattern !== 'object') {
    return;
  }
  switch (pattern.type) {
    case 'Identifier':
      scope.add(pattern.name);
      return;
    case 'RestElement':
      collectPatternBindingNames(pattern.argument, scope);
      return;
    case 'AssignmentPattern':
      collectPatternBindingNames(pattern.left, scope);
      return;
    case 'ArrayPattern':
      for (const element of pattern.elements) {
        if (element) {
          collectPatternBindingNames(element, scope);
        }
      }
      return;
    case 'ObjectPattern':
      for (const prop of pattern.properties) {
        if (prop.type === 'RestElement') {
          collectPatternBindingNames(prop.argument, scope);
        } else {
          collectPatternBindingNames(prop.value, scope);
        }
      }
      return;
    default:
      throw new Error(
        `Unsupported binding pattern "${pattern.type}" when analyzing shim dependencies.`
      );
  }
}

function emitNode(node, parentType, nodePath) {
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') {
    throw new Error(`Expected AST node object at ${nodePath}`);
  }

  const spec = NODE_SPECS[node.type];
  if (!spec) {
    throw new Error(`Unsupported AST node type "${node.type}" at ${nodePath}`);
  }

  assertAllowedExtra(node.extra, nodePath);
  assertNoUnexpectedKeys(node, spec.allowedKeys, nodePath);

  const comments = extractJsDocComments(node, nodePath);
  let emitted = spec.emit(node, comments, nodePath, parentType);

  if (node.extra?.parenthesized === true) {
    if (!EXPRESSION_NODE_TYPES.has(node.type)) {
      throw new Error(
        `Unexpected extra.parenthesized on non-expression AST node "${node.type}" at ${nodePath}`
      );
    }
    emitted = `j.parenthesizedExpression(${emitted})`;
  }

  return emitted;
}

function assertAllowedExtra(extra, nodePath) {
  if (extra == null) {
    return;
  }
  if (typeof extra !== 'object' || Array.isArray(extra)) {
    throw new Error(`Expected object for node.extra at ${nodePath}`);
  }
  for (const key of Object.keys(extra)) {
    if (!ALLOWED_EXTRA_KEYS.has(key)) {
      throw new Error(`Unexpected extra.${key} metadata at ${nodePath}`);
    }
  }
}

function assertNoUnexpectedKeys(node, allowedKeys, nodePath) {
  const allowedSet = new Set(allowedKeys);
  for (const [key, value] of Object.entries(node)) {
    if (value === undefined) {
      continue;
    }
    if (ALWAYS_IGNORED_KEYS.has(key) || key === 'comments') {
      continue;
    }
    if (!allowedSet.has(key)) {
      throw new Error(
        `Unexpected field "${key}" on AST node "${node.type}" at ${nodePath}`
      );
    }
  }
}

function extractJsDocComments(node, nodePath) {
  if (!Array.isArray(node.comments) || node.comments.length === 0) {
    return undefined;
  }

  const jsdocComments = [];
  for (const [index, comment] of node.comments.entries()) {
    if (
      comment.type !== 'CommentBlock' ||
      typeof comment.value !== 'string' ||
      !comment.value.startsWith('*')
    ) {
      throw new Error(
        `Unsupported non-JSDoc comment "${String(comment?.type)}" at ${nodePath}.comments[${index}]`
      );
    }
    jsdocComments.push(
      `j.commentBlock(${JSON.stringify(comment.value)}, ${Boolean(comment.leading)}, ${Boolean(comment.trailing)})`
    );
  }

  return jsdocComments.length > 0 ? formatArray(jsdocComments) : undefined;
}

function emitBuilderCall(builderName, positionalArgs, fromFields) {
  if (fromFields) {
    return emitFromObject(builderName, fromFields);
  }
  return `${builderName}(${positionalArgs.join(', ')})`;
}

function emitFromObject(builderName, fields) {
  const entries = Object.entries(fields).map(
    ([key, value]) => `${key}: ${value}`
  );
  return `${builderName}.from({ ${entries.join(', ')} })`;
}

function formatArray(items) {
  return `[${items.join(', ')}]`;
}

function formatStringTupleType(names) {
  return `readonly [${names.map((name) => JSON.stringify(name)).join(', ')}]`;
}

function formatStringArray(names) {
  return `[${names.map((name) => JSON.stringify(name)).join(', ')}]`;
}

function formatDependencyRecord(keys, dependencyMap) {
  const entries = keys.map(
    (key) => `  ${key}: ${formatStringArray(dependencyMap[key])},`
  );
  return `{\n${entries.join('\n')}\n}`;
}

function formatBuilderRecord(keys, prefix) {
  const entries = keys.map(
    (key) => `  ${key}: ${toBuilderFunctionName(prefix, key)},`
  );
  return `{\n${entries.join('\n')}\n}`;
}

function toBuilderFunctionName(prefix, symbolName) {
  return `${prefix}${symbolName[0].toUpperCase()}${symbolName.slice(1)}`;
}

main();
