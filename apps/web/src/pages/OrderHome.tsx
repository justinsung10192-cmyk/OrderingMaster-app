import { useState } from 'react';
import { useBootstrap } from '@/hooks/useOrders';
import { CutoffCountdown } from '@/components/CutoffCountdown';
import { OrderDrawer } from '@/components/OrderDrawer';
import type { MenuItem, Session } from '@/api/types';

export default function OrderHome(): React.ReactElement {
  const { data, isLoading } = useBootstrap();
  const [selected, setSelected] = useState<{ session: Session; item: MenuItem } | null>(null);

  if (isLoading) {
    return <p className="py-10 text-center text-gray-500">載入中…</p>;
  }

  const sessions = data?.sessions ?? [];

  return (
    <div>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">訂餐{data?.classConfig.className ? ` · ${data.classConfig.className}` : ''}</h1>
          <p className="text-sm text-gray-500">錢包餘額 ${data?.user.walletBalance ?? 0}</p>
        </div>
      </div>

      {sessions.length === 0 ? (
        <p className="py-16 text-center text-gray-500">目前沒有開放訂餐的場次</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sessions.map((session) => (
            <div key={session.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">{session.store.storeName}</h2>
                {session.isTreat && (
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-600">
                    請客 剩 ${session.treatRemaining}
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-gray-500">{session.orderDate}</span>
                <CutoffCountdown cutoffTime={session.cutoffTime} />
              </div>

              {session.myOrder && (
                <div className="mt-3 rounded-lg bg-green-50 px-3 py-2">
                  <p className="text-sm font-medium text-green-700">
                    已訂購：${session.myOrder.totalAmount}（{session.myOrder.paymentStatus}）
                  </p>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {session.menuItems.map((menu) => (
                  <button
                    key={menu.id}
                    className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
                    onClick={() => setSelected({ session, item: menu })}
                  >
                    <span className="text-gray-800">{menu.itemName}</span>
                    <span className="ml-1 text-xs text-gray-500">${menu.basePrice}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <OrderDrawer
        session={selected?.session ?? null}
        item={selected?.item ?? null}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
