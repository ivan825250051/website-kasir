'use client';

import React, { forwardRef, useCallback } from 'react';
import { MEMBER_PREFIX } from '@/utils/format';

interface MemberIdInputProps {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  autoFocus?: boolean;
}

const PATTERN = /^MBR-\d{0,4}$/;
const MIN_CARET = MEMBER_PREFIX.length;

export const MemberIdInput = forwardRef<HTMLInputElement, MemberIdInputProps>(
  function MemberIdInput(
    {
      value,
      onChange,
      onEnter,
      disabled,
      placeholder = 'MBR-0001',
      className = 'rp-input w-full',
      id,
      autoFocus,
    },
    ref
  ) {
    const clampCaret = useCallback((el: HTMLInputElement) => {
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      if (start < MIN_CARET || end < MIN_CARET) {
        try {
          el.setSelectionRange(Math.max(start, MIN_CARET), Math.max(end, MIN_CARET));
        } catch {
          // ignore selection errors
        }
      }
    }, []);

    return (
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoCapitalize="characters"
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          const next = e.target.value.toUpperCase();
          if (PATTERN.test(next)) {
            onChange(next);
          } else {
            // reject edit: React re-renders the controlled value
            const el = e.target;
            window.requestAnimationFrame(() => clampCaret(el));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        onSelect={(e) => clampCaret(e.currentTarget)}
        onClick={(e) => clampCaret(e.currentTarget)}
        onKeyUp={(e) => clampCaret(e.currentTarget)}
        onFocus={(e) => {
          const el = e.currentTarget;
          window.requestAnimationFrame(() => clampCaret(el));
        }}
        className={className}
      />
    );
  }
);
