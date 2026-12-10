'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export interface ComboOption<T = string> {
  value: string;
  data: T;
  disabled?: boolean;
}

interface ComboSelectProps<T> {
  options: ComboOption<T>[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  listFormatter: (data: T) => string;
  buttonFormatter?: (data: T) => string;
  disabled?: boolean;
  className?: string;
  /** Tampilkan teks mentah bila value tidak ada di options. */
  fallbackLabel?: string;
}

const ROW_HEIGHT_DESKTOP = 36;

function ComboSelectInner<T>(
  {
    options,
    value,
    onChange,
    placeholder = '-- Pilih --',
    listFormatter,
    buttonFormatter,
    disabled,
    className = '',
    fallbackLabel,
  }: ComboSelectProps<T>,
  ref: React.ForwardedRef<HTMLButtonElement>
) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [maxHeight, setMaxHeight] = useState(7 * ROW_HEIGHT_DESKTOP);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useImperativeHandle(ref, () => buttonRef.current as HTMLButtonElement);

  const selected = options.find((o) => o.value === value) ?? null;
  const fmtButton = buttonFormatter ?? listFormatter;
  const buttonLabel = selected
    ? fmtButton(selected.data)
    : value && fallbackLabel
    ? fallbackLabel
    : '';

  useEffect(() => {
    if (!open) return;
    const onDocPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocPointer);
    return () => document.removeEventListener('pointerdown', onDocPointer);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const rowH =
      window.matchMedia && window.matchMedia('(max-width: 767px)').matches
        ? 40
        : ROW_HEIGHT_DESKTOP;
    const available = window.innerHeight - rect.bottom - 24;
    const rows = Math.max(2, Math.min(7, Math.floor(available / rowH)));
    setMaxHeight(rows * rowH);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx);
  }, [open, options, value]);

  useEffect(() => {
    if (!open || activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const move = (dir: 1 | -1) => {
    if (options.length === 0) return;
    let idx = activeIndex;
    for (let i = 0; i < options.length; i++) {
      idx = (idx + dir + options.length) % options.length;
      if (!options[idx].disabled) break;
    }
    setActiveIndex(idx);
  };

  const commit = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open) {
        e.preventDefault();
        if (activeIndex >= 0) commit(activeIndex);
        else setOpen(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKeyDown}
        className="rp-input flex min-h-[34px] w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            buttonLabel ? '' : 'text-[#9A8272] dark:text-[#9C8678]'
          }`}
        >
          {buttonLabel || placeholder}
        </span>
        <svg
          viewBox="0 0 24 24"
          className={`h-4 w-4 shrink-0 fill-[#755B4C] transition-transform dark:fill-[#E3D3C3] ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          <path d="M7 10l5 5 5-5z" />
        </svg>
      </button>
      {open && (
        <ul
          ref={listRef}
          role="listbox"
          style={{ maxHeight }}
          className="absolute left-0 top-full z-40 mt-1 min-w-full max-w-[min(90vw,520px)] overflow-y-auto rounded-lg border border-[#D9C8B4] bg-white py-1 shadow-xl dark:border-[#4D3C33] dark:bg-[#2D231E]"
        >
          {options.length === 0 && (
            <li className="px-3 py-2 text-[13px] text-[#9A8272]">
              Tidak ada pilihan
            </li>
          )}
          {options.map((opt, idx) => (
            <li
              key={opt.value + '-' + idx}
              role="option"
              aria-selected={opt.value === value}
              aria-disabled={opt.disabled}
              onPointerDown={(e) => {
                e.preventDefault();
                commit(idx);
              }}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`flex min-h-[40px] cursor-pointer items-center px-3 py-1.5 text-[13px] md:min-h-[36px] ${
                opt.disabled
                  ? 'cursor-not-allowed opacity-50'
                  : idx === activeIndex
                  ? 'bg-[#FFE6DF] text-[#B52616] dark:bg-[#3E211D] dark:text-[#FF9585]'
                  : 'text-[#2C1810] dark:text-[#FAF3EA]'
              } ${opt.value === value ? 'font-bold' : ''}`}
            >
              <span className="min-w-0 break-words">{listFormatter(opt.data)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const ComboSelect = forwardRef(ComboSelectInner) as <T>(
  props: ComboSelectProps<T> & { ref?: React.Ref<HTMLButtonElement> }
) => React.ReactElement;
