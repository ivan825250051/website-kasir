'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, StatusMessage, type StatusState } from '@/components/ui/Icon';
import { drawCode39Barcode } from '@/lib/code39';

interface BarcodeModalProps {
  isOpen: boolean;
  kodeVoucher: string;
  namaMenu: string;
  onClose: () => void;
}

export function BarcodeModal({
  isOpen,
  kodeVoucher,
  namaMenu,
  onClose,
}: BarcodeModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [feedback, setFeedback] = useState<StatusState | null>(null);
  const cleanCode = kodeVoucher.toUpperCase();

  useEffect(() => {
    if (!isOpen) {
      setFeedback(null);
      return;
    }
    if (canvasRef.current && cleanCode) {
      drawCode39Barcode(canvasRef.current, cleanCode, namaMenu || '-');
    }
  }, [isOpen, cleanCode, namaMenu]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanCode);
      setFeedback({
        kind: 'success',
        text: 'Kode voucher berhasil disalin ke clipboard!',
      });
    } catch {
      setFeedback({
        kind: 'info',
        text: 'Salin kode secara manual dari kolom di atas',
      });
    }
  };

  const handleSavePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fileName = `Barcode-${cleanCode}.png`;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setFeedback({
      kind: 'success',
      text: `Barcode berhasil disimpan ke: ${fileName}`,
    });
  };

  return (
    <div
      data-rp-modal="open"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(24,14,10,0.42)] p-4 dark:bg-[rgba(8,5,4,0.58)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-5 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18] sm:p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-[#F5B7B1] bg-[#FDECEA] dark:border-[#7A322A] dark:bg-[#401C18]">
            <Icon name="BARCODE" className="h-6 w-6 text-[#D9321F]" />
          </div>

          <h3 className="text-[16.5px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            BARCODE VOUCHER MENU
          </h3>
          <p className="text-xs text-[#755B4C] dark:text-[#C9B4A4]">
            Tunjukkan barcode atau kode voucher di bawah ini kepada Kasir:
          </p>

          <div className="w-full overflow-x-auto rounded-[10px] border border-[#DFCEB8] bg-white p-3 dark:border-[#4A3930]">
            <canvas ref={canvasRef} className="mx-auto max-w-full" />
          </div>

          <div className="flex w-full items-center gap-2">
            <input
              type="text"
              readOnly
              value={cleanCode}
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#D9C8B4] bg-[#F5ECE1] px-2.5 text-center font-mono text-sm font-bold text-[#2C1810] outline-none dark:border-[#4D3C33] dark:bg-[#2E231D] dark:text-[#F7C644] sm:text-base"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="h-10 shrink-0 rounded-lg bg-[#4A1D0E] px-3.5 text-xs font-bold text-white transition hover:bg-[#331208] dark:bg-[#45281C] dark:text-[#FAF3EA] dark:hover:bg-[#5C3525]"
            >
              Salin Kode
            </button>
          </div>

          <StatusMessage
            status={feedback}
            className="justify-center text-center text-xs"
          />

          <div className="mt-1 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleSavePng}
              className="h-10 rounded-lg bg-[#3F8C35] px-4 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              Simpan Barcode ke Device (.PNG)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-[#D9C8B4] bg-white px-4 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
