import { useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Camera, useCameraDevice, useCodeScanner, useCameraPermission } from 'react-native-vision-camera';
import { api } from '@/api/client';
import { VerifyResultCard, type ResolveResult } from '@/components/VerifyResultCard';

type Mode = 'pin' | 'seat' | 'qr';

export default function VerifyScreen(): React.ReactElement {
  const [mode, setMode] = useState<Mode>('pin');
  const [pin, setPin] = useState('');
  const [seat, setSeat] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scannedRef = useRef(false);

  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: (codes) => {
      if (scannedRef.current) return;
      const value = codes[0]?.value;
      if (value) {
        scannedRef.current = true;
        void resolveQr(value);
      }
    },
  });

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
      scannedRef.current = false;
    }
  };

  const resolveQr = (qrPayload: string): Promise<void> => resolve({ mode: 'qr', qrPayload });
  const resolvePin = (): Promise<void> => resolve({ mode: 'pin', pin });
  const resolveSeat = (): Promise<void> =>
    resolve({ mode: 'seat', studentNo: seat, date: new Date().toISOString().slice(0, 10) });

  const refresh = (): void => {
    if (mode === 'pin' && pin) void resolvePin();
    else if (mode === 'seat' && seat) void resolveSeat();
  };

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View className="mt-14 px-4">
        <Text className="text-2xl font-bold text-gray-900">現場核銷</Text>
        <View className="mt-4 flex-row gap-2">
          {(['pin', 'seat', 'qr'] as Mode[]).map((m) => (
            <Pressable
              key={m}
              className={`rounded-lg px-4 py-2 ${mode === m ? 'bg-orange-500' : 'bg-white border border-gray-300'}`}
              onPress={() => {
                setMode(m);
                setResult(null);
                setError(null);
                if (m === 'qr') void requestPermission();
              }}
            >
              <Text className={mode === m ? 'font-semibold text-white' : 'text-gray-700'}>
                {m === 'pin' ? 'PIN' : m === 'seat' ? '座號' : '掃碼'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="mx-4 mt-4">
        {mode === 'pin' && (
          <View className="flex-row items-center gap-2">
            <TextInput
              className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-3 text-center text-2xl tracking-widest"
              placeholder="6 位 PIN"
              value={pin}
              onChangeText={setPin}
              keyboardType="number-pad"
              maxLength={6}
            />
            <Pressable className="rounded-lg bg-orange-500 px-5 py-3" onPress={resolvePin} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text className="font-semibold text-white">查詢</Text>}
            </Pressable>
          </View>
        )}

        {mode === 'seat' && (
          <View className="flex-row items-center gap-2">
            <TextInput
              className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-3"
              placeholder="座號"
              value={seat}
              onChangeText={setSeat}
            />
            <Pressable className="rounded-lg bg-orange-500 px-5 py-3" onPress={resolveSeat} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text className="font-semibold text-white">查詢</Text>}
            </Pressable>
          </View>
        )}

        {mode === 'qr' && (
          <View className="overflow-hidden rounded-xl" style={{ height: 320 }}>
            {device && hasPermission ? (
              <Camera
                device={device}
                isActive
                codeScanner={codeScanner}
                style={{ flex: 1 }}
              />
            ) : (
              <View className="flex-1 items-center justify-center bg-black">
                <Text className="text-white">{hasPermission ? '無可用鏡頭' : '請授權使用相機'}</Text>
              </View>
            )}
          </View>
        )}

        {error && <Text className="mt-3 text-red-600">{error}</Text>}
      </View>

      {result && (
        <View className="mx-4 mt-6">
          <VerifyResultCard data={result} onChanged={refresh} />
        </View>
      )}
    </ScrollView>
  );
}
