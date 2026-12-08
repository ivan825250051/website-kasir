'use client';

import React from 'react';

interface UndoRedoBarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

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
        disabled={!canUndo}
        onClick={onUndo}
        title="Batalkan perubahan terakhir (Ctrl+Z)"
        className={
          canUndo
            ? 'rounded-lg border border-[#42170A] bg-[#5C2412] px-3 py-1.5 text-xs font-bold text-[#FFFDF9] transition hover:bg-[#7A3018] dark:border-[#C46B22] dark:bg-[#E08236] dark:text-[#1F120C] dark:hover:bg-[#F7C644]'
            : 'cursor-not-allowed rounded-lg border border-[#E3C9A3] bg-[#F5E9D6] px-3 py-1.5 text-xs font-bold text-[#8C5625] opacity-75 dark:border-[#42332B] dark:bg-[#2B211C] dark:text-[#8E7667]'
        }
      >
        ↶ Undo
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        title="Ulangi perubahan terakhir (Ctrl+Y)"
        className={
          canRedo
            ? 'rounded-lg border border-[#42170A] bg-[#5C2412] px-3 py-1.5 text-xs font-bold text-[#FFFDF9] transition hover:bg-[#7A3018] dark:border-[#C46B22] dark:bg-[#E08236] dark:text-[#1F120C] dark:hover:bg-[#F7C644]'
            : 'cursor-not-allowed rounded-lg border border-[#E3C9A3] bg-[#F5E9D6] px-3 py-1.5 text-xs font-bold text-[#8C5625] opacity-75 dark:border-[#42332B] dark:bg-[#2B211C] dark:text-[#8E7667]'
        }
      >
        ↷ Redo
      </button>
    </div>
  );
}
