'use client';

import React, { useEffect, useState } from 'react';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { Icon } from '@/components/ui/Icon';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { DaftarMenuCatalogView } from '@/components/views/DaftarMenuCatalogView';
import { KasirBuatMemberView } from '@/components/views/KasirBuatMemberView';
import { KasirTransaksiView } from '@/components/views/KasirTransaksiView';
import { MemberRiwayatVoucherView } from '@/components/views/MemberRiwayatVoucherView';
import { MemberTukarPoinView } from '@/components/views/MemberTukarPoinView';
import { PengelolaMenuView } from '@/components/views/PengelolaMenuView';
import { PengelolaPersonView } from '@/components/views/PengelolaPersonView';
import { PengelolaVoucherView } from '@/components/views/PengelolaVoucherView';
import { RiwayatStrukView } from '@/components/views/RiwayatStrukView';
import {
  notifyKasirTabActive,
  notifyKasirTabUnloading,
  subscribeKasirPingResponder,
} from '@/lib/customerDisplaySync';
import type { IconName } from '@/lib/format';
import type { MemberDTO, SessionState } from '@/models/types';

type TabId =
  | 'TUKAR_POIN'
  | 'RIWAYAT_VOUCHER'
  | 'RIWAYAT_MEMBER'
  | 'DAFTAR_MENU'
  | 'TRANSAKSI_KASIR'
  | 'RIWAYAT_STRUK'
  | 'BUAT_MEMBER'
  | 'KELOLA_MENU'
  | 'KELOLA_MEMBER'
  | 'KELOLA_KASIR'
  | 'KELOLA_VOUCHER'
  | 'KELOLA_TRANSAKSI';

interface NavTab {
  id: TabId;
  label: string;
  icon: IconName;
}

interface DashboardShellProps {
  session: SessionState;
  onUpdateMember: (updated: MemberDTO) => void;
  onSessionInvalidated?: () => void;
  onLogout: () => void;
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

export function DashboardShell({
  session,
  onUpdateMember,
  onSessionInvalidated,
  onLogout,
  onShowAlert,
  onOpenDialog,
}: DashboardShellProps) {
  const tabs: NavTab[] =
    session.role === 'MEMBER'
      ? [
          { id: 'TUKAR_POIN', label: 'Tukar Poin', icon: 'GIFT' },
          { id: 'RIWAYAT_VOUCHER', label: 'Riwayat Voucher', icon: 'TICKET' },
          { id: 'RIWAYAT_MEMBER', label: 'Riwayat Pesanan', icon: 'RECEIPT' },
          { id: 'DAFTAR_MENU', label: 'Daftar Menu', icon: 'PIZZA' },
        ]
      : session.role === 'KASIR'
      ? [
          { id: 'TRANSAKSI_KASIR', label: 'Transaksi Kasir', icon: 'RECEIPT' },
          { id: 'RIWAYAT_STRUK', label: 'Riwayat Struk', icon: 'RECEIPT' },
          { id: 'BUAT_MEMBER', label: 'Buat Member', icon: 'USER' },
          { id: 'DAFTAR_MENU', label: 'Daftar Menu', icon: 'PIZZA' },
        ]
      : [
          { id: 'KELOLA_MENU', label: 'Kelola Menu', icon: 'PIZZA' },
          { id: 'KELOLA_MEMBER', label: 'Kelola Member', icon: 'USER' },
          { id: 'KELOLA_KASIR', label: 'Kelola Kasir', icon: 'KEY' },
          { id: 'KELOLA_VOUCHER', label: 'Kelola Voucher', icon: 'TICKET' },
          { id: 'KELOLA_TRANSAKSI', label: 'Kelola Transaksi', icon: 'RECEIPT' },
        ];

  const [activeTab, setActiveTab] = useState<TabId | null>(null);

  useEffect(() => {
    setActiveTab(null);
  }, [session.role]);

  // Keep Kasir/Pengelola online status & heartbeat lease synced across load, idle & tab close
  useEffect(() => {
    const kasirUsername = session.kasir?.username;
    const sessionToken = session.kasir?.sessionToken;
    if (!kasirUsername) return;

    let disposed = false;
    const controller = new AbortController();
    const unloadSentRef = { current: false };
    const invalidatedRef = { current: false };

    const sendHeartbeat = () => {
      if (disposed || invalidatedRef.current) return;
      void fetch('/api/auth/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: kasirUsername,
          sessionToken,
          online: true,
        }),
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { ok?: boolean; active?: boolean } | null) => {
          if (!disposed && data && data.ok && data.active === false) {
            invalidatedRef.current = true;
            onSessionInvalidated?.();
          }
        })
        .catch(() => {});
    };

    sendHeartbeat();
    const reassertTimer = window.setTimeout(sendHeartbeat, 1500);
    const heartbeatInterval = window.setInterval(sendHeartbeat, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    const handleOnline = () => {
      sendHeartbeat();
    };

    const sendOfflineUnload = () => {
      if (unloadSentRef.current || invalidatedRef.current) return;
      unloadSentRef.current = true;
      const payload = JSON.stringify({
        username: kasirUsername,
        sessionToken,
        reason: 'unload',
      });
      let beaconSent = false;
      try {
        if (navigator.sendBeacon) {
          beaconSent = navigator.sendBeacon(
            '/api/auth/logout',
            new Blob([payload], { type: 'application/json' })
          );
        }
      } catch {
        beaconSent = false;
      }
      if (!beaconSent) {
        void fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    };

    const handlePageShow = () => {
      unloadSentRef.current = false;
      sendHeartbeat();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('beforeunload', sendOfflineUnload);
    window.addEventListener('pagehide', sendOfflineUnload);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(reassertTimer);
      window.clearInterval(heartbeatInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('beforeunload', sendOfflineUnload);
      window.removeEventListener('pagehide', sendOfflineUnload);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [session.kasir?.username, session.kasir?.sessionToken, onSessionInvalidated]);

  // Broadcast Kasir tab lifecycle & respond to Customer Display pings
  useEffect(() => {
    if (session.role !== 'KASIR') return;

    notifyKasirTabActive();
    const heartbeatInterval = window.setInterval(() => {
      notifyKasirTabActive();
    }, 1500);

    const unsubPing = subscribeKasirPingResponder(() => {
      notifyKasirTabActive();
    });

    const handleUnload = () => {
      notifyKasirTabUnloading();
    };

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(heartbeatInterval);
      unsubPing();
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [session.role]);

  const activeUserLabel =
    session.role === 'MEMBER'
      ? `Member: ${session.member?.nama ?? '-'}`
      : session.role === 'PENGELOLA'
      ? `Pengelola: ${session.kasir?.username ?? '-'}`
      : `Kasir: ${session.kasir?.username ?? '-'}`;

  const welcomeName =
    session.role === 'MEMBER'
      ? session.member?.nama?.trim() || 'Pengguna'
      : session.kasir?.username?.trim() || 'Pengguna';

  const welcomeDescription =
    session.role === 'MEMBER'
      ? 'Selamat datang di layanan loyalitas Rock Pizza. Silakan pilih menu di samping untuk menukar poin, melihat riwayat voucher, atau mengecek pesanan Anda.'
      : session.role === 'KASIR'
      ? 'Selamat datang kembali! Silakan pilih menu di samping untuk mulai mencatat transaksi pelanggan, memantau riwayat struk, atau mendaftarkan member baru.'
      : 'Selamat datang di panel manajemen Rock Pizza. Silakan pilih menu di samping untuk mengelola daftar menu, akun member, akun kasir, voucher, maupun transaksi.';

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FAF6F0] text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA] md:flex-row">
      {/* Compact Mobile Header Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-[#D9321F] to-[#B52212] px-3.5 py-2.5 text-white shadow-md dark:from-[#211410] dark:to-[#160D0A] md:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F7C644] bg-[#FFF8EE]">
            <img
              src="/logo.png"
              alt="Rock Pizza"
              className="h-6 w-6 object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold leading-tight">
              ROCK PIZZA
            </div>
            <div className="truncate text-[11px] font-semibold text-[#FDE3A7]">
              {activeUserLabel}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggleButton compact />
          <button
            type="button"
            onClick={onLogout}
            aria-label="Logout"
            title="Logout"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-[#3D160A] text-[#FFFDF9] transition hover:bg-[#290E06] dark:bg-[#D9321F] dark:hover:bg-[#B52616]"
          >
            <Icon name="LOGOUT" className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden h-full w-[232px] shrink-0 border-r border-[#961B0E] dark:border-[#3A2720] md:block">
        <div className="flex h-full flex-col gap-2.5 bg-gradient-to-b from-[#D9321F] to-[#B52212] p-4 dark:from-[#211410] dark:to-[#160D0A]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border-2 border-[#F7C644] bg-[#FFF8EE]">
              <img
                src="/logo.png"
                alt="Rock Pizza"
                className="h-[34px] w-[34px] object-contain"
              />
            </div>
            <div>
              <div className="text-lg font-bold leading-tight text-[#FFFDF9]">
                ROCK PIZZA
              </div>
              <div className="text-[10.5px] font-bold text-[#FDE3A7] dark:text-[#F7C644]">
                SELALU DI HATI
              </div>
            </div>
          </div>

          <hr className="border-[#FFF8EE]/30 dark:border-[#FDE3A7]/20" />

          <nav className="flex flex-col gap-2">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    isActive
                      ? 'w-full rounded-[9px] border border-[#E0A822] bg-[#F7C644] px-3.5 py-2.5 text-left text-[13px] font-bold text-[#3D160A] shadow-md transition dark:text-[#2B1107]'
                      : 'w-full rounded-[9px] border border-[#FFF8EE]/15 bg-[#4A1209]/25 px-3.5 py-2.5 text-left text-[13px] font-bold text-[#FFFDF9] transition hover:border-[#F7C644] hover:bg-[#F7C644]/25 dark:border-transparent dark:bg-[#FFF3E5]/5 dark:text-[#E6D5C3] dark:hover:border-[#F7C644]/40 dark:hover:bg-[#F7C644]/15 dark:hover:text-[#FFFDF9]'
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1" />

          <div className="rounded-[10px] border border-[#FFF8EE]/30 bg-[#4A1209]/25 px-3 py-2.5 dark:border-[#F7C644]/25 dark:bg-[#FFF3E5]/5">
            <div className="break-words text-[12.5px] font-bold text-[#FFFDF9]">
              {activeUserLabel}
            </div>
          </div>

          <ThemeToggleButton variant="sidebar" />

          <button
            type="button"
            onClick={onLogout}
            className="w-full rounded-lg bg-[#3D160A] px-3 py-2 text-[12.5px] font-bold text-[#FFFDF9] transition hover:bg-[#290E06] dark:bg-[#D9321F] dark:hover:bg-[#B52616]"
          >
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content (Cached views hidden with CSS so tab switches never wipe edits/cart/undo) */}
      <main
        data-rp-scroll-root="true"
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#FAF6F0] pt-1 dark:bg-[#16110F]"
      >
        {activeTab === null && (
          <div className="flex min-h-full items-center justify-center p-6">
            <div className="flex max-w-[560px] flex-col items-center gap-4 p-4 text-center sm:p-6">
              <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full border-[2.5px] border-[#F7C644] bg-[#FFF8EE] shadow-md">
                <img
                  src="/logo.png"
                  alt="Rock Pizza Logo"
                  className="h-[84px] w-[84px] object-contain"
                />
              </div>
              <span className="rounded-full border border-[#F2C794] bg-[#FFF4E4] px-3.5 py-1 text-[11.5px] font-bold text-[#A84A10] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]">
                {`ROCK PIZZA  •  ${session.role}`}
              </span>
              <h1 className="text-[24px] font-bold text-[#2C1810] dark:text-[#FAF3EA] sm:text-[26px]">
                {`Selamat Datang, ${welcomeName}!`}
              </h1>
              <hr className="w-[200px] border-[#E7DAC9] dark:border-[#3D2F27]" />
              <p className="max-w-[460px] text-[14px] leading-relaxed text-[#5C4334] dark:text-[#C9B4A4]">
                {welcomeDescription}
              </p>
              <div className="hidden items-center gap-2 rounded-full border border-[#DFCEB8] bg-[#EFE5D8] px-4 py-2 text-[12px] font-bold text-[#5C3D2E] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#E3D3C3] md:inline-flex">
                <Icon name="ARROW_BACK" className="h-4 w-4" />
                <span>Pilih menu pada panel sebelah kiri untuk memulai</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#DFCEB8] bg-[#EFE5D8] px-4 py-2 text-[12px] font-bold text-[#5C3D2E] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#E3D3C3] md:hidden">
                <span>Pilih menu pada navigasi di bawah untuk memulai</span>
              </div>
            </div>
          </div>
        )}

        {session.role === 'MEMBER' && session.member && (
          <>
            <div className={activeTab === 'TUKAR_POIN' ? 'min-h-full' : 'hidden'}>
              <MemberTukarPoinView
                member={session.member}
                isActive={activeTab === 'TUKAR_POIN'}
                onMemberUpdated={onUpdateMember}
                onShowAlert={onShowAlert}
              />
            </div>
            <div
              className={
                activeTab === 'RIWAYAT_VOUCHER' ? 'block md:h-full' : 'hidden'
              }
            >
              <MemberRiwayatVoucherView
                member={session.member}
                isActive={activeTab === 'RIWAYAT_VOUCHER'}
                onShowAlert={onShowAlert}
              />
            </div>
            <div
              className={
                activeTab === 'RIWAYAT_MEMBER' ? 'block lg:h-full' : 'hidden'
              }
            >
              <RiwayatStrukView
                mode="RIWAYAT_MEMBER"
                isActive={activeTab === 'RIWAYAT_MEMBER'}
                activeMember={session.member}
                activeKasir={null}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div
              className={
                activeTab === 'DAFTAR_MENU' ? 'block lg:h-full' : 'hidden'
              }
            >
              <DaftarMenuCatalogView
                isActive={activeTab === 'DAFTAR_MENU'}
                onShowAlert={onShowAlert}
              />
            </div>
          </>
        )}

        {session.role === 'KASIR' && session.kasir && (
          <>
            <div
              className={
                activeTab === 'TRANSAKSI_KASIR' ? 'block lg:h-full' : 'hidden'
              }
            >
              <KasirTransaksiView
                kasir={session.kasir}
                isActive={activeTab === 'TRANSAKSI_KASIR'}
                onShowAlert={onShowAlert}
              />
            </div>
            <div
              className={
                activeTab === 'RIWAYAT_STRUK' ? 'block lg:h-full' : 'hidden'
              }
            >
              <RiwayatStrukView
                mode="RIWAYAT"
                isActive={activeTab === 'RIWAYAT_STRUK'}
                activeMember={null}
                activeKasir={session.kasir}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div className={activeTab === 'BUAT_MEMBER' ? 'min-h-full' : 'hidden'}>
              <KasirBuatMemberView
                isActive={activeTab === 'BUAT_MEMBER'}
                onShowAlert={onShowAlert}
              />
            </div>
            <div
              className={
                activeTab === 'DAFTAR_MENU' ? 'block lg:h-full' : 'hidden'
              }
            >
              <DaftarMenuCatalogView
                isActive={activeTab === 'DAFTAR_MENU'}
                onShowAlert={onShowAlert}
              />
            </div>
          </>
        )}

        {session.role === 'PENGELOLA' && (
          <>
            <div
              className={
                activeTab === 'KELOLA_MENU' ? 'block lg:h-full' : 'hidden'
              }
            >
              <PengelolaMenuView
                isActive={activeTab === 'KELOLA_MENU'}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div
              className={
                activeTab === 'KELOLA_MEMBER' ? 'block md:h-full' : 'hidden'
              }
            >
              <PengelolaPersonView
                key="kelola-member"
                isKasirMode={false}
                isActive={activeTab === 'KELOLA_MEMBER'}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div
              className={
                activeTab === 'KELOLA_KASIR' ? 'block md:h-full' : 'hidden'
              }
            >
              <PengelolaPersonView
                key="kelola-kasir"
                isKasirMode={true}
                isActive={activeTab === 'KELOLA_KASIR'}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div
              className={
                activeTab === 'KELOLA_VOUCHER' ? 'block md:h-full' : 'hidden'
              }
            >
              <PengelolaVoucherView
                isActive={activeTab === 'KELOLA_VOUCHER'}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
            <div
              className={
                activeTab === 'KELOLA_TRANSAKSI' ? 'block lg:h-full' : 'hidden'
              }
            >
              <RiwayatStrukView
                mode="KELOLA_TRANSAKSI"
                isActive={activeTab === 'KELOLA_TRANSAKSI'}
                activeMember={null}
                activeKasir={session.kasir}
                onShowAlert={onShowAlert}
                onOpenDialog={onOpenDialog}
              />
            </div>
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi utama"
        style={{
          gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
        }}
        className="z-30 grid shrink-0 border-t border-[#E4D6C4] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(61,22,10,0.05)] dark:border-[#3D2F27] dark:bg-[#211A16] md:hidden"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center transition ${
                isActive
                  ? 'text-[#D9321F] dark:text-[#F7C644]'
                  : 'text-[#755B4C] hover:text-[#2C1810] dark:text-[#BFA999] dark:hover:text-[#FAF3EA]'
              }`}
            >
              <Icon name={tab.icon} className="h-5 w-5" />
              <span
                className={`line-clamp-1 max-w-full text-[10px] leading-tight ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
