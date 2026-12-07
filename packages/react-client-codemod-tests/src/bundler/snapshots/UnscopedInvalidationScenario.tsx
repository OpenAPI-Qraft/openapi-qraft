import type {
  InvalidateQueryFilters,
  OperationError,
} from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';
import { useQuery, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { qraftShimQueryFilter } from './qraft-migration-shims';

type FilesOp = Services['files']['getFiles'];
type FilesSchema = FilesOp['schema'];
type FilesParams = FilesOp['types']['parameters'];
type FilesData = FilesOp['types']['data'];
type FilesError = FilesOp['types']['error'];

export type DynamicFilesInvalidateFilter = InvalidateQueryFilters<
  FilesSchema,
  FilesData,
  boolean,
  FilesParams,
  OperationError<FilesError>
>;

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function UnscopedInvalidationView() {
  const queryClient = useQueryClient();
  const regularFiles = useQuery(api.files.getFiles.queryOptions({
    query: { id__in: ['regular-1'] },
    header: DEFAULT_HEADER,
  }));

  const infiniteFiles = useInfiniteQuery(api.files.getFiles.infiniteQueryOptions({
    query: { id__in: ['infinite-1'] },
    header: DEFAULT_HEADER,
  }, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }));

  const unrelatedPolicy = useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: 'unrelated-1' },
    header: DEFAULT_HEADER,
  }));

  const handleInvalidateAllFiles = () => {
    void queryClient.invalidateQueries({
      queryKey: [api.files.getFiles.schema]
    });
  };

  return (
    <div>
      <div data-testid="regular-files-id">
        {regularFiles.data?.query?.id__in?.join(',') ?? 'loading'}
      </div>
      <div data-testid="infinite-files-pages">
        {infiniteFiles.data?.pages
          .map((page) => page.query?.page ?? '')
          .join(',') ?? 'loading'}
      </div>
      <div data-testid="unrelated-policy-id">
        {unrelatedPolicy.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <button type="button" onClick={handleInvalidateAllFiles}>
        Invalidate all files
      </button>
    </div>
  );
}

export function DynamicFilterInvalidationView({
  dynamicFilter,
}: {
  dynamicFilter: DynamicFilesInvalidateFilter;
}) {
  const queryClient = useQueryClient();
  const regularFiles = useQuery(api.files.getFiles.queryOptions({
    query: { id__in: ['regular-dyn'] },
    header: DEFAULT_HEADER,
  }));

  const infiniteFiles = useInfiniteQuery(api.files.getFiles.infiniteQueryOptions({
    query: { id__in: ['infinite-dyn'] },
    header: DEFAULT_HEADER,
  }, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }));

  const handleInvalidateFilteredFiles = () => {
    void queryClient.invalidateQueries(qraftShimQueryFilter(api.files.getFiles.schema, dynamicFilter));
  };

  return (
    <div>
      <div data-testid="dynamic-regular-files-id">
        {regularFiles.data?.query?.id__in?.join(',') ?? 'loading'}
      </div>
      <div data-testid="dynamic-infinite-files-pages">
        {infiniteFiles.data?.pages
          .map((page) => page.query?.page ?? '')
          .join(',') ?? 'loading'}
      </div>
      <button type="button" onClick={handleInvalidateFilteredFiles}>
        Invalidate filtered files
      </button>
    </div>
  );
}
