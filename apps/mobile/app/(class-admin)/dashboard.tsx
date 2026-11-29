import { View, Text, Pressable, ScrollView, ActivityIndicator, Share } from 'react-native';
import { buildCsv } from '@ordering-master/shared/domain/csv';
import { useDashboard } from '@/api/hooks/useSchedule';

export default function DashboardScreen(): React.ReactElement {
  const { data, isLoading } = useDashboard();

  const exportCsv = async (): Promise<void> => {
    if (!data) return;
    const rows = (data.notPickedUp ?? []).map((o: any) => [
      o.student_no?.student_no ?? '',
      o.student_no?.student_name ?? '',
      o.total_amount,
      o.payment_status,
      o.is_picked_up ? '已取餐' : '未取餐',
    ]);
    const csv = buildCsv(['座號', '姓名', '金額', '付款狀態', '取餐狀態'], rows);
    await Share.share({ title: '當日訂單總覽', message: csv });
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }}>
      <View className="mt-14 px-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-bold text-gray-900">班級總覽</Text>
          <Pressable className="rounded-lg bg-orange-500 px-4 py-2" onPress={exportCsv}>
            <Text className="font-semibold text-white">匯出 CSV</Text>
          </Pressable>
        </View>
        <Text className="text-sm text-gray-500">{data?.date}</Text>
      </View>

      <View className="mx-4 mt-4 flex-row flex-wrap gap-3">
        <StatCard label="訂單數" value={String(data?.orderCount ?? 0)} />
        <StatCard label="總金額" value={`$${data?.totalAmount ?? 0}`} />
        <StatCard label="未繳" value={`$${data?.unpaidTotal ?? 0}`} />
        <StatCard label="已取餐" value={`${data?.pickedUpCount ?? 0}`} />
      </View>

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">今日值日生</Text>
        <View className="mt-2 flex-row flex-wrap gap-2">
          {(data?.dutyStudents ?? []).map((no: string) => (
            <View key={no} className="rounded-lg bg-orange-100 px-4 py-2">
              <Text className="font-semibold text-orange-700">{no}</Text>
            </View>
          ))}
          {(data?.dutyStudents ?? []).length === 0 && <Text className="text-gray-500">尚未排定</Text>}
        </View>
      </View>

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">未取餐名單</Text>
        {(data?.notPickedUp ?? []).map((o: any) => (
          <View key={o.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-white p-3">
            <Text className="text-gray-800">{o.student_no?.student_no} {o.student_no?.student_name}</Text>
            <Text className="text-gray-500">${o.total_amount}</Text>
          </View>
        ))}
        {(data?.notPickedUp ?? []).length === 0 && <Text className="mt-2 text-gray-500">全部已取餐</Text>}
      </View>
    </ScrollView>
  );
}

function StatCard({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <View className="min-w-[45%] flex-1 rounded-xl bg-white p-4">
      <Text className="text-sm text-gray-500">{label}</Text>
      <Text className="mt-1 text-2xl font-bold text-gray-900">{value}</Text>
    </View>
  );
}
