import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { homeFor } from '@/components/ProtectedRoute';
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

export default function Login(): React.ReactElement {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const [school, setSchool] = useState<SchoolOption | null>(null);
  const [klass, setKlass] = useState<ClassOption | null>(null);
  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: tenants, isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => api.get<{ schools: SchoolOption[] }>('/auth/tenants'),
  });

  const canSubmit = klass !== null && studentNo.trim() && password;

  const handleLogin = async (): Promise<void> => {
    if (!school || !klass) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post<LoginResponse>('/auth/login', {
        schoolCode: school.schoolCode,
        classCode: klass.classCode,
        studentNo: studentNo.trim(),
        password,
      });
      setSession(res.token, res.user);
      navigate(homeFor(res.user.role));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">校園訂餐系統</h1>
        <p className="mt-1 text-sm text-gray-500">選擇學校與班級後登入</p>

        {isLoading ? (
          <p className="mt-8 text-gray-500">載入中…</p>
        ) : (
          <>
            <p className="mt-8 mb-2 text-sm font-medium text-gray-700">選擇學校</p>
            <div className="flex flex-wrap gap-2">
              {(tenants?.schools ?? []).map((s) => (
                <button
                  key={s.id}
                  className={`rounded-lg border px-4 py-2 ${school?.id === s.id ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                  onClick={() => {
                    setSchool(s);
                    setKlass(null);
                  }}
                >
                  <span className={school?.id === s.id ? 'text-blue-700' : 'text-gray-700'}>{s.schoolName}</span>
                </button>
              ))}
            </div>

            {school && (
              <>
                <p className="mt-6 mb-2 text-sm font-medium text-gray-700">選擇班級</p>
                <div className="flex flex-wrap gap-2">
                  {school.classes.map((k) => (
                    <button
                      key={k.id}
                      className={`rounded-lg border px-4 py-2 ${klass?.id === k.id ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                      onClick={() => setKlass(k)}
                    >
                      <span className={klass?.id === k.id ? 'text-blue-700' : 'text-gray-700'}>{k.className}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {klass && (
              <>
                <label className="mt-6 mb-2 block text-sm font-medium text-gray-700">座號</label>
                <input
                  className="w-full rounded-lg border border-gray-300 px-4 py-3"
                  placeholder="例如 05"
                  value={studentNo}
                  onChange={(e) => setStudentNo(e.target.value)}
                />
                <label className="mt-4 mb-2 block text-sm font-medium text-gray-700">密碼</label>
                <input
                  type="password"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3"
                  placeholder="輸入密碼"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </>
            )}
          </>
        )}

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

        <button
          className={`mt-8 w-full rounded-lg py-4 ${canSubmit && !submitting ? 'bg-blue-600' : 'bg-gray-300'}`}
          disabled={!canSubmit || submitting}
          onClick={handleLogin}
        >
          <span className="font-semibold text-white">{submitting ? '登入中…' : '登入'}</span>
        </button>
      </div>
    </div>
  );
}
