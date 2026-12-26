import { registerPlugin } from '@capacitor/core';
import { isNativeIos } from './iap.ts';

interface BillFileNativePlugin {
  shareFile(options: { fileBase64: string; fileName: string }): Promise<{
    shared: boolean;
    error?: string;
  }>;
  saveImageToPhotos(options: { imageBase64: string }): Promise<{
    saved: boolean;
    error?: string;
  }>;
}

const BillFile = registerPlugin<BillFileNativePlugin>('BillFile');

export async function exportDataUrlFile(dataUrl: string, fileName: string): Promise<void> {
  if (isNativeIos()) {
    try {
      const res = await BillFile.shareFile({ fileBase64: dataUrl, fileName });
      if (res.shared) return;
    } catch {
      // Fallback to browser download below
    }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function exportImageOrSavePhotos(jpegDataUrl: string, fileName: string): Promise<boolean> {
  if (isNativeIos()) {
    try {
      const savedRes = await BillFile.saveImageToPhotos({ imageBase64: jpegDataUrl });
      if (savedRes.saved) return true;
    } catch {
      // Fall through to Share Sheet
    }
  }
  await exportDataUrlFile(jpegDataUrl, fileName);
  return false;
}
