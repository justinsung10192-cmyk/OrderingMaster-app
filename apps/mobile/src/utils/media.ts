/**
 * 多媒體工具：拍照 / 選圖 → 壓縮至長邊 1600px、JPEG 0.78 → Base64。
 * 對應 ARCHITECTURE.md：ImagePicker + ImageManipulator（杜絕 OOM）。
 */
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export interface PickedImage {
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

export async function pickAndCompressImage(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  return compressToBase64(asset.uri, asset.width, asset.height);
}

export async function takeAndCompressPhoto(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchCameraAsync({ quality: 1 });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  return compressToBase64(asset.uri, asset.width, asset.height);
}

async function compressToBase64(uri: string, width: number, height: number): Promise<PickedImage> {
  const scale = 1600 / Math.max(width, height, 1);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: targetWidth, height: targetHeight } }],
    { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );

  return {
    base64: manipulated.base64 ?? '',
    mimeType: 'image/jpeg',
    width: manipulated.width,
    height: manipulated.height,
  };
}
