import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

export default function GovernanceScreen(): React.ReactElement {
  const qc = useQueryClient();

  const { data: members } = useQuery({ queryKey: ['members'], queryFn: () => api.get('/class/members') });
  const { data: leaves } = useQuery({ queryKey: ['leaves'], queryFn: () => api.get('/social/leaves') });

  const addMember = useMutation({
    mutationFn: (payload: unknown) => api.post('/class/members', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }),
  });
  const reviewLeave = useMutation({
    mutationFn: (payload: { id: string; status: 'Approved' | 'Rejected' }) =>
      api.patch(`/social/leaves/${payload.id}`, { status: payload.status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaves'] }),
  });
  const broadcast = useMutation({
    mutationFn: (payload: { title: string; body: string }) => api.post('/class/broadcast', payload),
  });

  const [studentNo, setStudentNo] = useState('');
  const [studentName, setStudentName] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const handleBackup = async (): Promise<void> => {
    const data = await api.get('/class/backup');
    Alert.alert('備份', `已匯出 ${JSON.stringify(data).length} 字元的備份資料`);
  };

  const handleReset = async (): Promise<void> => {
    Alert.alert('重置確認', '此操作將清除本班業務資料，確定？', [
      { text: '取消', style: 'cancel' },
      { text: '確定', style: 'destructive', onPress: async () => {
          await api.post('/class/reset', { confirm: 'RESET' });
          Alert.alert('完成', '已重置');
        } },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">班級治理</Text>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">新增成員</Text>
        <View className="mt-2 flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="座號" value={studentNo} onChangeText={setStudentNo} />
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="姓名" value={studentName} onChangeText={setStudentName} />
        </View>
        <Pressable className="mt-3 rounded-lg bg-orange-500 py-3" onPress={() => addMember.mutate({ studentNo, studentName })}>
          <Text className="text-center font-semibold text-white">新增</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4">
        <Text className="text-lg font-bold text-gray-900">成員</Text>
        {(members as any)?.members?.map((m: any) => (
          <View key={m.id} className="mt-2 flex-row items-center justify-between rounded-lg bg-white p-3">
            <Text className="text-gray-800">{m.student_no} {m.student_name}</Text>
            <Text className="text-xs text-gray-500">{m.role}</Text>
          </View>
        ))}
      </View>

      <View className="mx-4 mt-4">
        <Text className="text-lg font-bold text-gray-900">請假審核</Text>
        {(leaves as any)?.leaves?.filter((l: any) => l.status === 'Pending').map((l: any) => (
          <View key={l.id} className="mt-2 rounded-lg bg-white p-3">
            <Text className="text-gray-800">{l.leave_date} · {l.reason}</Text>
            <View className="mt-2 flex-row gap-2">
              <Pressable className="rounded bg-green-100 px-4 py-1" onPress={() => reviewLeave.mutate({ id: l.id, status: 'Approved' })}>
                <Text className="text-green-700">核准</Text>
              </Pressable>
              <Pressable className="rounded bg-red-100 px-4 py-1" onPress={() => reviewLeave.mutate({ id: l.id, status: 'Rejected' })}>
                <Text className="text-red-700">拒絕</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {(leaves as any)?.leaves?.filter((l: any) => l.status === 'Pending').length === 0 && (
          <Text className="mt-2 text-gray-500">無待審核請假</Text>
        )}
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">全班推播</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="標題" value={title} onChangeText={setTitle} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="內容" value={body} onChangeText={setBody} multiline />
        <Pressable className="mt-3 rounded-lg bg-orange-500 py-3" onPress={() => broadcast.mutate({ title, body })}>
          <Text className="text-center font-semibold text-white">發送</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4 flex-row gap-3">
        <Pressable className="flex-1 rounded-lg bg-blue-600 py-3" onPress={handleBackup}>
          <Text className="text-center font-semibold text-white">備份</Text>
        </Pressable>
        <Pressable className="flex-1 rounded-lg bg-red-600 py-3" onPress={handleReset}>
          <Text className="text-center font-semibold text-white">重置</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
