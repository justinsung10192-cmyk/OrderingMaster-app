import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';

export default function Settings(): React.ReactElement {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [recName, setRecName] = useState('');
  const [recReason, setRecReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>): Promise<void> => {
    setMsg(null);
    try {
      await fn();
      setMsg('操作成功');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const logout = (): void => {
    clearSession();
    navigate('/login');
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">設定</h1>
      <p className="mt-1 text-sm text-gray-500">
        {user?.studentName}（座號 {user?.studentNo}）
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">修改密碼</p>
          <input type="password" className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="舊密碼" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
          <input type="password" className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="新密碼（至少 8 字元）" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <button className="mt-3 w-full rounded-lg bg-blue-600 py-3" onClick={() => run(() => api.post('/auth/change-password', { oldPassword, newPassword }))}>
            <span className="font-semibold text-white">更新密碼</span>
          </button>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">請假申請（當天 09:00 前）</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="日期 YYYY-MM-DD" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="請假原因" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
          <button className="mt-3 w-full rounded-lg bg-blue-600 py-3" onClick={() => run(() => api.post('/social/leaves', { leaveDate, reason: leaveReason }))}>
            <span className="font-semibold text-white">送出申請</span>
          </button>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">推薦店家</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="店名" value={recName} onChange={(e) => setRecName(e.target.value)} />
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="推薦理由（選填）" value={recReason} onChange={(e) => setRecReason(e.target.value)} />
          <button className="mt-3 w-full rounded-lg bg-blue-600 py-3" onClick={() => run(() => api.post('/social/recommendations', { storeName: recName, reason: recReason }))}>
            <span className="font-semibold text-white">送出推薦</span>
          </button>
        </div>
      </div>

      {msg && <p className="mt-4 text-sm text-gray-600">{msg}</p>}

      <button className="mt-6 rounded-lg bg-red-600 px-6 py-3" onClick={logout}>
        <span className="font-semibold text-white">登出</span>
      </button>
    </div>
  );
}
