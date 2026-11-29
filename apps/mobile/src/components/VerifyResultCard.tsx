import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, Alert } from 'react-native';
import { api } from '@/api/client';

export interface ResolveResult {
  student: { id: string; student_no: string; student_name: string; wallet_balance: number };
  totalUnpaid: number;
  todayOrders: { id: string; total_amount: number; payment_status: string; is_picked_up: boolean }[];
  unpaidOrders: { id: string; total_amount: number; payment_status: string }[];
}

interface Props {
  data: ResolveResult;
  onChanged: () => void;
}

/**
 * 現場核銷統一學生帳務卡片：餘額、欠費、快速儲值 / 結清 / 取餐。
 */
export function VerifyResultCard({ data, onChanged }: Props): React.ReactElement {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const handleTopup = async (): Promise<void> => {
    const value = Number(amount);
    if (!value || value <= 0) return;
    setBusy(true);
    try {
      await api.post('/wallet/topup', { userId: data.student.id, amount: value, memo: '現場儲值' });
      setAmount('');
      onChanged();
    } catch (e) {
      Alert.alert('錯誤', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSettle = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post('/wallet/settle-cash', {
        userId: data.student.id,
        orderIds: data.unpaidOrders.map((o) => o.id),
      });
      onChanged();
    } catch (e) {
      Alert.alert('錯誤', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePickup = async (orderId: string): Promise<void> => {
    await api.post(`/orders/${orderId}/pickup`, { pickedUp: true });
    onChanged();
  };

  return (
    <View className="rounded-xl bg-white p-4">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-lg font-bold text-gray-900">{data.student.student_name}</Text>
          <Text className="text-sm text-gray-500">座號 {data.student.student_no}</Text>
        </View>
        <View className="items-end">
          <Text className="text-sm text-gray-500">餘額</Text>
          <Text className="text-2xl font-bold text-blue-600">${data.student.wallet_balance}</Text>
        </View>
      </View>

      {data.totalUnpaid > 0 && (
        <View className="mt-3 rounded-lg bg-red-50 px-3 py-2">
          <Text className="font-medium text-red-600">待繳 ${data.totalUnpaid}</Text>
        </View>
      )}

      <View className="mt-4 flex-row items-center gap-2">
        <TextInput
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2"
          placeholder="儲值金額"
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
        />
        <Pressable className="rounded-lg bg-green-600 px-4 py-2" onPress={handleTopup} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text className="font-semibold text-white">儲值</Text>}
        </Pressable>
      </View>

      {data.unpaidOrders.length > 0 && (
        <Pressable className="mt-3 rounded-lg bg-blue-600 py-2" onPress={handleSettle} disabled={busy}>
          <Text className="text-center font-semibold text-white">現金結清全部欠費</Text>
        </Pressable>
      )}

      <Text className="mt-4 font-semibold text-gray-900">今日訂單</Text>
      {(data.todayOrders ?? []).map((order) => (
        <View key={order.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
          <Text className="text-gray-800">${order.total_amount} · {order.payment_status}</Text>
          {!order.is_picked_up ? (
            <Pressable className="rounded bg-orange-100 px-3 py-1" onPress={() => handlePickup(order.id)}>
              <Text className="text-orange-700">取餐</Text>
            </Pressable>
          ) : (
            <Text className="text-green-600">已取餐</Text>
          )}
        </View>
      ))}
    </View>
  );
}
