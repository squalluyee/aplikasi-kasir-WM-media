import { describe, it, expect } from 'vitest';
import { pixelsToEscPosRaster, base64ToUint8 } from '../logoRaster';

describe('pixelsToEscPosRaster', () => {
  it('encodes GS v 0 header and MSB-first monochrome bits, treating transparent pixels as white', () => {
    // 10px wide x 2px tall => 2 bytes per row (width padded to 16 bits)
    const width = 10;
    const height = 2;
    const rgba = new Uint8ClampedArray(width * height * 4);

    // Fill all white opaque first
    for (let i = 0; i < width * height; i++) {
      rgba[i * 4 + 0] = 255;
      rgba[i * 4 + 1] = 255;
      rgba[i * 4 + 2] = 255;
      rgba[i * 4 + 3] = 255;
    }

    // Row 0: pixel 0 black, pixel 7 black, pixel 8 black
    for (const x of [0, 7, 8]) {
      const idx = x * 4;
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 255;
    }

    // Row 1: pixel 1 is transparent black (rgba 0,0,0,0) -> must become WHITE (0)
    const transIdx = (width + 1) * 4;
    rgba[transIdx] = 0;
    rgba[transIdx + 1] = 0;
    rgba[transIdx + 2] = 0;
    rgba[transIdx + 3] = 0;

    // Row 1: pixel 2 is dark gray (80,80,80,255) -> must become BLACK (1)
    const darkIdx = (width + 2) * 4;
    rgba[darkIdx] = 80;
    rgba[darkIdx + 1] = 80;
    rgba[darkIdx + 2] = 80;
    rgba[darkIdx + 3] = 255;

    const raster = pixelsToEscPosRaster(rgba, width, height, 160);

    // Header: GS v 0 m=0, xL=2, xH=0, yL=2, yH=0
    expect(Array.from(raster.slice(0, 8))).toEqual([
      0x1d, 0x76, 0x30, 0x00, 2, 0, 2, 0,
    ]);

    // Row 0: bits [0,7] => 0b10000001 = 0x81, bit [8] => 0b10000000 = 0x80
    // Row 1: pixel 1 skipped (transparent->white), pixel 2 => 0b00100000 = 0x20, byte1 = 0x00
    expect(Array.from(raster.slice(8))).toEqual([0x81, 0x80, 0x20, 0x00]);
  });

  it('decodes base64 strings back to exact Uint8Array bytes', () => {
    const sample = btoa(String.fromCharCode(0x1d, 0x76, 0x30, 0x00));
    expect(Array.from(base64ToUint8(sample))).toEqual([0x1d, 0x76, 0x30, 0x00]);
  });
});
