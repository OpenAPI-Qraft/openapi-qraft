import petClient from '../../api/client.js';
import {
  useQuery,
  useMutation,
  useIsFetching,
  useQueryClient,
} from '@tanstack/react-query';
import { qraftShimQueryParams } from '../../api/qraft-migration-shims.js';

interface PetPanelProps {
  petId: number;
  dynamicParamsOrKey:
    | { path: { petId: number } }
    | ReturnType<typeof petClient.pet.getPetById.getQueryKey>;
}

export function PetPanel({ petId, dynamicParamsOrKey }: PetPanelProps) {
  const queryClient = useQueryClient();
  const { data } = useQuery(
    petClient.pet.getPetById.queryOptions({ path: { petId } })
  );
  const updatePet = useMutation(
    petClient.pet.updatePet.mutationOptions({ path: { petId } })
  );
  const isFetching = useIsFetching(
    petClient.pet.getPetById.queryFilter({
      parameters: { path: { petId } },
    })
  );

  const onRefresh = async () => {
    await queryClient.fetchQuery(
      petClient.pet.getPetById.queryOptions(
        { path: { petId } },
        {
          staleTime: 5_000,
        }
      )
    );
    await queryClient.invalidateQueries({
      queryKey: [petClient.pet.getPetById.schema],
    });
    await queryClient.invalidateQueries(
      petClient.pet.getPetById.infiniteQueryFilter()
    );
    const cached = queryClient.getQueryData(
      petClient.pet.getPetById.getQueryKey({ path: { petId } })
    );
    const dynamicCached = queryClient.getQueryData(
      petClient.pet.getPetById.getQueryKey(
        qraftShimQueryParams(dynamicParamsOrKey)
      )
    );
    // TODO(@openapi-qraft/codemod): getQueriesData was kept intentionally to preserve Qraft type inference
    const kept = petClient.pet.getPetById.getQueriesData();
    return { cached, dynamicCached, kept };
  };

  return (
    <div data-fetching={isFetching}>
      <span>{data?.name}</span>
      <button onClick={() => updatePet.mutate({ name: 'Rex' })}>Save</button>
      <button onClick={() => void onRefresh()}>Refresh</button>
    </div>
  );
}
