import petClient from '../../api/client.js';

interface PetPanelProps {
  petId: number;
  dynamicParamsOrKey:
    | { path: { petId: number } }
    | ReturnType<typeof petClient.pet.getPetById.getQueryKey>;
}

export function PetPanel({ petId, dynamicParamsOrKey }: PetPanelProps) {
  const { data } = petClient.pet.getPetById.useQuery({ path: { petId } });
  const updatePet = petClient.pet.updatePet.useMutation({ path: { petId } });
  const isFetching = petClient.pet.getPetById.useIsFetching({
    parameters: { path: { petId } },
  });

  const onRefresh = async () => {
    await petClient.pet.getPetById.fetchQuery({
      parameters: { path: { petId } },
      staleTime: 5_000,
    });
    await petClient.pet.getPetById.invalidateQueries();
    await petClient.pet.getPetById.invalidateQueries({ infinite: true });
    const cached = petClient.pet.getPetById.getQueryData({ path: { petId } });
    const dynamicCached =
      petClient.pet.getPetById.getQueryData(dynamicParamsOrKey);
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
