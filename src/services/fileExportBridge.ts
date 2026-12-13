import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { uint8ToBase64 } from './escpos';

export interface FileExportResult {
  method: 'native-share' | 'download';
  filename: string;
}

/**
 * Menyimpan dan membagikan file biner di Android (Capacitor Filesystem + Share)
 * atau mengunduh langsung di browser web.
 */
export async function saveAndShareFile(
  filename: string,
  data: Uint8Array,
  mimeType: string,
  shareText: string
): Promise<FileExportResult> {
  if (Capacitor.isNativePlatform()) {
    const base64Data = uint8ToBase64(data);
    await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    const { uri } = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });
    await Share.share({
      title: filename,
      text: shareText,
      url: uri,
      dialogTitle: 'Simpan atau Bagikan File',
    });
    return { method: 'native-share', filename };
  }

  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { method: 'download', filename };
}

/**
 * Menyimpan dan membagikan file Excel (.xlsx).
 */
export async function saveAndShareXlsx(
  filename: string,
  data: Uint8Array
): Promise<FileExportResult> {
  return saveAndShareFile(
    filename,
    data,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Laporan Pembukuan KasirKu (.xlsx)'
  );
}

/**
 * Menyimpan dan membagikan file backup JSON agar tetap berfungsi di WebView APK Android.
 */
export async function saveAndShareJson(
  filename: string,
  jsonText: string
): Promise<FileExportResult> {
  const bytes = new TextEncoder().encode(jsonText);
  return saveAndShareFile(
    filename,
    bytes,
    'application/json',
    'Cadangan Data KasirKu (.json)'
  );
}
