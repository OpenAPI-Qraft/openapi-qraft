import type { QraftServiceOperationsToken } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationQuery } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import { qraftAPIClient, requestFn } from '@openapi-qraft/react';
import * as callbacks from '@openapi-qraft/react/callbacks/index';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from './fixtures/api/index.js';

const queryClient = new QueryClient();
const baseUrl = 'https://api.sandbox.monite.com/v1';

// 1. Real generated API client from fixtures
const generatedClient = createAPIClient({
  requestFn,
  baseUrl,
  queryClient,
});

generatedClient.files.findAll.setQueryData(undefined, {
  data: [
    {
      id: 'file-1',
      name: 'invoice.pdf',
      file_type: 'pdf',
      url: 'https://example.com/invoice.pdf',
    },
  ],
});
generatedClient.files.findAll.setQueryData(undefined, (prev) =>
  prev ? { ...prev, data: [...prev.data] } : undefined
);
generatedClient.files.findAll.setInfiniteQueryData(undefined, {
  pages: [{ data: [] }],
  pageParams: [{}],
});
// @ts-expect-error invalid data shape must be rejected on generated client
generatedClient.files.findAll.setQueryData(undefined, { data: 'invalid' });

// 2. Real qraftAPIClient with nullable (T | null) and discriminated union (A | B) operations
type RefereeSchema = {
  url: '/referee';
  method: 'get';
};

type UnionSchema = {
  url: '/union';
  method: 'get';
};

type TestParams = {
  query?: {
    cursor?: string;
    filter?: 'all' | 'active';
  };
};

type Referee = {
  status: 'joined' | 'completed';
  name: string;
};

type NullableReferee = Referee | null;

type DiscriminatedResponse =
  | { kind: 'a'; status: 'joined' | 'completed' }
  | { kind: 'b'; count: number };

interface NullableAndUnionServices {
  referees: {
    getReferee: {
      schema: RefereeSchema;
      [QraftServiceOperationsToken]: ServiceOperationQuery<
        RefereeSchema,
        NullableReferee,
        TestParams,
        Error
      >;
    };
    getDiscriminated: {
      schema: UnionSchema;
      [QraftServiceOperationsToken]: ServiceOperationQuery<
        UnionSchema,
        DiscriminatedResponse,
        TestParams,
        Error
      >;
    };
  };
}

declare const nullableAndUnionServices: NullableAndUnionServices;

const client = qraftAPIClient(nullableAndUnionServices, callbacks, {
  queryClient,
  requestFn,
  baseUrl,
});

declare const referee: Referee;

// Regression: setQueryData must accept object literals and spreads for nullable (T | null) responses
client.referees.getReferee.setQueryData(undefined, {
  ...referee,
  status: 'joined',
});
client.referees.getReferee.setQueryData(undefined, {
  status: 'completed',
  name: 'Alice',
});
client.referees.getReferee.setQueryData(undefined, null);
client.referees.getReferee.setQueryData(undefined, undefined);
client.referees.getReferee.setQueryData(undefined, (prev) =>
  prev ? { ...prev, status: 'completed' } : null
);
client.referees.getReferee.setQueryData(undefined, {
  ...referee,
  // @ts-expect-error invalid status literal must still be rejected
  status: 'invalid',
});
// @ts-expect-error invalid status literal in callback must still be rejected
client.referees.getReferee.setQueryData(undefined, (prev) =>
  prev ? { ...prev, status: 'invalid' } : null
);

// Regression: setQueryData must accept object literals for discriminated object unions (A | B)
client.referees.getDiscriminated.setQueryData(undefined, {
  kind: 'a',
  status: 'joined',
});
client.referees.getDiscriminated.setQueryData(undefined, {
  kind: 'b',
  count: 42,
});
client.referees.getDiscriminated.setQueryData(undefined, (prev) =>
  prev?.kind === 'a'
    ? { ...prev, status: 'completed' }
    : { kind: 'b', count: 1 }
);
// @ts-expect-error invalid status on union branch must be rejected
client.referees.getDiscriminated.setQueryData(undefined, {
  kind: 'a',
  status: 'invalid',
});
client.referees.getDiscriminated.setQueryData(undefined, {
  kind: 'b',
  // @ts-expect-error mismatched field on union branch must be rejected
  status: 'joined',
});

// Control: setQueriesData with nullable responses
client.referees.getReferee.setQueriesData({}, { ...referee, status: 'joined' });
client.referees.getReferee.setQueriesData({}, null);
client.referees.getReferee.setQueriesData({}, (prev) =>
  prev ? { ...prev, status: 'completed' } : null
);
client.referees.getReferee.setQueriesData(
  {},
  {
    ...referee,
    // @ts-expect-error invalid status must be rejected
    status: 'invalid',
  }
);

// setInfiniteQueryData with nullable and union pages
client.referees.getReferee.setInfiniteQueryData(undefined, {
  pages: [{ ...referee, status: 'joined' }, null],
  pageParams: [{ query: { filter: 'all' } }],
});
client.referees.getReferee.setInfiniteQueryData(undefined, (prev) =>
  prev
    ? {
        ...prev,
        pages: [...prev.pages, { status: 'completed', name: 'Bob' }, null],
      }
    : undefined
);
client.referees.getReferee.setInfiniteQueryData(undefined, {
  // @ts-expect-error invalid status in infinite page must be rejected
  pages: [{ status: 'invalid', name: 'Bob' }],
  pageParams: [{}],
});

client.referees.getDiscriminated.setInfiniteQueryData(undefined, {
  pages: [
    { kind: 'a', status: 'joined' },
    { kind: 'b', count: 2 },
  ],
  pageParams: [{}],
});
client.referees.getDiscriminated.setInfiniteQueryData(undefined, {
  // @ts-expect-error invalid union branch in infinite page must be rejected
  pages: [{ kind: 'a', status: 'invalid' }],
  pageParams: [{}],
});
