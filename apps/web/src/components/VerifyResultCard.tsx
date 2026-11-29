import { useState } from 'react';
import { api } from '@/api/client';

export interface ResolveResult {
  student: { id: string; student_no: string; student_name: string; wallet_balance: number };
  totalUnpaid: number;
  todayOrders: { id: string; total_amount: number; payment_status: string; is_picked_up: boolean }[];
  unpaidOrders: { id: string; total_amount: number; payment_status: string }[];
}

interface Props {
  data: ResolveResult;
  onChanged: () => void;
}

export function VerifyResultCard({ data, onChanged }: Props): React.ReactElement {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const handleTopup = async (): Promise<void> => {
    const value = Number(amount);
    if (!value || value <= 0) return;
    setBusy(true);
    try {
      await api.post('/wallet/topup', { userId: data.student.id, amount: value, memo: '現場儲值' });
      setAmount('');
      onChanged();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSettle = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post('/wallet/settle-cash', {
        userId: data.student.id,
        orderIds: data.unpaidOrders.map((o) => o.id),
      });
      onChanged();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePickup = async (orderId: string): Promise<void> => {
    await api.post(`/orders/${orderId}/pickup`, { pickedUp: true });
    onChanged();
  };

  return (
    <div className="rounded-xl bg-white p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-lg font-bold text-gray-900">{data.student.student_name}</p>
          <p className="text-sm text-gray-500">座號 {data.student.student_no}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500">餘額</p>
          <p className="text-2xl font-bold text-blue-600">${data.student.wallet_balance}</p>
        </div>
      </div>

      {data.totalUnpaid > 0 && (
        <div className="mt-3 rounded-lg bg-red-50 px-3 py-2">
          <p className="font-medium text-red-600">待繳 ${data.totalUnpaid}</p>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <input
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2"
          placeholder="儲值金額"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button className="rounded-lg bg-green-600 px-4 py-2" onClick={handleTopup} disabled={busy}>
          <span className="font-semibold text-white">{busy ? '…' : '儲值'}</span>
        </button>
      </div>

      {data.unpaidOrders.length > 0 && (
        <button className="mt-3 w-full rounded-lg bg-blue-600 py-2" onClick={handleSettle} disabled={busy}>
          <span className="font-semibold text-white">現金結清全部欠費</span>
        </button>
      )}

      <p className="mt-4 font-semibold text-gray-900">今日訂單</p>
      {(data.todayOrders ?? []).map((order) => (
        <div key={order.id} className="mt-2 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
          <span className="text-gray-800">
            ${order.total_amount} · {order.payment_status}
          </span>
          {!order.is_picked_up ? (
            <button className="rounded bg-orange-100 px-3 py-1" onClick={() => handlePickup(order.id)}>
              <span className="text-orange-700">取餐</span>
            </button>
          ) : (
            <span className="text-green-600">已取餐</span>
          )}
        </div>
      ))}
    </div>
  );
}
