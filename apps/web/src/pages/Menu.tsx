import { useState } from 'react';
import {
  useCatalog,
  useCreateStore,
  useDeleteStore,
  useBatchImportItems,
  useDeleteMenuItem,
  useDailyMenus,
} from '@/hooks/useMenu';
import { api } from '@/api/client';

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Menu(): React.ReactElement {
  const { data, isLoading } = useCatalog();
  const createStore = useCreateStore();
  const deleteStore = useDeleteStore();
  const batchImport = useBatchImportItems();
  const deleteItem = useDeleteMenuItem();
  const dailyMenus = useDailyMenus(new Date().toISOString().slice(0, 7));

  const [storeName, setStoreName] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [previewItems, setPreviewItems] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRecognizing(true);
    setError(null);
    try {
      const base64 = await readAsBase64(file);
      const res = await api.post<{ items: any[] }>('/ai/recognize-menu', {
        imageBase64: base64,
        mimeType: file.type,
        mode: 'single_store',
      });
      setPreviewItems(res.items ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRecognizing(false);
    }
  };

  const stores = data?.stores ?? [];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">菜單管理</h1>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">新增店家</p>
          <div className="mt-2 flex gap-2">
            <input className="flex-1 rounded-lg border border-gray-300 px-3 py-2" placeholder="店名" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
            <button className="rounded-lg bg-orange-500 px-4 py-2" onClick={() => createStore.mutate({ storeName })}>
              <span className="font-semibold text-white">新增</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-white p-4">
          <p className="font-semibold text-gray-900">AI 拍照辨識菜單</p>
          <label className="mt-3 block cursor-pointer rounded-lg bg-purple-600 py-3 text-center">
            <span className="font-semibold text-white">{recognizing ? '辨識中…' : '上傳圖片辨識'}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </label>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          {previewItems && (
            <div className="mt-3">
              <p className="font-medium text-gray-700">辨識結果（{previewItems.length} 項）</p>
              <div className="mt-1 max-h-40 overflow-y-auto">
                {previewItems.map((item, i) => (
                  <p key={i} className="text-gray-600">
                    {item.itemName} · ${item.basePrice}
                  </p>
                ))}
              </div>
              {stores[0] && (
                <button className="mt-3 w-full rounded-lg bg-green-600 py-2" onClick={() => batchImport.mutate({ storeId: stores[0].id, items: previewItems })}>
                  <span className="font-semibold text-white">匯入至 {stores[0].storeName}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <p className="py-10 text-center text-gray-500">載入中…</p>
      ) : (
        <div className="mt-8">
          <h2 className="text-lg font-bold text-gray-900">店家與品項</h2>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {stores.map((store: any) => (
              <div key={store.id} className="rounded-xl bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-lg font-semibold text-gray-900">{store.storeName}</p>
                  <button onClick={() => deleteStore.mutate(store.id)}>
                    <span className="text-red-600">刪除</span>
                  </button>
                </div>
                {(store.menuItems ?? []).map((item: any) => (
                  <div key={item.id} className="mt-2 flex items-center justify-between">
                    <span className="text-gray-700">
                      {item.itemName} · ${item.basePrice}
                    </span>
                    <button onClick={() => deleteItem.mutate(item.id)}>
                      <span className="text-xs text-red-500">刪除</span>
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <h2 className="mt-8 text-lg font-bold text-gray-900">本月每日內訂菜單</h2>
      {(dailyMenus.data?.items ?? []).length ? (
        <div className="mt-2">
          {(dailyMenus.data.items as any[]).map((m: any) => (
            <p key={m.id} className="text-gray-600">
              {m.menu_date} · {m.vendor_name} · {m.item_name}
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-gray-500">尚無資料</p>
      )}
    </div>
  );
}
