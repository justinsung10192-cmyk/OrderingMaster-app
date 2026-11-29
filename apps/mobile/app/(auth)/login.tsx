import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import type { LoginResponse } from '@/types';

interface ClassOption {
  id: string;
  classCode: string;
  className: string;
  pureBalanceMode: boolean;
}

interface SchoolOption {
  id: string;
  schoolCode: string;
  schoolName: string;
  classes: ClassOption[];
}

export default function LoginScreen(): React.ReactElement {
  const [selectedSchool, setSelectedSchool] = useState<SchoolOption | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassOption | null>(null);
  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: tenants, isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => api.get<{ schools: SchoolOption[] }>('/auth/tenants'),
  });

  const canSubmit = selectedClass !== null && studentNo.trim().length > 0 && password.length > 0;

  const handleLogin = async (): Promise<void> => {
    if (!selectedSchool || !selectedClass) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post<LoginResponse>('/auth/login', {
        schoolCode: selectedSchool.schoolCode,
        classCode: selectedClass.classCode,
        studentNo: studentNo.trim(),
        password,
      });
      await useAuthStore.getState().setSession(res.token, res.user);
      // 後續由根佈局守衛依 mustChangePassword / role 自動分流
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-white"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <Text className="mt-8 text-2xl font-bold text-gray-900">校園訂餐系統</Text>
        <Text className="mt-1 text-sm text-gray-500">選擇學校與班級後登入</Text>

        {isLoading ? (
          <ActivityIndicator className="mt-8" />
        ) : (
          <>
            <Text className="mt-8 mb-2 text-sm font-medium text-gray-700">選擇學校</Text>
            <View className="flex-row flex-wrap gap-2">
              {(tenants?.schools ?? []).map((school) => (
                <Pressable
                  key={school.id}
                  className={`rounded-lg border px-4 py-2 ${selectedSchool?.id === school.id ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                  onPress={() => {
                    setSelectedSchool(school);
                    setSelectedClass(null);
                  }}
                >
                  <Text className={selectedSchool?.id === school.id ? 'text-blue-700' : 'text-gray-700'}>
                    {school.schoolName}
                  </Text>
                </Pressable>
              ))}
            </View>

            {selectedSchool && (
              <>
                <Text className="mt-6 mb-2 text-sm font-medium text-gray-700">選擇班級</Text>
                <View className="flex-row flex-wrap gap-2">
                  {selectedSchool.classes.map((klass) => (
                    <Pressable
                      key={klass.id}
                      className={`rounded-lg border px-4 py-2 ${selectedClass?.id === klass.id ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                      onPress={() => setSelectedClass(klass)}
                    >
                      <Text className={selectedClass?.id === klass.id ? 'text-blue-700' : 'text-gray-700'}>
                        {klass.className}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            {selectedClass && (
              <>
                <Text className="mt-6 mb-2 text-sm font-medium text-gray-700">座號</Text>
                <TextInput
                  className="rounded-lg border border-gray-300 px-4 py-3"
                  placeholder="例如 05"
                  value={studentNo}
                  onChangeText={setStudentNo}
                  autoCapitalize="none"
                  keyboardType="default"
                />
                <Text className="mt-4 mb-2 text-sm font-medium text-gray-700">密碼</Text>
                <TextInput
                  className="rounded-lg border border-gray-300 px-4 py-3"
                  placeholder="輸入密碼"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </>
            )}
          </>
        )}

        {error && <Text className="mt-4 text-sm text-red-600">{error}</Text>}

        <Pressable
          className={`mt-8 rounded-lg py-4 ${canSubmit && !submitting ? 'bg-blue-600' : 'bg-gray-300'}`}
          disabled={!canSubmit || submitting}
          onPress={handleLogin}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-center font-semibold text-white">登入</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
