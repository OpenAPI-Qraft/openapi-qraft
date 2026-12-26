import type { Readable } from 'node:stream';
import type { Config } from '@redocly/openapi-core';
import type { OpenAPI3 } from 'openapi-typescript';
import { isExpectedCliError, QraftCliError } from '@qraft/plugin';
import { validateAndBundle } from 'openapi-typescript/dist/lib/redoc.js';

export const readSchema = async (
  source: string | URL | OpenAPI3 | Readable | Buffer,
  redoc: Config
) => {
  try {
    const parsed = await validateAndBundle(source, {
      redoc,
      silent: false,
    });

    return parsed as OpenAPI3;
  } catch (error) {
    if (isExpectedCliError(error)) {
      throw error;
    }

    throw new QraftCliError(
      `Failed to read OpenAPI schema: ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_OPENAPI_SCHEMA', cause: error }
    );
  }
};
