'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { playBeep } from '@/lib/beep';
import { SVG_PATHS, type IconName } from '@/lib/format';

export type DialogMode = 'ALERT' | 'DELETE' | 'UPDATE';

export interface DialogConfig {
  mode: DialogMode;
  title: string;
  badgeText?: string;
  badgeIcon?: IconName;
  messageText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface DialogModalProps {
  dialog: DialogConfig | null;
  onClose: () => void;
}

export function DialogModal({ dialog, onClose }: DialogModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pulse, setPulse] = useState(false);
  const [visible, setVisible] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  useEffect(() => {
    if (!dialog) {
      setVisible(false);
      return;
    }
    setOffset({ x: 0, y: 0 });
    setVisible(false);
    const raf = window.requestAnimationFrame(() => setVisible(true));
    if (dialog.mode === 'ALERT') playBeep();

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
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKey);
    };
  }, [dialog, onClose]);

  if (!dialog) return null;

  const isDelete = dialog.mode === 'DELETE';
  const isUpdate = dialog.mode === 'UPDATE';
  const isConfirm = isDelete || isUpdate;

  const handleBackdropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== backdropRef.current) return;
    playBeep();
    setPulse(true);
    window.setTimeout(() => setPulse(false), 150);
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (typeof window.matchMedia === 'function') {
      if (!window.matchMedia('(pointer: fine)').matches) return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, a')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const card = cardRef.current;
    const backdrop = backdropRef.current;
    if (!drag || !card || !backdrop) return;
    const maxX = Math.max(0, (backdrop.clientWidth - card.offsetWidth) / 2 - 16);
    const maxY = Math.max(0, (backdrop.clientHeight - card.offsetHeight) / 2 - 16);
    const nextX = Math.max(-maxX, Math.min(maxX, drag.baseX + e.clientX - drag.startX));
    const nextY = Math.max(-maxY, Math.min(maxY, drag.baseY + e.clientY - drag.startY));
    setOffset({ x: nextX, y: nextY });
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore release errors
      }
    }
  };

  return (
    <div
      ref={backdropRef}
      data-rp-modal="open"
      onPointerDown={handleBackdropPointerDown}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[rgba(24,14,10,0.42)] p-4 transition-opacity duration-[130ms] dark:bg-[rgba(8,5,4,0.58)] ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={cardRef}
        onPointerDown={handleCardPointerDown}
        onPointerMove={handleCardPointerMove}
        onPointerUp={handleCardPointerUp}
        onPointerCancel={handleCardPointerUp}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${
            pulse ? 1.018 : 1
          })`,
          transition: pulse ? 'transform 75ms ease-out' : 'transform 75ms ease-in',
        }}
        className={`max-h-[90dvh] w-full overflow-y-auto ${
          isConfirm ? 'max-w-[430px]' : 'max-w-[410px]'
        } rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-5 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18] sm:p-6`}
      >
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
              isDelete
                ? 'border-[#F5B7B1] bg-[#FDECEA] dark:border-[#7A322A] dark:bg-[#401C18]'
                : 'border-[#F7C644] bg-[#FFF4D6] dark:border-[#7D5E22] dark:bg-[#3D2E15]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className={`${isDelete ? 'h-[30px] w-[30px]' : 'h-7 w-7'} ${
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
              className={`flex w-full items-center justify-center gap-2 whitespace-pre-line rounded-[10px] border px-3.5 py-2.5 text-[13px] font-bold ${
                isDelete
                  ? 'border-[#F5B7B1] bg-[#FFF2F0] text-[#B52616] dark:border-[#6E302A] dark:bg-[#3A1B18] dark:text-[#FF9488]'
                  : 'border-[#F4D27A] bg-[#FFF8E6] text-[#8C4E08] dark:border-[#6B5022] dark:bg-[#362814] dark:text-[#F7C644]'
              }`}
            >
              {dialog.badgeIcon && (
                <Icon name={dialog.badgeIcon} className="h-4 w-4" />
              )}
              <span className="min-w-0 break-words">{dialog.badgeText}</span>
            </div>
          )}

          {dialog.messageText && dialog.messageText.trim() !== '' && (
            <p className="whitespace-pre-line text-[13px] text-[#5C4334] dark:text-[#C9B4A4]">
              {dialog.messageText}
            </p>
          )}

          {isConfirm ? (
            <div className="mt-1.5 flex w-full flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  dialog.onCancel?.();
                  onClose();
                }}
                className="min-h-[42px] flex-1 rounded-lg border border-[#D9C8B4] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] hover:text-[#2C1810] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm?.();
                  onClose();
                }}
                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[12.5px] font-bold transition ${
                  isDelete
                    ? 'bg-[#C92A18] text-white hover:bg-[#A61F10]'
                    : 'bg-[#F7C644] text-[#3D160A] hover:bg-[#E6B12A]'
                }`}
              >
                <Icon name={isDelete ? 'TRASH' : 'CHECK'} className="h-4 w-4" />
                <span>{isDelete ? 'Ya, Hapus Sekarang' : 'Ya, Update Sekarang'}</span>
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
                className="min-h-[42px] min-w-[140px] rounded-lg bg-[#D9321F] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B52616] dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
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
