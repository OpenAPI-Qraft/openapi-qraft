import { createNoopTaskReporter, QraftCliError } from '@qraft/plugin';
import { createConfig } from '@redocly/openapi-core';
import { describe, expect, it } from 'vitest';
import { reduceUrlByEndpointPartIndex } from './open-api/getOperationName.js';
import { getEndpointPartIndex } from './open-api/getServiceNamesByOperationEndpoint.js';
import { readSchema } from './open-api/readSchema.js';
import { resolveDocumentLocalRef } from './open-api/resolveDocumentLocalRef.js';
import { parseOperationGlobs } from './parseOperationGlobs.js';
import {
  assertIsOperationObject,
  createPredefinedParametersGlobs,
  parseOperationPredefinedParametersOption,
} from './predefineSchemaParameters.js';
import {
  parseOperationNameModifier,
  processOperationNameModifierOption,
} from './processOperationNameModifierOption.js';
import { QraftCommand } from './QraftCommand.js';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';

describe('CLI error classification', () => {
  it('throws QraftCliError for user input, config, and schema errors', async () => {
    expect(() =>
      parseOperationPredefinedParametersOption([' => header.x-foo'])
    ).toThrow(QraftCliError);

    expect(() =>
      parseOperationPredefinedParametersOption(['/foo:bad.x-foo'])
    ).toThrow(QraftCliError);

    expect(() =>
      parseOperationPredefinedParametersOption([
        '/foo:header.x-a',
        '/foo:query.x-b',
      ])
    ).toThrow(QraftCliError);

    expect(() =>
      createPredefinedParametersGlobs(
        { openapi: '3.0.0', info: { title: 't', version: '1' }, paths: {} },
        [{ methods: undefined, pathGlobs: ' , ', parameters: [] }]
      )
    ).toThrow(QraftCliError);

    expect(() =>
      assertIsOperationObject({ $ref: '#/components/operations/foo' })
    ).toThrow(QraftCliError);

    expect(() => parseOperationNameModifier(['/foo'])).toThrow(QraftCliError);

    let regexError: unknown;
    try {
      parseOperationNameModifier(['/** => [invalid => out']);
    } catch (error) {
      regexError = error;
    }
    expect(regexError).toBeInstanceOf(QraftCliError);
    expect((regexError as QraftCliError).message).toContain(
      '--operation-name-modifier'
    );
    expect((regexError as QraftCliError).cause).toBeInstanceOf(SyntaxError);

    expect(() =>
      processOperationNameModifierOption(
        [
          {
            methods: undefined,
            pathGlobs: '/**',
            operationNameModifierRegex: '[unclosed',
            operationNameModifierReplace: 'x',
          },
        ],
        [
          {
            name: 'items',
            variableName: 'itemsService',
            typeName: 'ItemsService',
            fileBaseName: 'ItemsService',
            operations: [
              {
                method: 'get',
                path: '/items',
                name: 'getItems',
                description: undefined,
                summary: undefined,
                deprecated: undefined,
                parameters: undefined,
                requestBody: undefined,
                security: undefined,
                errors: {},
                success: {},
              },
            ],
          },
        ]
      )
    ).toThrow(QraftCliError);

    expect(() => parseOperationGlobs('invalid /files/**')).toThrow(
      QraftCliError
    );

    expect(() =>
      // @ts-expect-error - invalid format
      getEndpointPartIndex('bad')
    ).toThrow(QraftCliError);

    expect(() =>
      reduceUrlByEndpointPartIndex('/v1/users', 'endpoint[2]')
    ).toThrow(QraftCliError);

    expect(() =>
      resolveDocumentLocalRef('#/components/schemas/Missing', {
        openapi: '3.0.0',
        info: { title: 't', version: '1' },
        paths: {},
      })
    ).toThrow(QraftCliError);

    const redoc = await createConfig({}, { extends: ['minimal'] });
    await expect(
      readSchema('/nonexistent/qraft-missing-schema.yaml', redoc)
    ).rejects.toBeInstanceOf(QraftCliError);
  });

  it('keeps internal invariants as plain Error (not QraftCliError)', async () => {
    let invalidGlobInputError: unknown;
    try {
      // @ts-expect-error - internal invariant check
      splitCommaSeparatedGlobs(123);
    } catch (error) {
      invalidGlobInputError = error;
    }
    expect(invalidGlobInputError).toBeInstanceOf(Error);
    expect(invalidGlobInputError).not.toBeInstanceOf(QraftCliError);

    class TestQraftCommand extends QraftCommand {
      callExecuteAction(actionArgs: unknown[]) {
        return this.executeAction(actionArgs, createNoopTaskReporter());
      }
    }

    const command = new TestQraftCommand();
    let missingArgsError: unknown;
    try {
      await command.callExecuteAction(['only-a-string']);
    } catch (error) {
      missingArgsError = error;
    }
    expect(missingArgsError).toBeInstanceOf(Error);
    expect(missingArgsError).not.toBeInstanceOf(QraftCliError);
  });
});
