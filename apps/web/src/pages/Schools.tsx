import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';

export default function Schools(): React.ReactElement {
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
  const [msg, setMsg] = useState<string | null>(null);

  const handleCreateSchool = async (): Promise<void> => {
    await createSchool.mutateAsync({ schoolCode, schoolName });
    setMsg('學校已建立');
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
    setMsg('班級已建立並指派首位班代');
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">平台控制台</h1>

      <div className="mt-3 flex gap-3">
        <span className="rounded-lg bg-white px-4 py-2">學校 {String((overview as any)?.schoolCount ?? 0)}</span>
        <span className="rounded-lg bg-white px-4 py-2">班級 {String((overview as any)?.classCount ?? 0)}</span>
        <span className="rounded-lg bg-white px-4 py-2">用戶 {String((overview as any)?.activeUserCount ?? 0)}</span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">建立學校</p>
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="學校代碼（如 TNSSH）" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} />
          <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="學校名稱" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
          <button className="mt-3 w-full rounded-lg bg-purple-600 py-3" onClick={handleCreateSchool}>
            <span className="font-semibold text-white">建立學校</span>
          </button>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">建立班級（含首位班代）</p>
          <div className="mt-2 space-y-2">
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="學校 ID" value={classSchoolId} onChange={(e) => setClassSchoolId(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="班級代碼" value={classCode} onChange={(e) => setClassCode(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="班級名稱" value={className} onChange={(e) => setClassName(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="班代座號" value={adminNo} onChange={(e) => setAdminNo(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="班代姓名" value={adminName} onChange={(e) => setAdminName(e.target.value)} />
          </div>
          <button className="mt-3 w-full rounded-lg bg-purple-600 py-3" onClick={handleCreateClass}>
            <span className="font-semibold text-white">建立班級</span>
          </button>
        </div>
      </div>

      {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}

      <h2 className="mt-8 text-lg font-bold text-gray-900">學校列表</h2>
      <div className="mt-2 space-y-2">
        {((schools as any)?.schools ?? []).map((s: any) => (
          <div key={s.id} className="rounded-lg bg-white p-3">
            <p className="text-gray-900">
              {s.school_code} · {s.school_name}
            </p>
            <p className="text-xs text-gray-500">{s.classes?.length ?? 0} 個班級</p>
          </div>
        ))}
      </div>
    </div>
  );
}
