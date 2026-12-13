import { createId } from '../domain/format';
import type { Product } from '../domain/types';

/**
 * Daftar contoh produk UMKM Indonesia yang bisa dimuat sekali klik saat katalog masih kosong.
 */
export function buildSampleProducts(): Product[] {
  const now = new Date().toISOString();
  return [
    {
      id: createId('prod'),
      name: 'Kopi Susu Gula Aren',
      category: 'Minuman',
      price: 15000,
      cost: 6500,
      stock: 30,
      unit: 'cup',
      updatedAt: now,
    },
    {
      id: createId('prod'),
      name: 'Es Teh Manis Jumbo',
      category: 'Minuman',
      price: 5000,
      cost: 1500,
      stock: 50,
      unit: 'cup',
      updatedAt: now,
    },
    {
      id: createId('prod'),
      name: 'Nasi Ayam Geprek',
      category: 'Makanan',
      price: 18000,
      cost: 9500,
      stock: 25,
      unit: 'porsi',
      updatedAt: now,
    },
    {
      id: createId('prod'),
      name: 'Mie Goreng Spesial',
      category: 'Makanan',
      price: 15000,
      cost: 7500,
      stock: 20,
      unit: 'porsi',
      updatedAt: now,
    },
    {
      id: createId('prod'),
      name: 'Roti Bakar Cokelat Keju',
      category: 'Snack',
      price: 14000,
      cost: 6000,
      stock: 15,
      unit: 'porsi',
      updatedAt: now,
    },
    {
      id: createId('prod'),
      name: 'Air Mineral 600ml',
      category: 'Minuman',
      price: 4000,
      cost: 2200,
      stock: 48,
      unit: 'botol',
      updatedAt: now,
    },
  ];
}
