import React from 'react';
import { SVG_PATHS, type IconName } from '@/utils/format';

interface IconProps {
  name: IconName;
  className?: string;
}

export function Icon({ name, className = 'h-4 w-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={SVG_PATHS[name]} />
    </svg>
  );
}

export type StatusKind = 'success' | 'error' | 'info';

export interface StatusState {
  kind: StatusKind;
  text: string;
}

interface StatusMessageProps {
  status: StatusState | null;
  className?: string;
}

export function StatusMessage({ status, className = '' }: StatusMessageProps) {
  if (!status || !status.text) return null;
  const color =
    status.kind === 'success'
      ? 'text-[#38802E] dark:text-[#7FE075]'
      : status.kind === 'error'
      ? 'text-[#C92A18] dark:text-[#FF8A7A]'
      : 'text-[#755B4C] dark:text-[#BFA999]';
  return (
    <p
      className={`flex items-start gap-1.5 text-[12.5px] font-bold ${color} ${className}`}
    >
      {status.kind === 'success' && (
        <Icon name="CHECK_CIRCLE" className="mt-[1px] h-4 w-4" />
      )}
      {status.kind === 'error' && (
        <Icon name="ERROR" className="mt-[1px] h-4 w-4" />
      )}
      <span className="min-w-0 break-words">{status.text}</span>
    </p>
  );
}
