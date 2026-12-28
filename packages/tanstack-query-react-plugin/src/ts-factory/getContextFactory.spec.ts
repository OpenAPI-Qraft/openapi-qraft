import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import { getContextFactory } from './getContextFactory.js';

describe('getContextFactory', () => {
  it('omits Context type annotation and type-only react import by default', () => {
    const code = astToString(
      getContextFactory({
        contextName: 'APIClientContext',
      })
    );

    expect(code).toContain(
      'import type { CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(code).not.toContain('import type { Context } from "react";');
    expect(code).toContain('import { createContext } from "react";');
    expect(code).toContain(
      'export const APIClientContext = createContext<CreateAPIQueryClientOptions | undefined>(undefined);'
    );
  });

  it('emits an explicit Context type annotation and type-only react import when isolatedDeclarations is true', () => {
    const code = astToString(
      getContextFactory({
        contextName: 'APIClientContext',
        isolatedDeclarations: true,
      })
    );

    expect(code).toContain(
      'import type { CreateAPIQueryClientOptions } from "@openapi-qraft/react";'
    );
    expect(code).toContain('import type { Context } from "react";');
    expect(code).toContain('import { createContext } from "react";');
    expect(code).toContain(
      'export const APIClientContext: Context<CreateAPIQueryClientOptions | undefined> = createContext<CreateAPIQueryClientOptions | undefined>(undefined);'
    );
  });

  it('aliases Context as ReactContext when contextName is Context and isolatedDeclarations is true', () => {
    const code = astToString(
      getContextFactory({
        contextName: 'Context',
        isolatedDeclarations: true,
      })
    );

    expect(code).toContain(
      'import type { Context as ReactContext } from "react";'
    );
    expect(code).toContain('import { createContext } from "react";');
    expect(code).toContain(
      'export const Context: ReactContext<CreateAPIQueryClientOptions | undefined> = createContext<CreateAPIQueryClientOptions | undefined>(undefined);'
    );
  });

  it('uses branded query client options type and preserves Context aliasing when optionsFn is provided', () => {
    const code = astToString(
      getContextFactory({
        contextName: 'Context',
        explicitImportExtensions: '.js',
        optionsFn: {
          functionName: 'createApiOptions',
          filename: 'create-api-options',
          brand: ['requestFn', 'baseUrl', 'queryClient'],
        },
        isolatedDeclarations: true,
      })
    );

    expect(code).toContain(
      'import type { CreateApiOptionsBrandedQueryClientOptions } from "./create-api-options.js";'
    );
    expect(code).toContain(
      'import type { Context as ReactContext } from "react";'
    );
    expect(code).toContain(
      'export const Context: ReactContext<CreateApiOptionsBrandedQueryClientOptions | undefined> = createContext<CreateApiOptionsBrandedQueryClientOptions | undefined>(undefined);'
    );
  });
});
