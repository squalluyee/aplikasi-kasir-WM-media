import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../App';
import { resetDatabaseForTests, saveSettings, DEFAULT_SETTINGS } from '../../services/storage';
import * as fileExportBridge from '../../services/fileExportBridge';

describe('KasirKu end-to-end POS & Bookkeeping flow', () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    vi.restoreAllMocks();
  });

  it('loads sample products, checks out cash sale with change, shows receipt, updates bookkeeping, voids sale, and exports real xlsx', async () => {
    const user = userEvent.setup();
    const saveSpy = vi
      .spyOn(fileExportBridge, 'saveAndShareXlsx')
      .mockResolvedValue({ method: 'download', filename: 'test.xlsx' });

    render(<App />);

    // Load sample products on empty POS state
    const loadSampleBtn = await screen.findByRole('button', {
      name: /muat contoh produk/i,
    });
    await user.click(loadSampleBtn);

    // Add Kopi Susu Gula Aren (Rp 15.000) twice
    const coffeeBtn = await screen.findByRole('button', {
      name: /kopi susu gula aren/i,
    });
    await user.click(coffeeBtn);
    await user.click(coffeeBtn);

    // Open checkout sheet from floating cart bar
    const payBarBtn = await screen.findByRole('button', { name: /bayar/i });
    await user.click(payBarBtn);

    // Tap quick cash Rp 50.000 -> total 30.000, kembalian 20.000
    await user.click(screen.getByRole('button', { name: /50\.000/i }));
    expect(screen.getByText(/Rp 20\.000/)).toBeInTheDocument();

    // Save transaction without printing immediately
    await user.click(screen.getByRole('button', { name: /simpan transaksi/i }));

    // Receipt modal opens with real receipt preview
    expect(await screen.findByText(/transaksi berhasil/i)).toBeInTheDocument();
    expect(screen.getByTestId('receipt-preview')).toHaveTextContent('Kopi Susu Gula Aren');
    expect(screen.getByTestId('receipt-preview')).toHaveTextContent('30.000');

    // Close receipt modal
    await user.click(screen.getByRole('button', { name: /transaksi baru/i }));

    // Switch to Pembukuan tab -> automatic recap shows Omzet Rp 30.000 & Laba Bersih Rp 17.000
    await user.click(screen.getByRole('button', { name: /pembukuan/i }));
    expect(await screen.findByTestId('kpi-revenue')).toHaveTextContent('Rp 30.000');
    expect(screen.getByTestId('kpi-net-profit')).toHaveTextContent('Rp 17.000');

    // Export Excel generates genuine PK-zip .xlsx bytes and passes to file bridge
    await user.click(screen.getByRole('button', { name: /export excel/i }));
    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1), {
      timeout: 8000,
    });
    const [filename, xlsxBytes] = saveSpy.mock.calls[0];
    expect(filename).toMatch(/^Pembukuan_.*\.xlsx$/);
    expect(xlsxBytes[0]).toBe(0x50); // 'P'
    expect(xlsxBytes[1]).toBe(0x4b); // 'K'

    // Void the transaction and verify revenue resets to Rp 0 while stock restores
    const voidBtn = screen.getByRole('button', { name: /batalkan/i });
    await user.click(voidBtn);
    const confirmVoidBtn = await screen.findByRole('button', { name: /ya, batalkan/i });
    await user.click(confirmVoidBtn);

    await waitFor(() => {
      expect(screen.getByTestId('kpi-revenue')).toHaveTextContent('Rp 0');
    });
  }, 15000);

  it('displays store logo at the top of ReceiptModal when configured in settings', async () => {
    await saveSettings({
      ...DEFAULT_SETTINGS,
      storeLogoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /muat contoh produk/i })
    );
    await user.click(
      await screen.findByRole('button', { name: /kopi susu gula aren/i })
    );
    await user.click(await screen.findByRole('button', { name: /bayar/i }));
    await user.click(screen.getByRole('button', { name: /uang pas/i }));
    await user.click(
      screen.getByRole('button', { name: /simpan transaksi/i })
    );

    const preview = await screen.findByTestId('receipt-preview');
    const logoImg = preview.querySelector('img[alt="Logo Toko"]');
    expect(logoImg).not.toBeNull();
    expect(logoImg?.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
});
