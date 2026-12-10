'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useTheme } from '@/context/ThemeContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  variant?: 'pill' | 'sidebar';
  className?: string;
}

export function ThemeToggleButton({
  compact = false,
  variant = 'pill',
  className = '',
}: ThemeToggleButtonProps) {
  const { darkMode, toggleTheme, buttonText } = useTheme();

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={buttonText}
        title={buttonText}
        className={`inline-flex w-full items-center justify-center gap-[7px] rounded-lg border border-[#F7C644]/50 bg-[#4A1209]/30 px-3 py-2 text-xs font-bold text-[#FFF4D6] transition hover:bg-[#F7C644]/25 hover:text-[#FFFDF9] dark:border-[#F7C644]/35 dark:bg-[#FFF8EE]/10 dark:text-[#FDE3A7] ${className}`}
      >
        <Icon name={darkMode ? 'SUN' : 'MOON'} className="h-4 w-4" />
        <span>{buttonText}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={buttonText}
      title={buttonText}
      className={`inline-flex items-center justify-center gap-[7px] rounded-full border border-[#DECDB8] bg-white text-xs font-bold text-[#5C2412] shadow-sm transition hover:border-[#D9321F] hover:bg-[#FFF4E4] hover:text-[#D9321F] dark:border-[#4D3B31] dark:bg-[#2A201B] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#382A23] ${
        compact ? 'h-10 w-10' : 'min-h-[34px] px-3.5 py-1.5'
      } ${className}`}
    >
      <Icon name={darkMode ? 'SUN' : 'MOON'} className="h-4 w-4" />
      {!compact && <span>{buttonText}</span>}
    </button>
  );
}
