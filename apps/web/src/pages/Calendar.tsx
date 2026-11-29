import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

interface CalendarEvent {
  id: string;
  eventDate: string;
  category: string;
  title: string;
  description: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  考試: 'bg-red-100 text-red-700',
  作業: 'bg-blue-100 text-blue-700',
  活動: 'bg-green-100 text-green-700',
  其他: 'bg-gray-100 text-gray-700',
};

export default function Calendar(): React.ReactElement {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const { data, isLoading } = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => api.get<{ events: CalendarEvent[] }>(`/social/calendar?month=${month}`),
  });

  const events = useMemo(() => data?.events ?? [], [data]);

  const shiftMonth = (delta: number): void => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y as number, (m as number) - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">行事曆</h1>
        <div className="flex items-center gap-3">
          <button className="rounded-lg border border-gray-300 px-4 py-2" onClick={() => shiftMonth(-1)}>
            ‹
          </button>
          <span className="text-lg font-semibold">{month}</span>
          <button className="rounded-lg border border-gray-300 px-4 py-2" onClick={() => shiftMonth(1)}>
            ›
          </button>
        </div>
      </div>

      {isLoading ? (
        <p className="py-10 text-center text-gray-500">載入中…</p>
      ) : events.length === 0 ? (
        <p className="py-16 text-center text-gray-500">本月尚無事件</p>
      ) : (
        <div className="mt-4 space-y-3">
          {events.map((event) => (
            <div key={event.id} className="rounded-xl bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">{event.eventDate}</span>
                <span className={`rounded-full px-2 py-1 text-xs font-medium ${CATEGORY_COLORS[event.category] ?? CATEGORY_COLORS['其他']}`}>
                  {event.category}
                </span>
              </div>
              <p className="mt-1 text-lg font-semibold text-gray-900">{event.title}</p>
              {event.description && <p className="mt-1 text-sm text-gray-500">{event.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
