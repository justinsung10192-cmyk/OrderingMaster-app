import { useState } from 'react';
import {
  useSchedule,
  useCreateSession,
  useDeleteSession,
  usePublishWeek,
  useAddHoliday,
  useDeleteHoliday,
  useAddRecurring,
  useDeleteRecurring,
  useSetDuty,
} from '@/hooks/useSchedule';
import { useCatalog } from '@/hooks/useMenu';

export default function Schedule(): React.ReactElement {
  const { data, isLoading } = useSchedule();
  const { data: catalog } = useCatalog();
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();
  const publishWeek = usePublishWeek();
  const addHoliday = useAddHoliday();
  const deleteHoliday = useDeleteHoliday();
  const addRecurring = useAddRecurring();
  const deleteRecurring = useDeleteRecurring();
  const setDuty = useSetDuty();

  const [weekLabel, setWeekLabel] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [storeId, setStoreId] = useState('');
  const [cutoffTime, setCutoffTime] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [dutyDate, setDutyDate] = useState('');
  const [dutyNos, setDutyNos] = useState('');

  if (isLoading) return <p className="py-10 text-center text-gray-500">載入中…</p>;

  const stores = catalog?.stores ?? [];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">週排程管理</h1>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">一鍵公布整週</p>
          <div className="mt-2 flex gap-2">
            <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="週別 2026-W49" value={weekLabel} onChange={(e) => setWeekLabel(e.target.value)} />
            <button className="rounded-lg bg-orange-500 px-4 py-2" onClick={() => publishWeek.mutate(weekLabel)}>
              <span className="font-semibold text-white">公布</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">新增場次</p>
          <div className="mt-2 space-y-2">
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="日期 YYYY-MM-DD" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="店家 ID" value={storeId} onChange={(e) => setStoreId(e.target.value)} />
            <input className="w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="截止時間 ISO" value={cutoffTime} onChange={(e) => setCutoffTime(e.target.value)} />
          </div>
          <button className="mt-3 w-full rounded-lg bg-orange-500 py-3" onClick={() => createSession.mutate({ orderDate, storeId, cutoffTime, isTreat: false, treatCap: 0, isOpen: false })}>
            <span className="font-semibold text-white">建立場次</span>
          </button>
        </div>
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">場次列表</h2>
      <div className="mt-2 space-y-2">
        {(data?.sessions ?? []).map((s: any) => (
          <div key={s.id} className="flex items-center justify-between rounded-lg bg-white p-3">
            <div>
              <p className="text-gray-900">
                {s.order_date} · {s.store?.store_name}
              </p>
              <p className="text-xs text-gray-500">{s.is_open ? '已公布' : '草稿'}</p>
            </div>
            <button className="rounded bg-red-100 px-3 py-1" onClick={() => deleteSession.mutate(s.id)}>
              <span className="text-red-600">刪除</span>
            </button>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">放假日</h2>
      <div className="mt-2 flex gap-2">
        <input className="w-48 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} />
        <button className="rounded-lg bg-orange-500 px-4 py-2" onClick={() => addHoliday.mutate({ date: holidayDate })}>
          <span className="font-semibold text-white">新增</span>
        </button>
      </div>
      <div className="mt-2">
        {(data?.holidays ?? []).map((h: any) => (
          <div key={h.id} className="flex items-center justify-between rounded-lg bg-white p-2">
            <span className="text-gray-700">{h.holiday_date}</span>
            <button onClick={() => deleteHoliday.mutate(h.holiday_date)}>
              <span className="text-red-600">移除</span>
            </button>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">固定店家</h2>
      <div className="mt-2 space-y-2">
        {stores.map((s: any) => (
          <div key={s.id} className="flex items-center justify-between rounded-lg bg-white p-2">
            <span className="text-gray-700">{s.storeName}</span>
            <button className="rounded bg-orange-100 px-3 py-1" onClick={() => addRecurring.mutate({ storeId: s.id, cutoffHhmm: '10:00' })}>
              <span className="text-orange-700">設為固定</span>
            </button>
          </div>
        ))}
        {(data?.recurring ?? []).map((r: any) => (
          <div key={r.id} className="flex items-center justify-between rounded-lg bg-white p-2">
            <span className="text-gray-700">
              {r.store?.store_name} · {r.cutoff_hhmm}
            </span>
            <button onClick={() => deleteRecurring.mutate(r.id)}>
              <span className="text-red-600">清除</span>
            </button>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold text-gray-900">手動值日生</h2>
      <div className="mt-2 flex gap-2">
        <input className="w-40 rounded-lg border border-gray-300 px-3 py-2" placeholder="日期" value={dutyDate} onChange={(e) => setDutyDate(e.target.value)} />
        <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="座號（逗號分隔）" value={dutyNos} onChange={(e) => setDutyNos(e.target.value)} />
        <button className="rounded-lg bg-orange-500 px-4 py-2" onClick={() => setDuty.mutate({ date: dutyDate, studentNos: dutyNos.split(',').map((s) => s.trim()).filter(Boolean) })}>
          <span className="font-semibold text-white">設定</span>
        </button>
      </div>
    </div>
  );
}
