import type { CreateAPIClientFnArg } from './createApiClientOptionsFn.js';
import { InvalidArgumentError } from 'commander';
import { getOperationCallbackNames } from '../ts-factory/getCallbackNames.js';
import {
  assertSingleColonSubOption,
  isValidJsIdentifier,
  validateFilenameValues,
  validateOptionsFnSubOptionValues,
} from './createApiClientOptionsFn.js';
import { parseOptionSubValues } from './parseOptionSubValues.js';

export const createApiClientFnDefault = [
  [
    'createAPIClient',
    {
      services: ['all'],
      callbacks: ['all'],
      filename: ['create-api-client'],
    },
  ],
] as const;

/**
 * Parses `--create-api-client-fn <functionName> [options...]` CLI option values incrementally.
 *
 * @returns Accumulated list of parsed client function entries.
 * @throws {CommanderError | InvalidArgumentError} When the function name, sub-option syntax, or sub-option values are invalid.
 */
export function parseCreateApiClientFn(
  value: string,
  previous: unknown
): CreateAPIClientFnArg[] {
  const normalizedPrevious =
    Array.isArray(previous) &&
    JSON.stringify(previous) === JSON.stringify(createApiClientFnDefault)
      ? []
      : previous;

  if (!value.includes(':') && !isValidJsIdentifier(value)) {
    throw new InvalidArgumentError(
      `Invalid function name '${value}' for --create-api-client-fn. Function name must be a valid JavaScript identifier.`
    );
  }

  assertSingleColonSubOption(value, '--create-api-client-fn');

  const nextValue = parseOptionSubValues(
    value,
    Array.isArray(normalizedPrevious)
      ? (normalizedPrevious as CreateAPIClientFnArg[])
      : undefined
  );

  const lastOptionConfig = nextValue.at(-1)?.[1];

  if (!lastOptionConfig)
    throw new InvalidArgumentError(`Invalid sub-option value: ${value}`);

  if (
    'callbacks' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.callbacks)
  ) {
    const availableCallbackNames = [
      'all',
      'none',
      ...getOperationCallbackNames(),
    ];
    const unknownCallback = lastOptionConfig.callbacks.find(
      (callbackName) => !availableCallbackNames.includes(callbackName)
    );

    if (unknownCallback) {
      throw new InvalidArgumentError(
        `Unknown callback '${unknownCallback}'\n` +
          `Available callbacks: ${availableCallbackNames.join(', ')}`
      );
    }
  }

  if (
    'services' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.services)
  ) {
    if (lastOptionConfig.services.length > 1)
      throw new InvalidArgumentError(`Multiple services are not supported`);

    const availableServiceOptions = ['all', 'none'];
    const unknownServiceOption = lastOptionConfig.services.find(
      (serviceOption) => !availableServiceOptions.includes(serviceOption)
    );

    if (unknownServiceOption) {
      throw new InvalidArgumentError(
        `Unknown service option '${unknownServiceOption}'\n` +
          `Available service options: ${availableServiceOptions.join(', ')}`
      );
    }
  }

  if (
    'filename' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.filename)
  ) {
    validateFilenameValues(lastOptionConfig.filename, '--create-api-client-fn');
  }

  if (
    'context' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.context)
  ) {
    if (lastOptionConfig.context.length === 0) {
      throw new InvalidArgumentError(
        `Provide a non-empty context name for the --create-api-client-fn option`
      );
    }

    if (lastOptionConfig.context.length > 1) {
      throw new InvalidArgumentError(
        `Provide only one context name for the --create-api-client-fn option`
      );
    }

    const contextName = lastOptionConfig.context[0];
    if (!isValidJsIdentifier(contextName)) {
      throw new InvalidArgumentError(
        `Invalid context name '${contextName}'. Context name must be a valid JavaScript identifier.`
      );
    }
  }

  if (
    'optionsFn' in lastOptionConfig &&
    Array.isArray(lastOptionConfig.optionsFn)
  ) {
    validateOptionsFnSubOptionValues(
      lastOptionConfig.optionsFn,
      nextValue.at(-1)?.[0]
    );
  }

  return nextValue;
}
