import { useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator, TextInput } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Brightness from 'expo-brightness';
import {
  useWalletLedger,
  useDebts,
  useCreateDebt,
  useSettleDebt,
  useVerifyToken,
} from '@/api/hooks/useWallet';
import type { VerifyTokenResult } from '@/api/types';

export default function WalletScreen(): React.ReactElement {
  const { data, isLoading } = useWalletLedger();
  const { data: debts } = useDebts();
  const verifyToken = useVerifyToken();
  const createDebt = useCreateDebt();
  const settleDebt = useSettleDebt();

  const [token, setToken] = useState<VerifyTokenResult | null>(null);
  const [debtorNo, setDebtorNo] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtReason, setDebtReason] = useState('');

  const showPickupToken = async (): Promise<void> => {
    const result = await verifyToken.mutateAsync({ purpose: 'pickup' });
    setToken(result);
    await Brightness.setBrightnessAsync(1);
  };

  const closeToken = async (): Promise<void> => {
    setToken(null);
    await Brightness.setBrightnessAsync(0.5);
  };

  const handleCreateDebt = async (): Promise<void> => {
    await createDebt.mutateAsync({
      debtorStudentNo: debtorNo,
      amount: Number(debtAmount),
      reason: debtReason,
    });
    setDebtorNo('');
    setDebtAmount('');
    setDebtReason('');
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }}>
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">錢包</Text>
        <View className="mt-4 rounded-xl bg-blue-600 p-5">
          <Text className="text-sm text-blue-100">餘額</Text>
          <Text className="mt-1 text-4xl font-bold text-white">${data?.walletBalance ?? 0}</Text>
          {data && data.totalDebt > 0 && (
            <Text className="mt-2 text-sm text-blue-100">待繳 ${data.totalDebt}</Text>
          )}
        </View>
      </View>

      {token ? (
        <View className="mx-4 mt-4 rounded-xl bg-white p-5">
          <Text className="text-center text-lg font-bold text-gray-900">取餐憑證</Text>
          <View className="my-4 items-center">
            <QRCode value={token.qrPayload} size={200} />
          </View>
          <Text className="text-center text-3xl font-bold tracking-widest text-gray-900">{token.pin}</Text>
          <Text className="mt-2 text-center text-sm text-gray-500">5 分鐘內有效</Text>
          <Pressable className="mt-4 rounded-lg bg-gray-200 py-3" onPress={closeToken}>
            <Text className="text-center font-semibold text-gray-700">關閉</Text>
          </Pressable>
        </View>
      ) : (
        <View className="mx-4 mt-4">
          <Pressable className="rounded-lg bg-orange-500 py-4" onPress={showPickupToken}>
            <Text className="text-center font-semibold text-white">出示取餐碼（QR / PIN）</Text>
          </Pressable>
        </View>
      )}

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">交易明細</Text>
        {(data?.transactions ?? []).length === 0 ? (
          <Text className="mt-2 text-gray-500">尚無交易紀錄</Text>
        ) : (
          (data?.transactions ?? []).map((tx) => (
            <View key={tx.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-white p-3">
              <View>
                <Text className="text-gray-800">{tx.memo || tx.txType}</Text>
                <Text className="text-xs text-gray-400">{new Date(tx.createdAt).toLocaleString()}</Text>
              </View>
              <Text className={tx.amountDelta >= 0 ? 'font-semibold text-green-600' : 'font-semibold text-red-600'}>
                {tx.amountDelta >= 0 ? '+' : ''}{tx.amountDelta}
              </Text>
            </View>
          ))
        )}
      </View>

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">同儕欠費</Text>
        <Text className="mt-2 text-sm font-medium text-gray-600">我欠別人（payables）</Text>
        {(debts?.payables ?? []).map((d: any) => (
          <View key={d.id} className="mt-2 rounded-lg bg-white p-3">
            <Text className="text-gray-800">{d.reason}</Text>
            <Text className="text-sm text-gray-500">${d.amount}</Text>
          </View>
        ))}
        <Text className="mt-4 text-sm font-medium text-gray-600">別人欠我（receivables）</Text>
        {(debts?.receivables ?? []).map((d: any) => (
          <View key={d.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-white p-3">
            <View>
              <Text className="text-gray-800">{d.reason}</Text>
              <Text className="text-sm text-gray-500">${d.amount}</Text>
            </View>
            {!d.is_settled && (
              <Pressable className="rounded bg-green-100 px-3 py-1" onPress={() => settleDebt.mutate(d.id)}>
                <Text className="text-green-700">已還款</Text>
              </Pressable>
            )}
          </View>
        ))}

        <View className="mt-4 rounded-lg bg-white p-4">
          <Text className="font-medium text-gray-800">新增欠費（代墊）</Text>
          <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="對方座號" value={debtorNo} onChangeText={setDebtorNo} />
          <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="金額" value={debtAmount} onChangeText={setDebtAmount} keyboardType="numeric" />
          <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="事由" value={debtReason} onChangeText={setDebtReason} />
          <Pressable className="mt-3 rounded-lg bg-blue-600 py-3" onPress={handleCreateDebt}>
            <Text className="text-center font-semibold text-white">記帳</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}
