import { useMemo, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useBootstrap } from '@/api/hooks/useOrders';
import { useClassRealtime } from '@/realtime/useClassRealtime';
import { CutoffCountdown } from '@/components/CutoffCountdown';
import { OrderBottomSheet } from '@/components/OrderBottomSheet';
import { useAuthStore } from '@/store/authStore';
import type { MenuItem, Session } from '@/api/types';

export default function OrderHomeScreen(): React.ReactElement {
  const classId = useAuthStore((s) => s.user?.classId ?? null);
  const { data, isLoading } = useBootstrap();
  const [selected, setSelected] = useState<{ session: Session; item: MenuItem } | null>(null);

  useClassRealtime(classId);

  const sessions = useMemo(() => data?.sessions ?? [], [data]);

  const renderSession = ({ item: session }: { item: Session }): React.ReactElement => (
    <View className="mx-4 mb-4 rounded-xl border border-gray-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-bold text-gray-900">{session.store.storeName}</Text>
        {session.isTreat && (
          <View className="rounded-full bg-orange-100 px-3 py-1">
            <Text className="text-xs font-medium text-orange-600">
              請客 剩 ${session.treatRemaining}
            </Text>
          </View>
        )}
      </View>

      <View className="mt-2 flex-row items-center justify-between">
        <Text className="text-sm text-gray-500">{session.orderDate}</Text>
        <CutoffCountdown cutoffTime={session.cutoffTime} />
      </View>

      {session.myOrder && (
        <View className="mt-3 rounded-lg bg-green-50 px-3 py-2">
          <Text className="text-sm font-medium text-green-700">
            已訂購：${session.myOrder.totalAmount}（{session.myOrder.paymentStatus}）
          </Text>
        </View>
      )}

      <View className="mt-3 flex-row flex-wrap gap-2">
        {session.menuItems.map((menu) => (
          <Pressable
            key={menu.id}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
            onPress={() => setSelected({ session, item: menu })}
          >
            <Text className="text-gray-800">{menu.itemName}</Text>
            <Text className="text-xs text-gray-500">${menu.basePrice}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <View className="mb-2 mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">
          訂餐 {data?.classConfig.className ? `· ${data.classConfig.className}` : ''}
        </Text>
        <Text className="text-sm text-gray-500">錢包餘額 ${data?.user.walletBalance ?? 0}</Text>
      </View>

      {sessions.length === 0 ? (
        <ScrollView contentContainerStyle={{ padding: 24, alignItems: 'center' }}>
          <Text className="text-gray-500">目前沒有開放訂餐的場次</Text>
        </ScrollView>
      ) : (
        <FlashList
          data={sessions}
          renderItem={renderSession}
          keyExtractor={(s: Session) => s.id}
          estimatedItemSize={160}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 120 }}
        />
      )}

      <OrderBottomSheet
        session={selected?.session ?? null}
        item={selected?.item ?? null}
        onClose={() => setSelected(null)}
      />
    </View>
  );
}
