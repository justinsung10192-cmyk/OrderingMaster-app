import { useEffect, useState } from 'react';

function format(diffMs: number): string {
  if (diffMs <= 0) return '已截止';
  const totalSec = Math.floor(diffMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}時${m}分${s}秒`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

export function CutoffCountdown({ cutoffTime }: { cutoffTime: string }): React.ReactElement {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = new Date(cutoffTime).getTime() - now;
  const urgent = diff > 0 && diff < 60 * 60 * 1000;

  return (
    <span className={urgent ? 'font-semibold text-red-600' : 'text-gray-600'}>{format(diff)}</span>
  );
}
