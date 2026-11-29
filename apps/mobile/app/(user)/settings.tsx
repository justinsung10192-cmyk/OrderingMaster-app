import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';

export default function SettingsScreen(): React.ReactElement {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [recName, setRecName] = useState('');
  const [recReason, setRecReason] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post('/auth/change-password', { oldPassword, newPassword });
      Alert.alert('成功', '密碼已更新');
      setOldPassword('');
      setNewPassword('');
    } catch (e) {
      Alert.alert('錯誤', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post('/social/leaves', { leaveDate, reason: leaveReason });
      Alert.alert('成功', '請假申請已送出');
      setLeaveDate('');
      setLeaveReason('');
    } catch (e) {
      Alert.alert('錯誤', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRecommendation = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post('/social/recommendations', { storeName: recName, reason: recReason });
      Alert.alert('成功', '已推薦店家');
      setRecName('');
      setRecReason('');
    } catch (e) {
      Alert.alert('錯誤', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    await useAuthStore.getState().clearSession();
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }}>
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">設定</Text>
        <Text className="mt-1 text-sm text-gray-500">
          {user?.studentName}（座號 {user?.studentNo}）
        </Text>
      </View>

      <View className="mx-4 mt-6 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">修改密碼</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="舊密碼" value={oldPassword} onChangeText={setOldPassword} secureTextEntry />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="新密碼（至少 8 字元）" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
        <Pressable className="mt-3 rounded-lg bg-blue-600 py-3" onPress={handleChangePassword} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">更新密碼</Text>}
        </Pressable>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">請假申請（當天 09:00 前）</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期 YYYY-MM-DD" value={leaveDate} onChangeText={setLeaveDate} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="請假原因" value={leaveReason} onChangeText={setLeaveReason} />
        <Pressable className="mt-3 rounded-lg bg-blue-600 py-3" onPress={handleLeave} disabled={busy}>
          <Text className="text-center font-semibold text-white">送出申請</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">推薦店家</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="店名" value={recName} onChangeText={setRecName} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="推薦理由（選填）" value={recReason} onChangeText={setRecReason} />
        <Pressable className="mt-3 rounded-lg bg-blue-600 py-3" onPress={handleRecommendation} disabled={busy}>
          <Text className="text-center font-semibold text-white">送出推薦</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-6">
        <Pressable className="rounded-lg bg-red-600 py-4" onPress={handleLogout}>
          <Text className="text-center font-semibold text-white">登出</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
