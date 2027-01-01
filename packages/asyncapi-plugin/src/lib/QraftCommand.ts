import type {
  QraftCommandActionOptions,
  QraftCommandOptions,
  TaskReporter,
} from '@qraft/plugin';
import type { RedoclyHttpHeader } from '@qraft/plugin/lib/loadRedoclyConfig';
import type { AsyncAPISchemaObject } from './readSchema.js';
import { URL } from 'node:url';
import {
  handleSchemaInput,
  normalizeOutputDirPath,
  QraftCliError,
  QraftCommand as QraftCommandBase,
} from '@qraft/plugin';
import {
  ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
  getRedocAPIsToQraft,
} from '@qraft/plugin/lib/getRedocAPIsToQraft';
import {
  getRedoclyResolveHttpHeaders,
  loadRedoclyConfig,
} from '@qraft/plugin/lib/loadRedoclyConfig';
import { createRedoclyOption } from '@qraft/plugin/lib/resolveRedoclyPlan';
import { packageVersion } from '../packageVersion.js';

export class QraftCommand extends QraftCommandBase<AsyncAPIQraftCommandActionOptions> {
  constructor(name?: string, options?: QraftCommandOptions) {
    super(name, options);

    this.usage('[input] [options]')
      .argument(
        '[input]',
        'Input AsyncAPI Document file path, URL (json, yml)',
        null
      )
      .addOption(createRedoclyOption());
  }

  protected override async prepareActionOptions(
    inputs: string[],
    args: Record<string, any>,
    task: TaskReporter
  ): Promise<AsyncAPIQraftCommandActionOptions> {
    const resolvedInput = args.redocly
      ? await handleRedoclySchemaInput(args.redocly, inputs[0], this.cwd)
      : {
          input: handleSchemaInput(inputs[0], this.cwd, 'AsyncAPI Document'),
          httpHeaders: undefined,
        };

    task.step('Reading AsyncAPI Document...');

    const { readSchema } = await import('./readSchema.js');
    const schema = await readSchema(resolvedInput.input, {
      httpHeaders: resolvedInput.httpHeaders,
    });

    const outputDir = normalizeOutputDirPath(args.outputDir);

    return {
      inputs,
      args,
      reporter: task,
      schema,
      output: {
        dir: outputDir,
        clean: args.clean,
      },
    };
  }

  protected override getVersionTitle(): string {
    return `AsyncAPI Qraft ${packageVersion}`;
  }
}

export interface AsyncAPIQraftCommandActionOptions extends QraftCommandActionOptions {
  schema: AsyncAPISchemaObject;
}

async function handleRedoclySchemaInput(
  redoclyConfigPath: string | true,
  inputAPIName: string,
  cwd: URL
): Promise<{ input: URL; httpHeaders: RedoclyHttpHeader[] }> {
  if (!inputAPIName) {
    throw new QraftCliError(
      'No API specified. Please specify the API to be generated.',
      { code: 'ERR_MISSING_API' }
    );
  }

  const redoc = await loadRedoclyConfig(redoclyConfigPath, cwd);

  const api = getRedocAPIsToQraft(
    redoc,
    cwd,
    ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
    inputAPIName
  )[inputAPIName];

  if (!api) {
    throw new QraftCliError(
      `API "${inputAPIName}" was not found in the Redocly configuration. Please specify the correct API.`,
      { code: 'ERR_MISSING_API' }
    );
  }

  return {
    input: new URL(api['root'], cwd),
    httpHeaders: getRedoclyResolveHttpHeaders(redoc, inputAPIName),
  };
}
