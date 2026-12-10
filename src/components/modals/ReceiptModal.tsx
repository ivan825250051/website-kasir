'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Icon, StatusMessage, type StatusState } from '@/components/ui/Icon';
import { formatNumber, formatRupiah } from '@/lib/format';
import { openInvoiceInNewTab, printReceiptHtml } from '@/lib/invoiceHtml';
import { formatLocalDateTime } from '@/models/domain';
import type { StrukDTO } from '@/models/types';

interface ReceiptModalProps {
  struk: StrukDTO | null;
  onClose: () => void;
}

export function ReceiptModal({ struk, onClose }: ReceiptModalProps) {
  const [status, setStatus] = useState<StatusState>({
    kind: 'success',
    text: 'File invoice.html telah diperbarui dan siap dicetak',
  });

  useEffect(() => {
    if (!struk) return;
    setStatus({
      kind: 'success',
      text: 'File invoice.html telah diperbarui dan siap dicetak',
    });
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [struk, onClose]);

  const resolvedWaktu = useMemo(() => {
    if (!struk) return '-';
    return struk.waktu && struk.waktu.trim() !== ''
      ? struk.waktu
      : formatLocalDateTime(new Date());
  }, [struk]);

  if (!struk) return null;

  const handlePrint = () => {
    const ok = printReceiptHtml(struk);
    if (ok) {
      setStatus({
        kind: 'success',
        text: 'Struk berhasil dikirim ke antrean Printer!',
      });
    } else {
      setStatus({
        kind: 'error',
        text: 'Gagal mencetak struk dari browser ini',
      });
    }
  };

  const handleOpenBrowser = () => {
    const ok = openInvoiceInNewTab(struk);
    if (!ok) {
      setStatus({
        kind: 'error',
        text: 'Izinkan pop-up browser untuk membuka invoice di tab baru',
      });
    }
  };

  return (
    <div
      data-rp-modal="open"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(24,14,10,0.42)] p-4 dark:bg-[rgba(8,5,4,0.58)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90dvh] w-full max-w-[455px] overflow-y-auto rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-5 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18] sm:p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-[46px] w-[46px] items-center justify-center rounded-full border-[1.5px] border-[#F5B7B1] bg-[#FDECEA] dark:border-[#7A322A] dark:bg-[#401C18]">
            <Icon name="RECEIPT" className="h-6 w-6 text-[#D9321F]" />
          </div>

          <h3 className="text-[15px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            CETAK STRUK TRANSAKSI
          </h3>

          <div className="max-h-[340px] w-full overflow-y-auto rounded-lg border border-[#DECDB8] bg-white p-4 font-mono text-[#2C1810] dark:border-[#4A3930] dark:bg-[#1B1512] dark:text-[#FAF3EA] sm:max-h-[390px]">
            <div className="text-center">
              <div className="text-base font-bold">ROCK PIZZA RESTORAN</div>
              <div className="mt-1 whitespace-pre-line text-[11px] text-[#5C4334] dark:text-[#BFA999]">
                {
                  'Jl. Letjen S. Parman No. 1, Jakarta Barat\nTelp: (021) 555-0199'
                }
              </div>
            </div>

            <div className="my-2.5 overflow-hidden text-center text-xs text-[#8A6F5E] dark:text-[#6E5547]">
              ----------------------------------------
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-[#5C4334] dark:text-[#BFA999]">
                  No Transaksi:
                </span>
                <span className="font-bold">{struk.idTransaksi}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5C4334] dark:text-[#BFA999]">
                  Waktu:
                </span>
                <span className="font-bold">{resolvedWaktu}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5C4334] dark:text-[#BFA999]">
                  Pelanggan:
                </span>
                <span className="text-right font-bold">
                  {struk.formattedPelanggan}
                </span>
              </div>
            </div>

            <div className="my-2.5 overflow-hidden text-center text-xs text-[#8A6F5E] dark:text-[#6E5547]">
              ----------------------------------------
            </div>

            <div className="space-y-2">
              {struk.daftarPesanan && struk.daftarPesanan.length > 0 ? (
                struk.daftarPesanan.map((item, idx) => {
                  const isGratis = item.isGratis;
                  return (
                    <div key={`${item.idMenu}-${idx}`}>
                      <div className="text-xs font-bold">{item.namaMenu}</div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#5C4334] dark:text-[#BFA999]">
                          &nbsp;&nbsp;{item.jumlah} x Rp{' '}
                          {formatNumber(
                            isGratis ? 0 : Math.round(item.hargaSatuan)
                          )}
                        </span>
                        <span className="font-bold">
                          {isGratis
                            ? 'GRATIS'
                            : `Rp ${formatNumber(Math.round(item.subtotal))}`}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-[11px]">{struk.ringkasanPesanan}</div>
              )}
            </div>

            <div className="my-2.5 overflow-hidden text-center text-xs text-[#8A6F5E] dark:text-[#6E5547]">
              ----------------------------------------
            </div>

            <div className="flex items-center justify-between text-sm font-bold">
              <span>TOTAL BAYAR</span>
              <span className="text-[#38802E] dark:text-[#70D465]">
                {formatRupiah(struk.totalHarga)}
              </span>
            </div>

            {struk.isMember && (
              <div className="mt-1 text-[11px] text-[#5C4334] dark:text-[#BFA999]">
                Poin Didapat (Member): +{formatNumber(struk.poinDidapat)} Poin
              </div>
            )}

            <div className="mt-4 whitespace-pre-line text-center text-[11px] text-[#5C4334] dark:text-[#BFA999]">
              {
                'Terima Kasih Atas Kunjungan Anda!\nSimpan struk ini sebagai bukti pembayaran'
              }
            </div>
          </div>

          <StatusMessage
            status={status}
            className="justify-center text-center text-xs"
          />

          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#D9321F] px-3 text-xs font-bold text-white transition hover:bg-[#B52616] dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
            >
              <Icon name="PRINTER" className="h-4 w-4" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={handleOpenBrowser}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#3F8C35] px-3 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              <Icon name="GLOBE" className="h-4 w-4" />
              <span>Buka di Browser</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#D9C8B4] bg-white px-3 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
