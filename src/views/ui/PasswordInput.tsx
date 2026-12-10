'use client';

import React, { useEffect, useRef, useState } from 'react';
import { SVG_PATHS } from '@/utils/format';

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  autoFocus?: boolean;
  /** Ubah nilainya untuk menyembunyikan kembali password (reset visibilitas). */
  resetSignal?: number;
}

export function PasswordInput({
  value,
  onChange,
  placeholder = 'Masukkan password',
  id,
  autoFocus,
  resetSignal,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setVisible(false);
  }, [resetSignal]);

  const toggle = () => {
    setVisible((v) => !v);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore selection errors
      }
    });
  };

  return (
    <div className="flex w-full items-center gap-1.5">
      <input
        ref={inputRef}
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="rp-input min-w-0 flex-1"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={toggle}
        aria-label={visible ? 'Sembunyikan password' : 'Lihat password'}
        className="flex h-[34px] w-[38px] shrink-0 items-center justify-center rounded-[7px] border border-[#D9C8B4] bg-[#FDFBF7] transition hover:bg-[#F1E7DA] dark:border-[#4D3C33] dark:bg-[#2D231E] dark:hover:bg-[#3C2F28]"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px] fill-[#755B4C] dark:fill-[#E3D3C3]"
        >
          <path d={visible ? SVG_PATHS.EYE_OPEN : SVG_PATHS.EYE_SLASH} />
        </svg>
      </button>
    </div>
  );
}
