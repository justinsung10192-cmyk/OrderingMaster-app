import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import {
  useSchedule,
  useCreateSession,
  useDeleteSession,
  usePublishWeek,
  useAddHoliday,
  useDeleteHoliday,
  useAddRecurring,
  useDeleteRecurring,
  useSetDuty,
} from '@/api/hooks/useSchedule';
import { useCatalog } from '@/api/hooks/useMenu';

export default function ScheduleScreen(): React.ReactElement {
  const { data, isLoading } = useSchedule();
  const { data: catalog } = useCatalog();
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();
  const publishWeek = usePublishWeek();
  const addHoliday = useAddHoliday();
  const deleteHoliday = useDeleteHoliday();
  const addRecurring = useAddRecurring();
  const deleteRecurring = useDeleteRecurring();
  const setDuty = useSetDuty();

  const [weekLabel, setWeekLabel] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [storeId, setStoreId] = useState('');
  const [cutoffTime, setCutoffTime] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [dutyDate, setDutyDate] = useState('');
  const [dutyNos, setDutyNos] = useState('');

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator />
      </View>
    );
  }

  const stores = (catalog as any)?.stores ?? [];

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">週排程管理</Text>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">一鍵公布整週</Text>
        <View className="mt-2 flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="週別 2026-W49" value={weekLabel} onChangeText={setWeekLabel} />
          <Pressable className="rounded-lg bg-orange-500 px-4 py-2" onPress={() => publishWeek.mutate(weekLabel)}>
            <Text className="font-semibold text-white">公布</Text>
          </Pressable>
        </View>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">新增場次</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期 YYYY-MM-DD" value={orderDate} onChangeText={setOrderDate} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="店家 ID" value={storeId} onChangeText={setStoreId} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="截止時間 ISO" value={cutoffTime} onChangeText={setCutoffTime} />
        <Pressable
          className="mt-3 rounded-lg bg-orange-500 py-3"
          onPress={() => createSession.mutate({ orderDate, storeId, cutoffTime, isTreat: false, treatCap: 0, isOpen: false })}
        >
          <Text className="text-center font-semibold text-white">建立場次</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4">
        <Text className="text-lg font-bold text-gray-900">場次列表</Text>
        {(data?.sessions ?? []).map((s: any) => (
          <View key={s.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-white p-3">
            <View>
              <Text className="text-gray-900">{s.order_date} · {s.store?.store_name}</Text>
              <Text className="text-xs text-gray-500">{s.is_open ? '已公布' : '草稿'}</Text>
            </View>
            <Pressable className="rounded bg-red-100 px-3 py-1" onPress={() => deleteSession.mutate(s.id)}>
              <Text className="text-red-600">刪除</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View className="mx-4 mt-6 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">放假日</Text>
        <View className="mt-2 flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期 YYYY-MM-DD" value={holidayDate} onChangeText={setHolidayDate} />
          <Pressable className="rounded-lg bg-orange-500 px-4 py-2" onPress={() => addHoliday.mutate({ date: holidayDate })}>
            <Text className="font-semibold text-white">新增</Text>
          </Pressable>
        </View>
        {(data?.holidays ?? []).map((h: any) => (
          <View key={h.id} className="mt-2 flex-row items-center justify-between">
            <Text className="text-gray-700">{h.holiday_date}</Text>
            <Pressable onPress={() => deleteHoliday.mutate(h.holiday_date)}>
              <Text className="text-red-600">移除</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View className="mx-4 mt-6 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">固定店家</Text>
        {stores.map((s: any) => (
          <View key={s.id} className="mt-2 flex-row items-center justify-between">
            <Text className="text-gray-700">{s.storeName}</Text>
            <Pressable className="rounded bg-orange-100 px-3 py-1" onPress={() => addRecurring.mutate({ storeId: s.id, cutoffHhmm: '10:00' })}>
              <Text className="text-orange-700">設為固定</Text>
            </Pressable>
          </View>
        ))}
        {(data?.recurring ?? []).map((r: any) => (
          <View key={r.id} className="mt-2 flex-row items-center justify-between">
            <Text className="text-gray-700">{r.store?.store_name} · {r.cutoff_hhmm}</Text>
            <Pressable onPress={() => deleteRecurring.mutate(r.id)}>
              <Text className="text-red-600">清除</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View className="mx-4 mt-6 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">手動值日生</Text>
        <View className="mt-2 flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期" value={dutyDate} onChangeText={setDutyDate} />
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="座號（逗號分隔）" value={dutyNos} onChangeText={setDutyNos} />
        </View>
        <Pressable
          className="mt-3 rounded-lg bg-orange-500 py-2"
          onPress={() => setDuty.mutate({ date: dutyDate, studentNos: dutyNos.split(',').map((s) => s.trim()).filter(Boolean) })}
        >
          <Text className="text-center font-semibold text-white">設定</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
