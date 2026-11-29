import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

interface Store {
  id: string;
  storeName: string;
}

export default function Vote(): React.ReactElement {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['catalog'],
    queryFn: () => api.get<{ stores: Store[] }>('/menu/catalog'),
  });

  const voteMutation = useMutation({
    mutationFn: (storeId: string) => api.post('/social/votes', { storeId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['votes'] }),
  });

  if (isLoading) return <p className="py-10 text-center text-gray-500">載入中…</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">下週店家許願</h1>
      <p className="text-sm text-gray-500">選出下週想吃的店家（本週上限 3 票）</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(data?.stores ?? []).map((store) => (
          <button
            key={store.id}
            className="rounded-xl bg-white p-4 text-left shadow-sm hover:shadow"
            onClick={() => voteMutation.mutate(store.id)}
          >
            <span className="text-lg font-semibold text-gray-900">{store.storeName}</span>
            <span className="mt-1 block text-sm text-gray-500">點擊投票</span>
          </button>
        ))}
      </div>
    </div>
  );
}
