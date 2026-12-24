import { File as ExpoFile } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';

export function getExtensionFromAsset(asset: ImagePickerAsset) {
  const fromName = asset.fileName?.split('.').pop()?.toLowerCase();

  if (fromName) {
    return fromName;
  }

  if (asset.mimeType === 'image/png') {
    return 'png';
  }

  if (asset.mimeType === 'image/webp') {
    return 'webp';
  }

  return 'jpg';
}

export async function readAssetArrayBuffer(asset: ImagePickerAsset) {
  if (asset.file) {
    return asset.file.arrayBuffer();
  }

  try {
    const file = new ExpoFile(asset.uri);
    return await file.arrayBuffer();
  } catch (error) {
    console.warn('Failed to read asset from device storage', error);
    throw new Error('Unable to read the selected image from your device.');
  }
}
