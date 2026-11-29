import { useState } from 'react';
import { api } from '@/api/client';
import { VerifyResultCard, type ResolveResult } from '@/components/VerifyResultCard';

type Mode = 'pin' | 'seat';

export default function Verify(): React.ReactElement {
  const [mode, setMode] = useState<Mode>('pin');
  const [pin, setPin] = useState('');
  const [seat, setSeat] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolve = async (payload: unknown): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.post<ResolveResult>('/verify/resolve', payload);
      setResult(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const refresh = (): void => {
    if (mode === 'pin' && pin) void resolve({ mode: 'pin', pin });
    else if (mode === 'seat' && seat) void resolve({ mode: 'seat', studentNo: seat, date: new Date().toISOString().slice(0, 10) });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">現場核銷</h1>

      <div className="mt-4 flex gap-2">
        {(['pin', 'seat'] as Mode[]).map((m) => (
          <button
            key={m}
            className={`rounded-lg px-4 py-2 ${mode === m ? 'bg-orange-500 text-white' : 'border border-gray-300 bg-white text-gray-700'}`}
            onClick={() => {
              setMode(m);
              setResult(null);
              setError(null);
            }}
          >
            {m === 'pin' ? 'PIN' : '座號'}
          </button>
        ))}
      </div>

      <div className="mt-4 flex max-w-lg gap-2">
        {mode === 'pin' ? (
          <input
            className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-3 text-center text-2xl tracking-widest"
            placeholder="6 位 PIN"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
        ) : (
          <input
            className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-3"
            placeholder="座號"
            value={seat}
            onChange={(e) => setSeat(e.target.value)}
          />
        )}
        <button
          className="rounded-lg bg-orange-500 px-5 py-3"
          disabled={loading}
          onClick={() => (mode === 'pin' ? resolve({ mode: 'pin', pin }) : resolve({ mode: 'seat', studentNo: seat, date: new Date().toISOString().slice(0, 10) }))}
        >
          <span className="font-semibold text-white">{loading ? '…' : '查詢'}</span>
        </button>
      </div>

      {error && <p className="mt-3 text-red-600">{error}</p>}

      {result && (
        <div className="mt-6 max-w-lg">
          <VerifyResultCard data={result} onChanged={refresh} />
        </div>
      )}
    </div>
  );
}
