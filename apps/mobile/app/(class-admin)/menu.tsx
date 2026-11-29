import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, Alert } from 'react-native';
import {
  useCatalog,
  useCreateStore,
  useDeleteStore,
  useBatchImportItems,
  useDeleteMenuItem,
  useDailyMenus,
} from '@/api/hooks/useMenu';
import { api } from '@/api/client';
import { takeAndCompressPhoto, pickAndCompressImage } from '@/utils/media';

export default function MenuScreen(): React.ReactElement {
  const { data, isLoading } = useCatalog();
  const createStore = useCreateStore();
  const deleteStore = useDeleteStore();
  const batchImport = useBatchImportItems();
  const deleteItem = useDeleteMenuItem();
  const dailyMenus = useDailyMenus(new Date().toISOString().slice(0, 7));

  const [storeName, setStoreName] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [previewItems, setPreviewItems] = useState<any[] | null>(null);

  const handleRecognize = async (): Promise<void> => {
    setRecognizing(true);
    try {
      const img = await pickAndCompressImage();
      if (!img) return;
      const res = await api.post<{ items: any[] }>('/ai/recognize-menu', {
        imageBase64: img.base64,
        mimeType: img.mimeType,
        mode: 'single_store',
      });
      setPreviewItems(res.items ?? []);
    } catch (e) {
      Alert.alert('辨識失敗', (e as Error).message);
    } finally {
      setRecognizing(false);
    }
  };

  const stores = (data as any)?.stores ?? [];

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">菜單管理</Text>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">新增店家</Text>
        <View className="mt-2 flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="店名" value={storeName} onChangeText={setStoreName} />
          <Pressable className="rounded-lg bg-orange-500 px-4 py-2" onPress={() => createStore.mutate({ storeName })}>
            <Text className="font-semibold text-white">新增</Text>
          </Pressable>
        </View>
      </View>

      <View className="mx-4 mt-4 rounded-xl bg-white p-4">
        <Text className="font-semibold text-gray-900">AI 拍照辨識菜單</Text>
        <Pressable className="mt-3 rounded-lg bg-purple-600 py-3" onPress={handleRecognize} disabled={recognizing}>
          {recognizing ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">拍照 / 選圖辨識</Text>}
        </Pressable>
        {previewItems && (
          <View className="mt-3">
            <Text className="font-medium text-gray-700">辨識結果（{previewItems.length} 項）</Text>
            {previewItems.map((item, i) => (
              <Text key={i} className="mt-1 text-gray-600">{item.itemName} · ${item.basePrice}</Text>
            ))}
            {stores[0] && (
              <Pressable
                className="mt-3 rounded-lg bg-green-600 py-2"
                onPress={() => batchImport.mutate({ storeId: stores[0].id, items: previewItems })}
              >
                <Text className="text-center font-semibold text-white">匯入至 {stores[0].storeName}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {isLoading ? (
        <ActivityIndicator className="mt-6" />
      ) : (
        <View className="mx-4 mt-4">
          <Text className="text-lg font-bold text-gray-900">店家與品項</Text>
          {stores.map((store: any) => (
            <View key={store.id} className="mt-3 rounded-xl bg-white p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-lg font-semibold text-gray-900">{store.storeName}</Text>
                <Pressable onPress={() => deleteStore.mutate(store.id)}>
                  <Text className="text-red-600">刪除</Text>
                </Pressable>
              </View>
              {(store.menuItems ?? []).map((item: any) => (
                <View key={item.id} className="mt-2 flex-row items-center justify-between">
                  <Text className="text-gray-700">{item.itemName} · ${item.basePrice}</Text>
                  <Pressable onPress={() => deleteItem.mutate(item.id)}>
                    <Text className="text-xs text-red-500">刪除</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}

      <View className="mx-4 mt-6">
        <Text className="text-lg font-bold text-gray-900">本月每日內訂菜單</Text>
        {(dailyMenus.data as any)?.items?.length ? (
          ((dailyMenus.data as any).items as any[]).map((m: any) => (
            <Text key={m.id} className="mt-1 text-gray-600">{m.menu_date} · {m.vendor_name} · {m.item_name}</Text>
          ))
        ) : (
          <Text className="mt-2 text-gray-500">尚無資料</Text>
        )}
      </View>
    </ScrollView>
  );
}
