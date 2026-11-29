import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

export default function SchoolsScreen(): React.ReactElement {
  const qc = useQueryClient();

  const { data: overview } = useQuery({ queryKey: ['overview'], queryFn: () => api.get('/platform/overview') });
  const { data: schools } = useQuery({ queryKey: ['schools'], queryFn: () => api.get('/platform/schools') });

  const createSchool = useMutation({
    mutationFn: (payload: { schoolCode: string; schoolName: string }) => api.post('/platform/schools', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['schools'] }),
  });
  const createClass = useMutation({
    mutationFn: (payload: unknown) => api.post('/platform/classes', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['schools'] }),
  });

  const [schoolCode, setSchoolCode] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [classSchoolId, setClassSchoolId] = useState('');
  const [classCode, setClassCode] = useState('');
  const [className, setClassName] = useState('');
  const [adminNo, setAdminNo] = useState('');
  const [adminName, setAdminName] = useState('');

  const handleCreateSchool = async (): Promise<void> => {
    await createSchool.mutateAsync({ schoolCode, schoolName });
    Alert.alert('成功', '學校已建立');
    setSchoolCode('');
    setSchoolName('');
  };

  const handleCreateClass = async (): Promise<void> => {
    await createClass.mutateAsync({
      schoolId: classSchoolId,
      classCode,
      className,
      initialAdmin: { studentNo: adminNo, studentName: adminName },
    });
    Alert.alert('成功', '班級已建立並指派首位班代');
  };

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">平台控制台</Text>
        <View className="mt-3 flex-row gap-3">
          <Text className="rounded-lg bg-white px-4 py-2">學校 {String((overview as any)?.schoolCount ?? 0)}</Text>
          <Text className="rounded-lg bg-white px-4 py-2">班級 {String((overview as any)?.classCount ?? 0)}</Text>
          <Text className="rounded-lg bg-white px-4 py-2">用戶 {String((overview as any)?.activeUserCount ?? 0)}</Text>
        </View>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">建立學校</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="學校代碼（如 TNSSH）" value={schoolCode} onChangeText={setSchoolCode} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="學校名稱" value={schoolName} onChangeText={setSchoolName} />
        <Pressable className="mt-3 rounded-lg bg-purple-600 py-3" onPress={handleCreateSchool}>
          <Text className="text-center font-semibold text-white">建立學校</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">建立班級（含首位班代）</Text>
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="學校 ID" value={classSchoolId} onChangeText={setClassSchoolId} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="班級代碼" value={classCode} onChangeText={setClassCode} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="班級名稱" value={className} onChangeText={setClassName} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="班代座號" value={adminNo} onChangeText={setAdminNo} />
        <TextInput className="mt-2 rounded-lg border border-gray-300 px-3 py-2" placeholder="班代姓名" value={adminName} onChangeText={setAdminName} />
        <Pressable className="mt-3 rounded-lg bg-purple-600 py-3" onPress={handleCreateClass}>
          <Text className="text-center font-semibold text-white">建立班級</Text>
        </Pressable>
      </View>

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">學校列表</Text>
        {((schools as any)?.schools ?? []).map((s: any) => (
          <View key={s.id} className="mt-2 rounded-lg bg-white p-3">
            <Text className="text-gray-900">{s.school_code} · {s.school_name}</Text>
            <Text className="text-xs text-gray-500">{s.classes?.length ?? 0} 個班級</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
