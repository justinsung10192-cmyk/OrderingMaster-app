import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

export default function Governance(): React.ReactElement {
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
  const [msg, setMsg] = useState<string | null>(null);

  const handleBackup = async (): Promise<void> => {
    const data = await api.get('/class/backup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'class-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = async (): Promise<void> => {
    if (confirm('此操作將清除本班業務資料，確定？')) {
      await api.post('/class/reset', { confirm: 'RESET' });
      setMsg('已重置');
    }
  };

  const pendingLeaves = (leaves as any)?.leaves?.filter((l: any) => l.status === 'Pending') ?? [];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">班級治理</h1>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">新增成員</p>
          <div className="mt-2 flex gap-2">
            <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="座號" value={studentNo} onChange={(e) => setStudentNo(e.target.value)} />
            <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="姓名" value={studentName} onChange={(e) => setStudentName(e.target.value)} />
          </div>
          <button className="mt-3 w-full rounded-lg bg-orange-500 py-3" onClick={() => addMember.mutate({ studentNo, studentName })}>
            <span className="font-semibold text-white">新增</span>
          </button>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">全班推播</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="標題" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="內容" value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="mt-3 w-full rounded-lg bg-orange-500 py-3" onClick={() => broadcast.mutate({ title, body })}>
            <span className="font-semibold text-white">發送</span>
          </button>
        </div>
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">成員</h2>
      <div className="mt-2 overflow-hidden rounded-lg bg-white">
        {(members as any)?.members?.map((m: any) => (
          <div key={m.id} className="flex items-center justify-between border-b border-gray-100 px-4 py-2">
            <span className="text-gray-800">
              {m.student_no} {m.student_name}
            </span>
            <span className="text-xs text-gray-500">{m.role}</span>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">請假審核</h2>
      {pendingLeaves.length === 0 ? (
        <p className="mt-2 text-gray-500">無待審核請假</p>
      ) : (
        <div className="mt-2 space-y-2">
          {pendingLeaves.map((l: any) => (
            <div key={l.id} className="flex items-center justify-between rounded-lg bg-white p-3">
              <span className="text-gray-800">
                {l.leave_date} · {l.reason}
              </span>
              <div className="flex gap-2">
                <button className="rounded bg-green-100 px-4 py-1" onClick={() => reviewLeave.mutate({ id: l.id, status: 'Approved' })}>
                  <span className="text-green-700">核准</span>
                </button>
                <button className="rounded bg-red-100 px-4 py-1" onClick={() => reviewLeave.mutate({ id: l.id, status: 'Rejected' })}>
                  <span className="text-red-700">拒絕</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 flex gap-3">
        <button className="rounded-lg bg-blue-600 px-6 py-3" onClick={handleBackup}>
          <span className="font-semibold text-white">備份</span>
        </button>
        <button className="rounded-lg bg-red-600 px-6 py-3" onClick={handleReset}>
          <span className="font-semibold text-white">重置</span>
        </button>
      </div>
      {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}
    </div>
  );
}
