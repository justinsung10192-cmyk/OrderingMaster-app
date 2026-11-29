import { useState } from 'react';
import { api } from '@/api/client';

export default function Tenants(): React.ReactElement {
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState<'class_admin' | 'user'>('class_admin');
  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const handleResetRole = async (): Promise<void> => {
    await api.post('/platform/users/reset-role', { userId, role });
    setMsg('角色已更新');
  };

  const handlePublish = async (): Promise<void> => {
    await api.post('/platform/changelogs', { version, title, notes });
    setMsg('更新日誌已發布');
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">成員與系統</h1>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">指派 / 重設角色</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="使用者 ID" value={userId} onChange={(e) => setUserId(e.target.value)} />
          <div className="mt-3 flex gap-2">
            {(['class_admin', 'user'] as const).map((r) => (
              <button
                key={r}
                className={`rounded-lg px-4 py-2 ${role === r ? 'bg-purple-600 text-white' : 'border border-gray-300 bg-white text-gray-700'}`}
                onClick={() => setRole(r)}
              >
                {r}
              </button>
            ))}
          </div>
          <button className="mt-4 w-full rounded-lg bg-purple-600 py-3" onClick={handleResetRole}>
            <span className="font-semibold text-white">套用</span>
          </button>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">發布更新日誌</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="版本（如 4.0.0）" value={version} onChange={(e) => setVersion(e.target.value)} />
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="標題" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="內容" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="mt-4 w-full rounded-lg bg-purple-600 py-3" onClick={handlePublish}>
            <span className="font-semibold text-white">發布</span>
          </button>
        </div>
      </div>

      {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}
    </div>
  );
}
