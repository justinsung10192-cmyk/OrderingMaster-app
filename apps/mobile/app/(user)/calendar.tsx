import { useMemo, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

interface CalendarEvent {
  id: string;
  eventDate: string;
  category: string;
  title: string;
  description: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  考試: 'bg-red-100 text-red-700',
  作業: 'bg-blue-100 text-blue-700',
  活動: 'bg-green-100 text-green-700',
  其他: 'bg-gray-100 text-gray-700',
};

export default function CalendarScreen(): React.ReactElement {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const { data, isLoading } = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => api.get<{ events: CalendarEvent[] }>(`/social/calendar?month=${month}`),
  });

  const events = useMemo(() => data?.events ?? [], [data]);

  const shiftMonth = (delta: number): void => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y as number, (m as number) - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  const renderEvent = ({ item }: { item: CalendarEvent }): React.ReactElement => (
    <View className="mx-4 mb-3 rounded-xl bg-white p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-gray-500">{item.eventDate}</Text>
        <View className={`rounded-full px-2 py-1 ${CATEGORY_COLORS[item.category] ?? CATEGORY_COLORS['其他']}`}>
          <Text className="text-xs font-medium">{item.category}</Text>
        </View>
      </View>
      <Text className="mt-1 text-lg font-semibold text-gray-900">{item.title}</Text>
      {item.description ? <Text className="mt-1 text-sm text-gray-500">{item.description}</Text> : null}
    </View>
  );

  return (
    <View className="flex-1 bg-gray-50">
      <View className="mt-14 px-4">
        <View className="flex-row items-center justify-between">
          <Pressable className="rounded-lg border border-gray-300 px-4 py-2" onPress={() => shiftMonth(-1)}>
            <Text>‹</Text>
          </Pressable>
          <Text className="text-2xl font-bold text-gray-900">{month}</Text>
          <Pressable className="rounded-lg border border-gray-300 px-4 py-2" onPress={() => shiftMonth(1)}>
            <Text>›</Text>
          </Pressable>
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlashList
          data={events}
          renderItem={renderEvent}
          keyExtractor={(e: CalendarEvent) => e.id}
          estimatedItemSize={100}
          contentContainerStyle={{ paddingTop: 16, paddingBottom: 120 }}
          ListEmptyComponent={<Text className="mt-8 text-center text-gray-500">本月尚無事件</Text>}
        />
      )}
    </View>
  );
}
