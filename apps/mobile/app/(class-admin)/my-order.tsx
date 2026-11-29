import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useBootstrap } from '@/api/hooks/useOrders';
import { CutoffCountdown } from '@/components/CutoffCountdown';
import { OrderBottomSheet } from '@/components/OrderBottomSheet';
import type { MenuItem, Session } from '@/api/types';

export default function MyOrderScreen(): React.ReactElement {
  const { data, isLoading } = useBootstrap();
  const [selected, setSelected] = useState<{ session: Session; item: MenuItem } | null>(null);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator />
      </View>
    );
  }

  const renderSession = ({ item: session }: { item: Session }): React.ReactElement => (
    <View className="mx-4 mb-4 rounded-xl bg-white p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-bold text-gray-900">{session.store.storeName}</Text>
        <CutoffCountdown cutoffTime={session.cutoffTime} />
      </View>
      {session.myOrder && (
        <Text className="mt-2 text-sm text-green-700">已訂：${session.myOrder.totalAmount}</Text>
      )}
      <View className="mt-3 flex-row flex-wrap gap-2">
        {session.menuItems.map((menu) => (
          <Pressable key={menu.id} className="rounded-lg border border-gray-200 px-3 py-2" onPress={() => setSelected({ session, item: menu })}>
            <Text className="text-gray-800">{menu.itemName}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-gray-50">
      <View className="mb-2 mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">我的訂餐</Text>
      </View>
      <FlashList
        data={data?.sessions ?? []}
        renderItem={renderSession}
        keyExtractor={(s: Session) => s.id}
        estimatedItemSize={140}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 120 }}
      />
      <OrderBottomSheet
        session={selected?.session ?? null}
        item={selected?.item ?? null}
        onClose={() => setSelected(null)}
      />
    </View>
  );
}
