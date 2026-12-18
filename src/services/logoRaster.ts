import type { PaperWidth } from '../domain/types';

/**
 * Mengonversi piksel RGBA menjadi byte bitmap monokrom ESC/POS (`GS v 0`).
 * Piksel transparan di-composite di atas putih agar latar belakang tidak tercetak blok hitam.
 */
export function pixelsToEscPosRaster(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 160
): Uint8Array {
  const bytesPerRow = Math.ceil(width / 8);
  const header = [
    0x1d,
    0x76,
    0x30,
    0x00,
    bytesPerRow & 0xff,
    (bytesPerRow >> 8) & 0xff,
    height & 0xff,
    (height >> 8) & 0xff,
  ];
  const output = new Uint8Array(header.length + bytesPerRow * height);
  output.set(header, 0);

  let offset = header.length;
  for (let y = 0; y < height; y++) {
    for (let byteX = 0; byteX < bytesPerRow; byteX++) {
      let slice = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = byteX * 8 + bit;
        if (x >= width) continue;
        const idx = (y * width + x) * 4;
        const a = rgba[idx + 3] / 255;
        const r = rgba[idx] * a + 255 * (1 - a);
        const g = rgba[idx + 1] * a + 255 * (1 - a);
        const b = rgba[idx + 2] * a + 255 * (1 - a);
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luminance < threshold) {
          slice |= 1 << (7 - bit);
        }
      }
      output[offset++] = slice;
    }
  }

  return output;
}

/**
 * Mengonversi string Base64 menjadi Uint8Array di browser maupun runtime tes.
 */
export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ToBase64Local(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca isi gambar logo.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export interface ProcessedStoreLogo {
  storeLogoSourceDataUrl: string;
  storeLogoDataUrl: string;
  storeLogoRasterBase64: string;
  width: number;
  height: number;
}

/**
 * Mengubah file gambar atau data URL menjadi logo monokrom siap cetak ESC/POS
 * sekaligus menghasilkan preview hitam-putih yang akurat.
 */
export async function processStoreLogo(
  input: File | string,
  paperWidth: PaperWidth,
  threshold = 160
): Promise<ProcessedStoreLogo> {
  const rawUrl = typeof input === 'string' ? input : await fileToDataUrl(input);
  const img = await loadImageElement(rawUrl);

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Dimensi gambar logo tidak valid.');
  }

  // Normalisasi sumber agar ukuran data JSON di IndexedDB tetap ringkas
  const sourceMaxW = 384;
  const sourceScale = Math.min(1, sourceMaxW / srcW);
  const normW = Math.max(1, Math.round(srcW * sourceScale));
  const normH = Math.max(1, Math.round(srcH * sourceScale));
  const normCanvas = document.createElement('canvas');
  normCanvas.width = normW;
  normCanvas.height = normH;
  const normCtx = normCanvas.getContext('2d');
  if (!normCtx) throw new Error('Canvas tidak tersedia.');
  normCtx.fillStyle = '#ffffff';
  normCtx.fillRect(0, 0, normW, normH);
  normCtx.drawImage(img, 0, 0, normW, normH);
  const normalizedSourceUrl =
    typeof input === 'string' ? rawUrl : normCanvas.toDataURL('image/png');

  // Skala khusus printer termal: 58mm max 256px (32 byte), 80mm max 360px (45 byte)
  const maxWidth = paperWidth === 80 ? 360 : 256;
  const maxHeight = 140;
  const scale = Math.min(maxWidth / srcW, maxHeight / srcH, 1);
  const rawTargetW = Math.max(8, Math.round(srcW * scale));
  const targetW = Math.min(maxWidth, Math.ceil(rawTargetW / 8) * 8);
  const targetH = Math.max(8, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  const drawW = Math.min(targetW, rawTargetW);
  const offsetX = Math.floor((targetW - drawW) / 2);
  ctx.drawImage(img, offsetX, 0, drawW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const rgba = imageData.data;
  const rasterBytes = pixelsToEscPosRaster(rgba, targetW, targetH, threshold);

  // Render preview hitam-putih murni agar sesuai dengan hasil cetak termal
  for (let i = 0; i < rgba.length; i += 4) {
    const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    const v = lum < threshold ? 0 : 255;
    rgba[i] = v;
    rgba[i + 1] = v;
    rgba[i + 2] = v;
    rgba[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);

  return {
    storeLogoSourceDataUrl: normalizedSourceUrl,
    storeLogoDataUrl: canvas.toDataURL('image/png'),
    storeLogoRasterBase64: uint8ToBase64Local(rasterBytes),
    width: targetW,
    height: targetH,
  };
}
