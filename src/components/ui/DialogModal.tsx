'use client';

import React, { useEffect } from 'react';
import { SVG_PATHS } from '@/lib/format';

export type DialogMode = 'ALERT' | 'DELETE' | 'UPDATE';

export interface DialogConfig {
  mode: DialogMode;
  title: string;
  badgeText?: string;
  messageText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface DialogModalProps {
  dialog: DialogConfig | null;
  onClose: () => void;
}

export function DialogModal({ dialog, onClose }: DialogModalProps) {
  useEffect(() => {
    if (!dialog) return;
    const isConfirm = dialog.mode === 'DELETE' || dialog.mode === 'UPDATE';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dialog.onCancel?.();
        onClose();
      } else if (e.key === 'Enter' && !isConfirm) {
        e.preventDefault();
        dialog.onConfirm?.();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dialog, onClose]);

  if (!dialog) return null;

  const isDelete = dialog.mode === 'DELETE';
  const isUpdate = dialog.mode === 'UPDATE';
  const isConfirm = isDelete || isUpdate;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${
          isConfirm ? 'max-w-[430px]' : 'max-w-[410px]'
        } rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-6 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18]`}
      >
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] ${
              isDelete
                ? 'border-[#F5B7B1] bg-[#FDECEA] dark:border-[#7A322A] dark:bg-[#401C18]'
                : 'border-[#F7C644] bg-[#FFF4D6] dark:border-[#7D5E22] dark:bg-[#3D2E15]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-7 w-7 ${
                isDelete ? 'fill-[#D9321F]' : 'fill-[#D97724]'
              }`}
            >
              <path d={isDelete ? SVG_PATHS.TRASH : SVG_PATHS.WARNING} />
            </svg>
          </div>

          <h3
            className={`font-bold text-[#2C1810] dark:text-[#FAF3EA] ${
              isDelete ? 'text-lg' : 'text-[16.5px]'
            }`}
          >
            {dialog.title}
          </h3>

          {dialog.badgeText && dialog.badgeText.trim() !== '' && (
            <div
              className={`w-full whitespace-pre-line rounded-[10px] border px-3.5 py-2.5 text-[13px] font-bold ${
                isDelete
                  ? 'border-[#F5B7B1] bg-[#FFF2F0] text-[#B52616] dark:border-[#6E302A] dark:bg-[#3A1B18] dark:text-[#FF9488]'
                  : 'border-[#F4D27A] bg-[#FFF8E6] text-[#8C4E08] dark:border-[#6B5022] dark:bg-[#362814] dark:text-[#F7C644]'
              }`}
            >
              {dialog.badgeText}
            </div>
          )}

          {dialog.messageText && dialog.messageText.trim() !== '' && (
            <p className="whitespace-pre-line text-[13px] text-[#5C4334] dark:text-[#C9B4A4]">
              {dialog.messageText}
            </p>
          )}

          {isConfirm ? (
            <div className="mt-1.5 flex w-full gap-3">
              <button
                type="button"
                onClick={() => {
                  dialog.onCancel?.();
                  onClose();
                }}
                className="flex-1 rounded-lg border border-[#D9C8B4] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] hover:text-[#2C1810] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm?.();
                  onClose();
                }}
                className={`flex-1 rounded-lg px-4 py-2.5 text-[12.5px] font-bold transition ${
                  isDelete
                    ? 'bg-[#C92A18] text-white hover:bg-[#A61F10]'
                    : 'bg-[#F7C644] text-[#3D160A] hover:bg-[#E6B12A]'
                }`}
              >
                {isDelete ? '🗑 Ya, Hapus Sekarang' : '✔ Ya, Update Sekarang'}
              </button>
            </div>
          ) : (
            <div className="mt-1.5 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm?.();
                  onClose();
                }}
                className="min-w-[140px] rounded-lg bg-[#D9321F] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B52616] dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
              >
                Mengerti
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
