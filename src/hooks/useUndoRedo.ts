'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface UndoableAction {
  undo: () => void | Promise<void>;
  redo: () => void | Promise<void>;
}

export function useUndoRedo(enabled: boolean) {
  const undoStackRef = useRef<UndoableAction[]>([]);
  const redoStackRef = useRef<UndoableAction[]>([]);
  const isApplyingRef = useRef(false);
  const flushersRef = useRef<Set<() => void>>(new Set());
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });

  const syncCounts = useCallback(() => {
    setCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
  }, []);

  /** Daftarkan fungsi yang meng-commit perubahan teks yang masih tertunda (debounce). */
  const registerFlush = useCallback((fn: () => void) => {
    flushersRef.current.add(fn);
    return () => {
      flushersRef.current.delete(fn);
    };
  }, []);

  const flushPending = useCallback(() => {
    flushersRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore flush errors
      }
    });
  }, []);

  const pushAction = useCallback(
    (action: UndoableAction) => {
      if (isApplyingRef.current) return;
      undoStackRef.current.push(action);
      redoStackRef.current = [];
      syncCounts();
    },
    [syncCounts]
  );

  const undo = useCallback(async () => {
    flushPending();
    if (undoStackRef.current.length === 0 || isApplyingRef.current) return;
    const action = undoStackRef.current.pop();
    if (!action) return;

    isApplyingRef.current = true;
    try {
      await action.undo();
      redoStackRef.current.push(action);
    } finally {
      isApplyingRef.current = false;
      syncCounts();
    }
  }, [syncCounts, flushPending]);

  const redo = useCallback(async () => {
    flushPending();
    if (redoStackRef.current.length === 0 || isApplyingRef.current) return;
    const action = redoStackRef.current.pop();
    if (!action) return;

    isApplyingRef.current = true;
    try {
      await action.redo();
      undoStackRef.current.push(action);
    } finally {
      isApplyingRef.current = false;
      syncCounts();
    }
  }, [syncCounts, flushPending]);

  const clearHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncCounts();
  }, [syncCounts]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.shiftKey || e.altKey) return;
      if (document.querySelector('[data-rp-modal="open"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        void undo();
      } else if (key === 'y') {
        e.preventDefault();
        void redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, undo, redo]);

  return {
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    isApplyingRef,
    pushAction,
    undo,
    redo,
    clearHistory,
    registerFlush,
    flushPending,
  };
}
