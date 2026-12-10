'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';

interface UndoRedoBarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

const ENABLED =
  'rounded-lg border border-[#42170A] bg-[#5C2412] text-[#FFFDF9] transition hover:bg-[#7A3018] dark:border-[#C46B22] dark:bg-[#E08236] dark:text-[#1F120C] dark:hover:bg-[#F7C644]';
const DISABLED =
  'cursor-not-allowed rounded-lg border border-[#E3C9A3] bg-[#F5E9D6] text-[#8C5625] opacity-75 dark:border-[#42332B] dark:bg-[#2B211C] dark:text-[#8E7667]';

export function UndoRedoBar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: UndoRedoBarProps) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        tabIndex={-1}
        disabled={!canUndo}
        onClick={onUndo}
        title="Batalkan perubahan terakhir (Ctrl+Z)"
        className={`inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
          canUndo ? ENABLED : DISABLED
        }`}
      >
        <Icon name="UNDO" className="h-3.5 w-3.5" />
        <span>Undo</span>
      </button>
      <button
        type="button"
        tabIndex={-1}
        disabled={!canRedo}
        onClick={onRedo}
        title="Ulangi perubahan terakhir (Ctrl+Y)"
        className={`inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
          canRedo ? ENABLED : DISABLED
        }`}
      >
        <Icon name="REDO" className="h-3.5 w-3.5" />
        <span>Redo</span>
      </button>
    </div>
  );
}
