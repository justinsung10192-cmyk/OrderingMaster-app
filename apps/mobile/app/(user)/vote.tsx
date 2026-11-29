import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

interface Store {
  id: string;
  storeName: string;
}

export default function VoteScreen(): React.ReactElement {
  const queryClient = useQueryClient();
  const [votedId, setVotedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['catalog'],
    queryFn: () => api.get<{ stores: Store[] }>('/menu/catalog'),
  });

  const voteMutation = useMutation({
    mutationFn: (storeId: string) => api.post('/social/votes', { storeId }),
    onSuccess: () => {
      setVotedId(null);
      queryClient.invalidateQueries({ queryKey: ['votes'] });
    },
  });

  const renderStore = ({ item }: { item: Store }): React.ReactElement => (
    <Pressable
      className="mx-4 mb-3 rounded-xl bg-white p-4"
      onPress={() => {
        setVotedId(item.id);
        voteMutation.mutate(item.id);
      }}
    >
      <Text className="text-lg font-semibold text-gray-900">{item.storeName}</Text>
      <Text className="mt-1 text-sm text-gray-500">點擊投票（本週上限 3 票）</Text>
    </Pressable>
  );

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <View className="mb-2 mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">下週店家許願</Text>
        <Text className="text-sm text-gray-500">選出下週想吃的店家</Text>
      </View>
      <FlashList
        data={data?.stores ?? []}
        renderItem={renderStore}
        keyExtractor={(s: Store) => s.id}
        estimatedItemSize={72}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 120 }}
      />
    </View>
  );
}
