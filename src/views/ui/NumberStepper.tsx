'use client';

import React, { useEffect, useRef } from 'react';

interface NumberStepperProps {
  value: string;
  onChange: (nextVal: string) => void;
  step?: number;
  minValue?: number;
  maxDigits?: number;
  grow?: boolean;
  inputClassName?: string;
}

export function NumberStepper({
  value,
  onChange,
  step = 1,
  minValue = 0,
  maxDigits = 9,
  grow = true,
  inputClassName = '',
}: NumberStepperProps) {
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHold = () => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (repeatTimerRef.current) {
      clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const adjust = (delta: number) => {
    const raw = latestValueRef.current.trim();
    const parsed = raw ? Number.parseInt(raw, 10) : minValue;
    const base = Number.isFinite(parsed) ? parsed : minValue;
    const maxValue = 10 ** maxDigits - 1;
    const next = Math.min(maxValue, Math.max(minValue, base + delta));
    const nextStr = String(next);
    latestValueRef.current = nextStr;
    onChange(nextStr);
  };

  const startHold = (delta: number) => {
    stopHold();
    adjust(delta);
    delayTimerRef.current = setTimeout(() => {
      repeatTimerRef.current = setInterval(() => {
        adjust(delta);
      }, 55);
    }, 320);
  };

  return (
    <div
      className={`flex items-center gap-1 ${grow ? 'w-full' : ''}`}
    >
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          startHold(-step);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        className="h-8 w-7 shrink-0 select-none rounded-md border border-[#D8C5AF] bg-[#EFE5D8] text-[13px] font-bold text-[#3D160A] transition hover:border-[#D9321F] hover:bg-[#D9321F] hover:text-white active:bg-[#A82012] dark:border-[#524036] dark:bg-[#352923] dark:text-[#FAF3EA] dark:hover:border-[#E33E2B] dark:hover:bg-[#E33E2B]"
        aria-label="Kurangi"
      >
        -
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, maxDigits);
          onChange(digits);
        }}
        className={`rp-input text-center ${grow ? 'min-w-0 flex-1' : 'w-14'} ${inputClassName}`}
      />
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          startHold(step);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        className="h-8 w-7 shrink-0 select-none rounded-md border border-[#D8C5AF] bg-[#EFE5D8] text-[13px] font-bold text-[#3D160A] transition hover:border-[#D9321F] hover:bg-[#D9321F] hover:text-white active:bg-[#A82012] dark:border-[#524036] dark:bg-[#352923] dark:text-[#FAF3EA] dark:hover:border-[#E33E2B] dark:hover:bg-[#E33E2B]"
        aria-label="Tambah"
      >
        +
      </button>
    </div>
  );
}
