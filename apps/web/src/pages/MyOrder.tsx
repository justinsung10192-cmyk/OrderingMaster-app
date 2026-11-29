import { useState } from 'react';
import { useBootstrap } from '@/hooks/useOrders';
import { CutoffCountdown } from '@/components/CutoffCountdown';
import { OrderDrawer } from '@/components/OrderDrawer';
import type { MenuItem, Session } from '@/api/types';

export default function MyOrder(): React.ReactElement {
  const { data, isLoading } = useBootstrap();
  const [selected, setSelected] = useState<{ session: Session; item: MenuItem } | null>(null);

  if (isLoading) return <p className="py-10 text-center text-gray-500">載入中…</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">我的訂餐</h1>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(data?.sessions ?? []).map((session) => (
          <div key={session.id} className="rounded-xl bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">{session.store.storeName}</h2>
              <CutoffCountdown cutoffTime={session.cutoffTime} />
            </div>
            {session.myOrder && <p className="mt-2 text-sm text-green-700">已訂：${session.myOrder.totalAmount}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {session.menuItems.map((menu) => (
                <button key={menu.id} className="rounded-lg border border-gray-200 px-3 py-2" onClick={() => setSelected({ session, item: menu })}>
                  <span className="text-gray-800">{menu.itemName}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <OrderDrawer session={selected?.session ?? null} item={selected?.item ?? null} onClose={() => setSelected(null)} />
    </div>
  );
}
