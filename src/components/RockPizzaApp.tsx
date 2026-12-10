'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { LoginView } from '@/components/auth/LoginView';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { DialogModal, type DialogConfig } from '@/components/ui/DialogModal';
import { useIsMobilePhone } from '@/hooks/useIsMobilePhone';
import {
  closeCustomerDisplayWindow,
  openCustomerDisplayWindow,
} from '@/lib/customerDisplaySync';
import { clearQueue as clearVoiceQueue } from '@/lib/voiceService';
import type { MemberDTO, SessionState } from '@/models/types';

const SESSION_STORAGE_KEY = 'rockpizza_active_session';

interface RockPizzaAppProps {
  initialIsMobilePhone: boolean;
}

export function RockPizzaApp({ initialIsMobilePhone }: RockPizzaAppProps) {
  const isMobilePhone = useIsMobilePhone(initialIsMobilePhone);
  const [session, setSession] = useState<SessionState | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SessionState;
        if (parsed && parsed.role) {
          if (isMobilePhone && parsed.role !== 'MEMBER') {
            window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
            setSession(null);
          } else {
            setSession(parsed);
          }
        }
      }
    } catch {
      // ignore session storage errors
    } finally {
      setHydrated(true);
    }
  }, [isMobilePhone]);

  useEffect(() => {
    if (!session) {
      document.title = 'Login - Aplikasi Rock Pizza';
    } else {
      document.title = `Aplikasi Rock Pizza - ${session.role}`;
    }
  }, [session]);

  const persistSession = (next: SessionState | null) => {
    setSession(next);
    try {
      if (next) {
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleLoginSuccess = (next: SessionState) => {
    if (isMobilePhone && next.role !== 'MEMBER') {
      return;
    }
    persistSession(next);
    if (next.role === 'KASIR') {
      try {
        openCustomerDisplayWindow();
      } catch {
        // ignore if browser blocks pop-up; button remains in Kasir UI
      }
    }
  };

  const handleUpdateMember = useCallback((updated: MemberDTO) => {
    setSession((prev) => {
      if (!prev || prev.role !== 'MEMBER') return prev;
      const next: SessionState = { ...prev, member: updated };
      try {
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleLogout = async () => {
    clearVoiceQueue();
    if (session?.role === 'KASIR') {
      closeCustomerDisplayWindow({ resetState: true });
    }
    const kasirUsername = session?.kasir?.username;
    if (kasirUsername) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: kasirUsername }),
      }).catch(() => {});
    }
    persistSession(null);
  };

  const showAlert = useCallback((title: string, msg: string) => {
    setDialog({
      mode: 'ALERT',
      title,
      badgeText: msg,
    });
  }, []);

  const openDialog = useCallback((config: DialogConfig) => {
    setDialog(config);
  }, []);

  if (!hydrated && isMobilePhone && session && session.role !== 'MEMBER') {
    return null;
  }

  return (
    <>
      {!session ? (
        <LoginView
          isMobilePhone={isMobilePhone}
          onLoginSuccess={handleLoginSuccess}
        />
      ) : (
        <DashboardShell
          session={session}
          onUpdateMember={handleUpdateMember}
          onLogout={() => void handleLogout()}
          onShowAlert={showAlert}
          onOpenDialog={openDialog}
        />
      )}

      <DialogModal dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
