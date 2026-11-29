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
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';

export default function SetupScreen(): React.ReactElement {
  const [studentName, setStudentName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    studentName.trim().length > 0 && newPassword.length >= 8 && newPassword === confirmPassword;

  const handleSetup = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/auth/setup', {
        studentName: studentName.trim(),
        newPassword,
      });
      await useAuthStore.getState().updateUser({
        studentName: studentName.trim(),
        mustChangePassword: false,
      });
      // 完成後由根佈局守衛分流至對應角色首頁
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
        <Text className="mt-8 text-2xl font-bold text-gray-900">首次登入設定</Text>
        <Text className="mt-1 text-sm text-gray-500">請設定您的真實姓名與新密碼</Text>

        <Text className="mt-8 mb-2 text-sm font-medium text-gray-700">真實姓名</Text>
        <TextInput
          className="rounded-lg border border-gray-300 px-4 py-3"
          placeholder="輸入姓名"
          value={studentName}
          onChangeText={setStudentName}
        />

        <Text className="mt-4 mb-2 text-sm font-medium text-gray-700">新密碼（至少 8 字元）</Text>
        <TextInput
          className="rounded-lg border border-gray-300 px-4 py-3"
          placeholder="輸入新密碼"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
        />

        <Text className="mt-4 mb-2 text-sm font-medium text-gray-700">確認密碼</Text>
        <TextInput
          className="rounded-lg border border-gray-300 px-4 py-3"
          placeholder="再次輸入密碼"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />

        {newPassword.length > 0 && newPassword.length < 8 && (
          <Text className="mt-2 text-sm text-red-600">密碼至少需 8 字元</Text>
        )}
        {confirmPassword.length > 0 && newPassword !== confirmPassword && (
          <Text className="mt-2 text-sm text-red-600">兩次輸入的密碼不一致</Text>
        )}
        {error && <Text className="mt-4 text-sm text-red-600">{error}</Text>}

        <Pressable
          className={`mt-8 rounded-lg py-4 ${canSubmit && !submitting ? 'bg-blue-600' : 'bg-gray-300'}`}
          disabled={!canSubmit || submitting}
          onPress={handleSetup}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-center font-semibold text-white">完成設定</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
