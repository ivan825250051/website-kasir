'use client';

import React, { useEffect, useRef, useState } from 'react';
import { drawCode39Barcode } from '@/lib/code39';
import { SVG_PATHS } from '@/lib/format';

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
  const [feedback, setFeedback] = useState('');
  const cleanCode = kodeVoucher.toUpperCase();

  useEffect(() => {
    if (!isOpen) {
      setFeedback('');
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
      setFeedback('✔ Kode voucher berhasil disalin ke clipboard!');
    } catch {
      setFeedback('Salin kode secara manual dari kolom di atas');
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
    setFeedback(`✔ Barcode berhasil disimpan ke: ${fileName}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[460px] rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-5 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18] sm:p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-[#F5B7B1] bg-[#FDECEA] dark:border-[#7A322A] dark:bg-[#401C18]">
            <svg viewBox="0 0 24 24" className="h-6 w-6 fill-[#D9321F]">
              <path d={SVG_PATHS.BARCODE} />
            </svg>
          </div>

          <h3 className="text-[16.5px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            BARCODE VOUCHER MENU
          </h3>
          <p className="text-xs text-[#755B4C] dark:text-[#C9B4A4]">
            Tunjukkan barcode atau kode voucher di bawah ini kepada Kasir:
          </p>

          <div className="w-full overflow-x-auto rounded-[10px] border border-[#DFCEB8] bg-white p-3 dark:border-[#4A3930]">
            <canvas
              ref={canvasRef}
              className="mx-auto max-w-full"
            />
          </div>

          <div className="flex w-full flex-wrap items-center justify-center gap-2">
            <input
              type="text"
              readOnly
              value={cleanCode}
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-[#D9C8B4] bg-[#F5ECE1] px-3 text-center font-mono text-base font-bold text-[#2C1810] outline-none dark:border-[#4D3C33] dark:bg-[#2E231D] dark:text-[#F7C644]"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="h-9 rounded-lg bg-[#4A1D0E] px-3.5 text-xs font-bold text-white transition hover:bg-[#331208] dark:bg-[#45281C] dark:text-[#FAF3EA] dark:hover:bg-[#5C3525]"
            >
              Salin Kode
            </button>
          </div>

          {feedback && (
            <p className="text-xs font-bold text-[#38802E] dark:text-[#70D465]">
              {feedback}
            </p>
          )}

          <div className="mt-1 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleSavePng}
              className="h-[38px] rounded-lg bg-[#3F8C35] px-4 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              Simpan Barcode ke Device (.PNG)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[38px] rounded-lg border border-[#D9C8B4] bg-white px-4 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
