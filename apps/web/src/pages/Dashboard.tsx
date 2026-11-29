import { buildCsv } from '@ordering-master/shared/domain/csv';
import { useDashboard } from '@/hooks/useSchedule';

function downloadCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Dashboard(): React.ReactElement {
  const { data, isLoading } = useDashboard();

  const exportCsv = (): void => {
    if (!data) return;
    const rows = (data.notPickedUp ?? []).map((o: any) => [
      o.student_no?.student_no ?? '',
      o.student_no?.student_name ?? '',
      o.total_amount,
      o.payment_status,
      o.is_picked_up ? '已取餐' : '未取餐',
    ]);
    downloadCsv(buildCsv(['座號', '姓名', '金額', '付款狀態', '取餐狀態'], rows), 'dashboard.csv');
  };

  if (isLoading) return <p className="py-10 text-center text-gray-500">載入中…</p>;

  const stats = [
    { label: '訂單數', value: String(data?.orderCount ?? 0) },
    { label: '總金額', value: `$${data?.totalAmount ?? 0}` },
    { label: '未繳', value: `$${data?.unpaidTotal ?? 0}` },
    { label: '已取餐', value: String(data?.pickedUpCount ?? 0) },
  ];

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">班級總覽</h1>
          <p className="text-sm text-gray-500">{data?.date}</p>
        </div>
        <button className="rounded-lg bg-orange-500 px-4 py-2" onClick={exportCsv}>
          <span className="font-semibold text-white">匯出 CSV</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-white p-4">
            <p className="text-sm text-gray-500">{s.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{s.value}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">今日值日生</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        {(data?.dutyStudents ?? []).map((no: string) => (
          <span key={no} className="rounded-lg bg-orange-100 px-4 py-2 font-semibold text-orange-700">
            {no}
          </span>
        ))}
        {(data?.dutyStudents ?? []).length === 0 && <span className="text-gray-500">尚未排定</span>}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">未取餐名單</h2>
      {(data?.notPickedUp ?? []).length === 0 ? (
        <p className="mt-2 text-gray-500">全部已取餐</p>
      ) : (
        <div className="mt-2 space-y-2">
          {(data?.notPickedUp ?? []).map((o: any) => (
            <div key={o.id} className="flex items-center justify-between rounded-lg bg-white p-3">
              <span className="text-gray-800">
                {o.student_no?.student_no} {o.student_no?.student_name}
              </span>
              <span className="text-gray-500">${o.total_amount}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
