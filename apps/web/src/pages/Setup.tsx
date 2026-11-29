import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { homeFor } from '@/components/ProtectedRoute';

export default function Setup(): React.ReactElement {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [studentName, setStudentName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = studentName.trim() && newPassword.length >= 8 && newPassword === confirm;

  const handleSetup = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/auth/setup', { studentName: studentName.trim(), newPassword });
      updateUser({ studentName: studentName.trim(), mustChangePassword: false });
      navigate(homeFor(user?.role));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">首次登入設定</h1>
        <p className="mt-1 text-sm text-gray-500">請設定您的真實姓名與新密碼</p>

        <label className="mt-8 mb-2 block text-sm font-medium text-gray-700">真實姓名</label>
        <input
          className="w-full rounded-lg border border-gray-300 px-4 py-3"
          placeholder="輸入姓名"
          value={studentName}
          onChange={(e) => setStudentName(e.target.value)}
        />

        <label className="mt-4 mb-2 block text-sm font-medium text-gray-700">新密碼（至少 8 字元）</label>
        <input
          type="password"
          className="w-full rounded-lg border border-gray-300 px-4 py-3"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />

        <label className="mt-4 mb-2 block text-sm font-medium text-gray-700">確認密碼</label>
        <input
          type="password"
          className="w-full rounded-lg border border-gray-300 px-4 py-3"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />

        {newPassword.length > 0 && newPassword.length < 8 && (
          <p className="mt-2 text-sm text-red-600">密碼至少需 8 字元</p>
        )}
        {confirm.length > 0 && newPassword !== confirm && (
          <p className="mt-2 text-sm text-red-600">兩次輸入的密碼不一致</p>
        )}
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

        <button
          className={`mt-8 w-full rounded-lg py-4 ${canSubmit && !submitting ? 'bg-blue-600' : 'bg-gray-300'}`}
          disabled={!canSubmit || submitting}
          onClick={handleSetup}
        >
          <span className="font-semibold text-white">{submitting ? '送出中…' : '完成設定'}</span>
        </button>
      </div>
    </div>
  );
}
