import { useMemo, useState } from 'react';
import {
  calculateUnitPrice,
  validateRequiredGroups,
  calculateTreatDiscount,
} from '@ordering-master/shared/domain/pricing';
import { usePlaceOrder } from '@/hooks/useOrders';
import type { MenuItem, OrderOption, Session } from '@/api/types';

interface Props {
  session: Session | null;
  item: MenuItem | null;
  onClose: () => void;
}

interface Selected {
  name: string;
  group: string;
}

export function OrderDrawer({ session, item, onClose }: Props): React.ReactElement | null {
  const [selected, setSelected] = useState<Selected[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const placeOrder = usePlaceOrder();

  const optionsSchema = useMemo(() => item?.optionsSchema ?? [], [item]);

  const resolvedOptions: OrderOption[] = useMemo(() => {
    return (selected ?? [])
      .map((sel) => {
        const opt = optionsSchema.find((o) => o.name === sel.name && o.group === sel.group);
        return opt ? { name: opt.name, priceDelta: opt.priceDelta, group: opt.group } : null;
      })
      .filter((o): o is OrderOption => o !== null);
  }, [selected, optionsSchema]);

  const validation = useMemo(
    () => validateRequiredGroups(optionsSchema, resolvedOptions),
    [optionsSchema, resolvedOptions],
  );

  const unitPrice = item ? calculateUnitPrice(item.basePrice, resolvedOptions) : 0;
  const subtotal = unitPrice * qty;

  const treatDiscount =
    session?.isTreat && session
      ? calculateTreatDiscount(subtotal, session.treatCap, session.treatUsed)
      : 0;
  const payable = Math.max(0, subtotal - treatDiscount);

  const groups = useMemo(() => {
    const map = new Map<string, typeof optionsSchema>();
    for (const opt of optionsSchema) {
      const arr = map.get(opt.group) ?? [];
      arr.push(opt);
      map.set(opt.group, arr);
    }
    return [...map.entries()];
  }, [optionsSchema]);

  const toggleOption = (name: string, group: string, required: boolean): void => {
    setSelected((prev) => {
      if (required) {
        return [...prev.filter((s) => s.group !== group), { name, group }];
      }
      const exists = prev.some((s) => s.name === name && s.group === group);
      return exists ? prev.filter((s) => !(s.name === name && s.group === group)) : [...prev, { name, group }];
    });
  };

  const handleSubmit = async (): Promise<void> => {
    if (!item || !session) return;
    await placeOrder.mutateAsync({
      sessionId: session.id,
      items: [
        {
          menuItemId: item.id,
          qty,
          selectedOptions: resolvedOptions.map((o) => ({ name: o.name, group: o.group })),
        },
      ],
      note,
      useWallet: true,
    });
    onClose();
  };

  if (!item || !session) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">{item.itemName}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>
        <p className="mt-1 text-gray-500">基礎價 ${item.basePrice}</p>

        {groups.map(([group, opts]) => {
          const isRequired = opts.some((o) => o.required);
          return (
            <div key={group} className="mt-4">
              <p className="mb-2 text-sm font-medium text-gray-700">
                {group}
                {isRequired ? '（必選）' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                {opts.map((opt) => {
                  const active = selected.some((s) => s.name === opt.name && s.group === opt.group);
                  return (
                    <button
                      key={opt.name}
                      className={`rounded-lg border px-3 py-2 ${active ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                      onClick={() => toggleOption(opt.name, opt.group, opt.required)}
                    >
                      <span className={active ? 'text-blue-700' : 'text-gray-700'}>
                        {opt.name}
                        {opt.priceDelta > 0 ? ` +$${opt.priceDelta}` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className="mt-6 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">數量</span>
          <div className="flex items-center gap-4">
            <button className="rounded-lg border border-gray-300 px-4 py-2" onClick={() => setQty((q) => Math.max(1, q - 1))}>
              −
            </button>
            <span className="text-lg font-semibold">{qty}</span>
            <button className="rounded-lg border border-gray-300 px-4 py-2" onClick={() => setQty((q) => Math.min(99, q + 1))}>
              ＋
            </button>
          </div>
        </div>

        <input
          className="mt-4 w-full rounded-lg border border-gray-300 px-4 py-3"
          placeholder="備註（選填）"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="mt-6 rounded-lg bg-gray-50 p-4">
          <p className="text-sm text-gray-600">
            單價 ${unitPrice} × {qty} = ${subtotal}
          </p>
          {treatDiscount > 0 && <p className="mt-1 text-sm text-green-600">請客折抵 -${treatDiscount}</p>}
          <p className="mt-2 text-lg font-bold text-gray-900">應付 ${payable}</p>
        </div>

        {!validation.valid && (
          <p className="mt-3 text-sm text-red-600">請完成必選群組：{validation.missingGroups.join('、')}</p>
        )}

        <button
          className={`mt-4 w-full rounded-lg py-4 ${validation.valid && !placeOrder.isPending ? 'bg-blue-600' : 'bg-gray-300'}`}
          disabled={!validation.valid || placeOrder.isPending}
          onClick={handleSubmit}
        >
          <span className="text-center font-semibold text-white">
            {placeOrder.isPending ? '送出中…' : '送出訂單'}
          </span>
        </button>
      </div>
    </div>
  );
}
