import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator } from 'react-native';
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';
import {
  calculateUnitPrice,
  validateRequiredGroups,
  calculateTreatDiscount,
} from '@ordering-master/shared/domain/pricing';
import { usePlaceOrder } from '@/api/hooks/useOrders';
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

/**
 * 原生 Reanimated 點餐客製選項抽屜：必選群組、加料、請客額度試算。
 */
export function OrderBottomSheet({ session, item, onClose }: Props): React.ReactElement {
  const [selected, setSelected] = useState<Selected[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const placeOrder = usePlaceOrder();

  const open = item !== null && session !== null;

  // 切換品項時重置狀態
  useEffect(() => {
    if (item) {
      setSelected([]);
      setQty(1);
      setNote('');
    }
  }, [item?.id]);

  const optionsSchema = useMemo(() => item?.optionsSchema ?? [], [item]);

  const resolvedOptions: OrderOption[] = useMemo(() => {
    return selected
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

  const toggleOption = useCallback((name: string, group: string, required: boolean) => {
    setSelected((prev) => {
      if (required) {
        // 必選群組：單選，取代既有同群組選項
        return [...prev.filter((s) => s.group !== group), { name, group }];
      }
      const exists = prev.some((s) => s.name === name && s.group === group);
      return exists ? prev.filter((s) => !(s.name === name && s.group === group)) : [...prev, { name, group }];
    });
  }, []);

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

  if (!open) return <View />;

  return (
    <BottomSheet index={0} snapPoints={['75%']} enablePanDownToClose onClose={onClose}>
      <BottomSheetView>
        {item && (
          <View className="px-5 pb-8">
            <Text className="text-xl font-bold text-gray-900">{item.itemName}</Text>
            <Text className="mt-1 text-gray-500">基礎價 ${item.basePrice}</Text>

            {groups.map(([group, opts]) => {
              const isRequired = opts.some((o) => o.required);
              return (
                <View key={group} className="mt-4">
                  <Text className="mb-2 text-sm font-medium text-gray-700">
                    {group}
                    {isRequired ? '（必選）' : ''}
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {opts.map((opt) => {
                      const active = selected.some((s) => s.name === opt.name && s.group === opt.group);
                      return (
                        <Pressable
                          key={opt.name}
                          className={`rounded-lg border px-3 py-2 ${active ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
                          onPress={() => toggleOption(opt.name, opt.group, opt.required)}
                        >
                          <Text className={active ? 'text-blue-700' : 'text-gray-700'}>
                            {opt.name}
                            {opt.priceDelta > 0 ? ` +$${opt.priceDelta}` : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            <View className="mt-6 flex-row items-center justify-between">
              <Text className="text-sm font-medium text-gray-700">數量</Text>
              <View className="flex-row items-center gap-4">
                <Pressable className="rounded-lg border border-gray-300 px-4 py-2" onPress={() => setQty((q) => Math.max(1, q - 1))}>
                  <Text className="text-lg">−</Text>
                </Pressable>
                <Text className="text-lg font-semibold">{qty}</Text>
                <Pressable className="rounded-lg border border-gray-300 px-4 py-2" onPress={() => setQty((q) => Math.min(99, q + 1))}>
                  <Text className="text-lg">＋</Text>
                </Pressable>
              </View>
            </View>

            <TextInput
              className="mt-4 rounded-lg border border-gray-300 px-4 py-3"
              placeholder="備註（選填）"
              value={note}
              onChangeText={setNote}
            />

            <View className="mt-6 rounded-lg bg-gray-50 p-4">
              <Text className="text-sm text-gray-600">單價 ${unitPrice} × {qty} = ${subtotal}</Text>
              {treatDiscount > 0 && (
                <Text className="mt-1 text-sm text-green-600">請客折抵 -${treatDiscount}</Text>
              )}
              <Text className="mt-2 text-lg font-bold text-gray-900">應付 ${payable}</Text>
            </View>

            {!validation.valid && (
              <Text className="mt-3 text-sm text-red-600">
                請完成必選群組：{validation.missingGroups.join('、')}
              </Text>
            )}

            <Pressable
              className={`mt-4 rounded-lg py-4 ${validation.valid && !placeOrder.isPending ? 'bg-blue-600' : 'bg-gray-300'}`}
              disabled={!validation.valid || placeOrder.isPending}
              onPress={handleSubmit}
            >
              {placeOrder.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-center font-semibold text-white">送出訂單</Text>
              )}
            </Pressable>
          </View>
        )}
      </BottomSheetView>
    </BottomSheet>
  );
}
