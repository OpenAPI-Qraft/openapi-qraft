'use client';

import type { QueryFunctionContext, QueryKey } from '@tanstack/react-query';
import type { ReactElement, ReactNode } from 'react';
import type {
  RequestFn,
  SecuritySchemeHandlers,
} from './lib/createSecureRequestFn.js';
import { QueryClient, useQueries } from '@tanstack/react-query';
import { createElement, Fragment, useEffect, useMemo } from 'react';
import { createSecureRequestFn } from './lib/createSecureRequestFn.js';

export {
  createSecureRequestFn,
  shallowEqualObjects,
  type SecuritySchemeAPIKey,
  type SecuritySchemeBasic,
  type SecuritySchemeBearer,
  type SecuritySchemeCookie,
  type SecuritySchemeHandlers,
} from './lib/createSecureRequestFn.js';

interface QraftSecureRequestFnBaseProps<TRequestFn extends RequestFn> {
  requestFn: TRequestFn;
  securitySchemes: SecuritySchemeHandlers<string>;
}

export interface QraftSecureRequestFnProps<
  TRequestFn extends RequestFn,
> extends QraftSecureRequestFnBaseProps<TRequestFn> {
  children(secureRequestFn: TRequestFn): ReactNode;
  queryClient?: QueryClient;
}

export function QraftSecureRequestFn<TRequestFn extends RequestFn>({
  children,
  requestFn,
  securitySchemes,
  queryClient: inQueryClient,
}: QraftSecureRequestFnProps<TRequestFn>): ReactElement {
  const queryClient = useMemo(
    () =>
      inQueryClient ??
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 300_000,
            gcTime: 300_000,
            refetchOnWindowFocus: false,
            refetchOnMount: false,
            refetchOnReconnect: false,
          },
        },
      }),
    [inQueryClient]
  );

  useEffect(() => {
    queryClient.mount();
    return () => {
      return void queryClient.unmount();
    };
  }, [queryClient]);

  const secureRequestFn = useSecuritySchemeAuth({
    securitySchemes,
    requestFn,
    queryClient,
  });

  return createElement(Fragment, {
    children: children(secureRequestFn),
  });
}

export const useSecuritySchemeAuth = <TRequestFn extends RequestFn>({
  securitySchemes,
  requestFn,
  queryClient,
}: QraftSecureRequestFnBaseProps<TRequestFn> & {
  queryClient: QueryClient;
}): TRequestFn => {
  useQueries(
    {
      queries: Object.entries(securitySchemes).map(
        ([securitySchemeName, securitySchemeHandler]) => {
          const queryKey: QueryKey = [securitySchemeName];
          return {
            enabled: Boolean(queryClient.getQueryData(queryKey)),
            queryKey: queryKey as never,
            queryFn: ({
              signal,
            }: QueryFunctionContext<[keyof typeof securitySchemes]>) => {
              return securitySchemeHandler({ signal, isRefreshing: true });
            },
          };
        }
      ),
    },
    queryClient
  );

  return useMemo(
    () => createSecureRequestFn(securitySchemes, requestFn, queryClient),
    [securitySchemes, requestFn, queryClient]
  ) as TRequestFn;
};
