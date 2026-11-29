import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Alert } from 'react-native';
import { api } from '@/api/client';

export default function TenantsScreen(): React.ReactElement {
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState<'class_admin' | 'user'>('class_admin');
  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  const handleResetRole = async (): Promise<void> => {
    await api.post('/platform/users/reset-role', { userId, role });
    Alert.alert('成功', '角色已更新');
  };

  const handlePublishChangelog = async (): Promise<void> => {
    await api.post('/platform/changelogs', { version, title, notes });
    Alert.alert('成功', '更新日誌已發布');
  };

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">成員與系統</Text>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">指派 / 重設角色</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="使用者 ID" value={userId} onChangeText={setUserId} />
        <View className="mt-3 flex-row gap-2">
          {(['class_admin', 'user'] as const).map((r) => (
            <Pressable
              key={r}
              className={`rounded-lg px-4 py-2 ${role === r ? 'bg-purple-600' : 'bg-white border border-gray-300'}`}
              onPress={() => setRole(r)}
            >
              <Text className={role === r ? 'font-semibold text-white' : 'text-gray-700'}>{r}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable className="mt-4 rounded-lg bg-purple-600 py-3" onPress={handleResetRole}>
          <Text className="text-center font-semibold text-white">套用</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">發布更新日誌</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="版本（如 4.0.0）" value={version} onChangeText={setVersion} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="標題" value={title} onChangeText={setTitle} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="內容" value={notes} onChangeText={setNotes} multiline />
        <Pressable className="mt-4 rounded-lg bg-purple-600 py-3" onPress={handlePublishChangelog}>
          <Text className="text-center font-semibold text-white">發布</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
