import { describe, expect, it } from 'vitest';
import { astToString } from './astToString.js';
import {
  getAllAvailableCallbackNames,
  getOperationCallbackNames,
} from './getCallbackNames.js';
import { getCreateAPIClientFactory } from './getCreateAPIClientFactory.js';

describe('getCreateAPIClientFactory', () => {
  it('exposes queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, and mutationFilter in available callback names regardless of imperativeQuery', () => {
    const newCallbacks = [
      'infiniteQueryFilter',
      'infiniteQueryOptions',
      'mutationFilter',
      'mutationOptions',
      'queryFilter',
      'queryOptions',
    ];

    expect(getAllAvailableCallbackNames({ imperativeQuery: true })).toEqual(
      expect.arrayContaining(newCallbacks)
    );
    expect(getAllAvailableCallbackNames({ imperativeQuery: false })).toEqual(
      expect.arrayContaining(newCallbacks)
    );
  });

  it('imports and wires selected options and filter callbacks into defaultCallbacks', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: [
          'queryOptions',
          'infiniteQueryOptions',
          'mutationOptions',
          'queryFilter',
          'infiniteQueryFilter',
          'mutationFilter',
        ],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
      })
    );

    expect(code).toContain(
      [
        'import { queryOptions } from "@openapi-qraft/react/callbacks/queryOptions";',
        'import { infiniteQueryOptions } from "@openapi-qraft/react/callbacks/infiniteQueryOptions";',
        'import { mutationOptions } from "@openapi-qraft/react/callbacks/mutationOptions";',
        'import { queryFilter } from "@openapi-qraft/react/callbacks/queryFilter";',
        'import { infiniteQueryFilter } from "@openapi-qraft/react/callbacks/infiniteQueryFilter";',
        'import { mutationFilter } from "@openapi-qraft/react/callbacks/mutationFilter";',
      ].join('\n')
    );
    expect(code).toContain(
      [
        'const defaultCallbacks = {',
        '    queryOptions,',
        '    infiniteQueryOptions,',
        '    mutationOptions,',
        '    queryFilter,',
        '    infiniteQueryFilter,',
        '    mutationFilter',
        '} as const;',
      ].join('\n')
    );
    expect(code).not.toContain('@tanstack/query-core');
  });

  it('supports subsets such as callbacks:queryOptions,mutationOptions,queryFilter', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: undefined,
        defaultClientCallbacks: [
          'queryOptions',
          'mutationOptions',
          'queryFilter',
        ],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
      })
    );

    expect(code).toContain(
      [
        'import { queryOptions } from "@openapi-qraft/react/callbacks/queryOptions";',
        'import { mutationOptions } from "@openapi-qraft/react/callbacks/mutationOptions";',
        'import { queryFilter } from "@openapi-qraft/react/callbacks/queryFilter";',
      ].join('\n')
    );
    expect(code).toContain(
      [
        'const defaultCallbacks = {',
        '    queryOptions,',
        '    mutationOptions,',
        '    queryFilter',
        '} as const;',
      ].join('\n')
    );
  });

  it('tightens non-branded basic overloads with mutually exclusive never properties', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: undefined,
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        optionsFn: undefined,
        availableCallbacks: getOperationCallbackNames({
          imperativeQuery: true,
        }),
      })
    );

    expect(code).toContain(
      [
        'export function createAPIClient(options: CreateAPIBasicQueryClientOptions & {',
        '    requestFn?: never;',
        '    baseUrl?: never;',
        '}): APIBasicQueryClientServices<Services, AllCallbacks>;',
      ].join('\n')
    );
    expect(code).toContain(
      [
        'export function createAPIClient(options: CreateAPIBasicClientOptions & {',
        '    queryClient?: never;',
        '}): APIBasicClientServices<Services, AllCallbacks>;',
      ].join('\n')
    );
  });

  it('emits named callback imports and const allCallbacks without query/infiniteQuery when callbacks:all and availableCallbacks omits imperative callbacks', () => {
    const expectedCallbacks = getOperationCallbackNames({
      imperativeQuery: false,
    });
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: expectedCallbacks,
      })
    );

    expect(expectedCallbacks).toHaveLength(42);
    expect(expectedCallbacks).not.toContain('query');
    expect(expectedCallbacks).not.toContain('infiniteQuery');
    expect(code).not.toContain('import * as allCallbacks');
    expect(code).not.toContain('import type * as allCallbacks');
    expect(code).toContain(
      expectedCallbacks
        .map(
          (name) =>
            `import { ${name} } from "@openapi-qraft/react/callbacks/${name}";`
        )
        .join('\n')
    );
    expect(code).toContain(
      [
        'const allCallbacks = {',
        ...expectedCallbacks.map((name, index) =>
          index < expectedCallbacks.length - 1 ? `    ${name},` : `    ${name}`
        ),
        '} as const;',
      ].join('\n')
    );
    expect(code).toContain('type AllCallbacks = typeof allCallbacks;');
  });

  it('emits named callback imports and const allCallbacks including query/infiniteQuery when callbacks:all and availableCallbacks includes all callbacks', () => {
    const expectedCallbacks = getOperationCallbackNames({
      imperativeQuery: true,
    });
    const codeWithExplicit = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: expectedCallbacks,
      })
    );

    expect(expectedCallbacks).toHaveLength(44);
    expect(expectedCallbacks).toContain('query');
    expect(expectedCallbacks).toContain('infiniteQuery');
    expect(codeWithExplicit).not.toContain('import * as allCallbacks');
    expect(codeWithExplicit).toContain(
      expectedCallbacks
        .map(
          (name) =>
            `import { ${name} } from "@openapi-qraft/react/callbacks/${name}";`
        )
        .join('\n')
    );
    expect(codeWithExplicit).toContain('const allCallbacks = {');
    expect(codeWithExplicit).toContain('    query,');
    expect(codeWithExplicit).toContain('    infiniteQuery,');
    expect(codeWithExplicit).toContain(
      'type AllCallbacks = typeof allCallbacks;'
    );
  });

  it('emits explicit import type and AllCallbacks object type without duplicate identifiers for subset callbacks and callbacks:none', () => {
    const callbacksWithoutImperative = getOperationCallbackNames({
      imperativeQuery: false,
    });
    const subset = ['useQuery', 'useMutation'];
    const remaining = callbacksWithoutImperative.filter(
      (name) => !subset.includes(name)
    );

    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: subset,
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: callbacksWithoutImperative,
      })
    );

    expect(subsetCode).not.toContain('import type * as allCallbacks');
    expect(subsetCode).toContain(
      `import type { ${remaining.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(subsetCode).toContain(
      [
        'import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";',
        'import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";',
      ].join('\n')
    );
    expect(subsetCode).toContain('type AllCallbacks = {');
    expect(subsetCode).toContain('    useQuery: typeof useQuery;');
    expect(subsetCode).toContain('    useMutation: typeof useMutation;');
    expect(subsetCode).not.toContain('    query: typeof query;');
    expect(subsetCode).not.toContain(
      '    infiniteQuery: typeof infiniteQuery;'
    );

    const noneCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: callbacksWithoutImperative,
      })
    );

    expect(noneCode).not.toContain('import type * as allCallbacks');
    expect(noneCode).toContain(
      `import type { ${callbacksWithoutImperative.join(', ')} } from "@openapi-qraft/react/callbacks/index";`
    );
    expect(noneCode).toContain('type AllCallbacks = {');
    expect(noneCode).not.toContain('    query: typeof query;');
    expect(noneCode).not.toContain('    infiniteQuery: typeof infiniteQuery;');
  });

  it('emits Record<never, never> without callback imports when callbacks:none and availableCallbacks is empty', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: [],
      })
    );

    expect(code).not.toContain('@openapi-qraft/react/callbacks/index');
    expect(code).toContain('type AllCallbacks = Record<never, never>;');
  });

  it('emits explicit readonly callback type literals when isolatedDeclarations is true', () => {
    const subset = ['useQuery', 'useMutation'];
    const available = ['operationInvokeFn', 'useMutation', 'useQuery'];
    const extractTypeAliases = (source: string) =>
      source.slice(source.indexOf('type ')).trimEnd();

    const allCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: available,
        isolatedDeclarations: true,
      })
    );

    expect(extractTypeAliases(allCode)).toMatchInlineSnapshot(`
      "type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { qraftAPIClient } from "@openapi-qraft/react/qraftAPIClient";
      import { operationInvokeFn } from "@openapi-qraft/react/callbacks/operationInvokeFn";
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { services } from "./services/index.js";
      const allCallbacks = {
          operationInvokeFn,
          useMutation,
          useQuery
      } as const;
      export function createAPIClient(options: CreateAPIQueryClientOptions): APIDefaultQueryClientServices<Services>;
      export function createAPIClient(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }): APIBasicQueryClientServices<Services, AllCallbacks>;
      export function createAPIClient(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }): APIBasicClientServices<Services, AllCallbacks>;
      export function createAPIClient(): APIUtilityClientServices<Services, AllCallbacks>;
      export function createAPIClient(options?: CreateAPIClientOptions): APIDefaultQueryClientServices<Services> | APIBasicQueryClientServices<Services, AllCallbacks> | APIBasicClientServices<Services, AllCallbacks> | APIUtilityClientServices<Services, AllCallbacks> {
          if (options) {
              if ("requestFn" in options)
                  return qraftAPIClient(services, allCallbacks, options);
              if ("queryClient" in options)
                  return qraftAPIClient(services, allCallbacks, options);
          }
          return qraftAPIClient(services, allCallbacks);
      }
      type AllCallbacks = {
          readonly operationInvokeFn: typeof operationInvokeFn;
          readonly useMutation: typeof useMutation;
          readonly useQuery: typeof useQuery;
      };
      type Services = typeof services;"
    `);

    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: subset,
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: available,
        isolatedDeclarations: true,
      })
    );

    expect(extractTypeAliases(subsetCode)).toMatchInlineSnapshot(`
      "type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import type { operationInvokeFn } from "@openapi-qraft/react/callbacks/index";
      import { qraftAPIClient } from "@openapi-qraft/react/qraftAPIClient";
      import { useQuery } from "@openapi-qraft/react/callbacks/useQuery";
      import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";
      import { services } from "./services/index.js";
      const defaultCallbacks = {
          useQuery,
          useMutation
      } as const;
      export function createAPIClient(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks?: Callbacks): APIQueryClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }, callbacks?: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }, callbacks?: Callbacks): APIBasicClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks?: Callbacks): APIUtilityClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions?: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
          if (callbacksOrOptions) {
              if ("requestFn" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
              if ("queryClient" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
          }
          return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
      }
      type DefaultCallbacks = {
          readonly useQuery: typeof useQuery;
          readonly useMutation: typeof useMutation;
      };
      type AllCallbacks = {
          readonly operationInvokeFn: typeof operationInvokeFn;
          readonly useMutation: typeof useMutation;
          readonly useQuery: typeof useQuery;
      };
      type Services = typeof services;"
    `);

    const noneCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['none'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: [],
        isolatedDeclarations: true,
      })
    );

    expect(extractTypeAliases(noneCode)).toMatchInlineSnapshot(`
      "type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { qraftAPIClient } from "@openapi-qraft/react/qraftAPIClient";
      import { services } from "./services/index.js";
      const defaultCallbacks = {} as const;
      export function createAPIClient(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks: Callbacks): APIQueryClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }, callbacks: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }, callbacks: Callbacks): APIBasicClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks: Callbacks): APIUtilityClientServices<Services, Callbacks>;
      export function createAPIClient<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
          if (callbacksOrOptions) {
              if ("requestFn" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
              if ("queryClient" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
          }
          return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
      }
      type DefaultCallbacks = {};
      type AllCallbacks = Record<never, never>;
      type Services = typeof services;"
    `);
  });

  it('deduplicates and canonically orders required defaultClientCallbacks missing from availableCallbacks', () => {
    const code = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['useMutation', 'useMutation', 'queryOptions'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['operationInvokeFn', 'useQuery'],
      })
    );

    expect(code).toContain(
      'import type { operationInvokeFn, useQuery } from "@openapi-qraft/react/callbacks/index";'
    );
    expect(code).toContain(
      [
        'import { useMutation } from "@openapi-qraft/react/callbacks/useMutation";',
        'import { queryOptions } from "@openapi-qraft/react/callbacks/queryOptions";',
      ].join('\n')
    );
    expect(code).toContain(
      [
        'type AllCallbacks = {',
        '    operationInvokeFn: typeof operationInvokeFn;',
        '    queryOptions: typeof queryOptions;',
        '    useMutation: typeof useMutation;',
        '    useQuery: typeof useQuery;',
        '};',
      ].join('\n')
    );
  });

  it('emits const defaultCallbacks and const allCallbacks after all import declarations', () => {
    const subsetCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['useQuery'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['useQuery', 'useMutation'],
      })
    );

    const lastSubsetImportIndex = subsetCode.lastIndexOf('\nimport ');
    const defaultCallbacksIndex = subsetCode.indexOf(
      'const defaultCallbacks = {'
    );
    expect(lastSubsetImportIndex).toBeGreaterThan(-1);
    expect(defaultCallbacksIndex).toBeGreaterThan(lastSubsetImportIndex);
    expect(subsetCode.indexOf('import { services }')).toBeLessThan(
      defaultCallbacksIndex
    );

    const allCode = astToString(
      getCreateAPIClientFactory({
        servicesDirName: 'services',
        explicitImportExtensions: '.js',
        defaultClientCallbacks: ['all'],
        defaultClientServices: ['all'],
        createAPIClientFnName: 'createAPIClient',
        createAPIClientFnImportTypeOverrides: undefined,
        contextName: undefined,
        availableCallbacks: ['useQuery', 'useMutation'],
      })
    );

    const lastAllImportIndex = allCode.lastIndexOf('\nimport ');
    const allCallbacksIndex = allCode.indexOf('const allCallbacks = {');
    expect(lastAllImportIndex).toBeGreaterThan(-1);
    expect(allCallbacksIndex).toBeGreaterThan(lastAllImportIndex);
    expect(allCode.indexOf('import { services }')).toBeLessThan(
      allCallbacksIndex
    );
  });
});
