import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  useWalletLedger,
  useDebts,
  useCreateDebt,
  useSettleDebt,
  useVerifyToken,
} from '@/hooks/useWallet';
import type { VerifyTokenResult } from '@/api/types';

export default function Wallet(): React.ReactElement {
  const { data, isLoading } = useWalletLedger();
  const { data: debts } = useDebts();
  const verifyToken = useVerifyToken();
  const createDebt = useCreateDebt();
  const settleDebt = useSettleDebt();

  const [token, setToken] = useState<VerifyTokenResult | null>(null);
  const [debtorNo, setDebtorNo] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtReason, setDebtReason] = useState('');

  const showToken = async (): Promise<void> => {
    const result = await verifyToken.mutateAsync({ purpose: 'pickup' });
    setToken(result);
  };

  const handleCreateDebt = async (): Promise<void> => {
    await createDebt.mutateAsync({
      debtorStudentNo: debtorNo,
      amount: Number(debtAmount),
      reason: debtReason,
    });
    setDebtorNo('');
    setDebtAmount('');
    setDebtReason('');
  };

  if (isLoading) {
    return <p className="py-10 text-center text-gray-500">載入中…</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">錢包</h1>

      <div className="mt-4 rounded-xl bg-blue-600 p-5">
        <p className="text-sm text-blue-100">餘額</p>
        <p className="mt-1 text-4xl font-bold text-white">${data?.walletBalance ?? 0}</p>
        {data && data.totalDebt > 0 && <p className="mt-2 text-sm text-blue-100">待繳 ${data.totalDebt}</p>}
      </div>

      {token ? (
        <div className="mt-4 rounded-xl bg-white p-5 text-center">
          <p className="text-lg font-bold text-gray-900">取餐憑證</p>
          <div className="my-4 flex justify-center">
            <QRCodeSVG value={token.qrPayload} size={200} />
          </div>
          <p className="text-3xl font-bold tracking-widest text-gray-900">{token.pin}</p>
          <p className="mt-2 text-sm text-gray-500">5 分鐘內有效</p>
          <button className="mt-4 rounded-lg bg-gray-200 px-4 py-2" onClick={() => setToken(null)}>
            關閉
          </button>
        </div>
      ) : (
        <button className="mt-4 w-full rounded-lg bg-orange-500 py-4" onClick={showToken}>
          <span className="font-semibold text-white">出示取餐碼（QR / PIN）</span>
        </button>
      )}

      <h2 className="mt-8 text-lg font-bold text-gray-900">交易明細</h2>
      {(data?.transactions ?? []).length === 0 ? (
        <p className="mt-2 text-gray-500">尚無交易紀錄</p>
      ) : (
        (data?.transactions ?? []).map((tx) => (
          <div key={tx.id} className="mt-2 flex items-center justify-between rounded-lg bg-white p-3">
            <div>
              <p className="text-gray-800">{tx.memo || tx.txType}</p>
              <p className="text-xs text-gray-400">{new Date(tx.createdAt).toLocaleString()}</p>
            </div>
            <span className={tx.amountDelta >= 0 ? 'font-semibold text-green-600' : 'font-semibold text-red-600'}>
              {tx.amountDelta >= 0 ? '+' : ''}
              {tx.amountDelta}
            </span>
          </div>
        ))
      )}

      <h2 className="mt-8 text-lg font-bold text-gray-900">同儕欠費</h2>
      <p className="mt-2 text-sm font-medium text-gray-600">別人欠我（receivables）</p>
      {(debts?.receivables ?? []).map((d: any) => (
        <div key={d.id} className="mt-2 flex items-center justify-between rounded-lg bg-white p-3">
          <div>
            <p className="text-gray-800">{d.reason}</p>
            <p className="text-sm text-gray-500">${d.amount}</p>
          </div>
          {!d.is_settled && (
            <button className="rounded bg-green-100 px-3 py-1" onClick={() => settleDebt.mutate(d.id)}>
              <span className="text-green-700">已還款</span>
            </button>
          )}
        </div>
      ))}

      <div className="mt-4 rounded-lg bg-white p-4">
        <p className="font-medium text-gray-800">新增欠費（代墊）</p>
        <div className="mt-2 flex gap-2">
          <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="對方座號" value={debtorNo} onChange={(e) => setDebtorNo(e.target.value)} />
          <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="金額" value={debtAmount} onChange={(e) => setDebtAmount(e.target.value)} />
        </div>
        <input className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="事由" value={debtReason} onChange={(e) => setDebtReason(e.target.value)} />
        <button className="mt-3 w-full rounded-lg bg-blue-600 py-3" onClick={handleCreateDebt}>
          <span className="font-semibold text-white">記帳</span>
        </button>
      </div>
    </div>
  );
}
