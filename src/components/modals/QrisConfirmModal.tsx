'use client';

import React, { useEffect } from 'react';
import { SVG_PATHS, formatRupiah } from '@/lib/format';

interface QrisConfirmModalProps {
  isOpen: boolean;
  totalHarga: number;
  infoPelanggan: string;
  idTransaksi: string;
  submitting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function QrisConfirmModal({
  isOpen,
  totalHarga,
  infoPelanggan,
  idTransaksi,
  submitting = false,
  onConfirm,
  onCancel,
}: QrisConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel, submitting]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[420px] rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-6 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18]">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-[#B9DFB3] bg-[#E6F4E3] dark:border-[#386B32] dark:bg-[#1D351A]">
            <svg viewBox="0 0 24 24" className="h-7 w-7 fill-[#3F8C35]">
              <path d={SVG_PATHS.QR} />
            </svg>
          </div>

          <h3 className="text-[16.5px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            MENUNGGU PEMBAYARAN QRIS
          </h3>
          <p className="whitespace-pre-line text-xs text-[#755B4C] dark:text-[#C9B4A4]">
            {
              'Kode QRIS sedang ditampilkan pada layar pelanggan\nKonfirmasi setelah pembayaran masuk'
            }
          </p>

          <div className="flex w-full flex-col items-center gap-1.5 rounded-[10px] border border-[#B9DFB3] bg-[#EFF9ED] px-4 py-3.5 dark:border-[#34632E] dark:bg-[#1B3018]">
            <div className="text-2xl font-bold text-[#38802E] dark:text-[#70D465]">
              {formatRupiah(totalHarga)}
            </div>
            <div className="whitespace-pre-line text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
              {`${infoPelanggan}\nNo. Transaksi: ${idTransaksi}`}
            </div>
          </div>

          <div className="mt-1 flex w-full gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="h-[38px] flex-1 rounded-lg border border-[#D9C8B4] bg-white px-4 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] disabled:opacity-60 dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onConfirm}
              className="h-[38px] flex-1 rounded-lg bg-[#3F8C35] px-4 text-xs font-bold text-white transition hover:bg-[#32732A] disabled:opacity-60 dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              {submitting ? 'Memproses...' : '✔ Pembayaran Diterima'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
