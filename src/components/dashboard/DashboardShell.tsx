'use client';

import React, { useEffect, useState } from 'react';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { DaftarMenuCatalogView } from '@/components/views/DaftarMenuCatalogView';
import { KasirBuatMemberView } from '@/components/views/KasirBuatMemberView';
import { KasirTransaksiView } from '@/components/views/KasirTransaksiView';
import { MemberRiwayatVoucherView } from '@/components/views/MemberRiwayatVoucherView';
import { MemberTukarPoinView } from '@/components/views/MemberTukarPoinView';
import { PengelolaMenuView } from '@/components/views/PengelolaMenuView';
import { PengelolaPersonView } from '@/components/views/PengelolaPersonView';
import { PengelolaVoucherView } from '@/components/views/PengelolaVoucherView';
import { RiwayatStrukView } from '@/components/views/RiwayatStrukView';
import { useTheme } from '@/context/ThemeContext';
import {
  notifyKasirTabActive,
  notifyKasirTabUnloading,
  openCustomerDisplayWindow,
  subscribeKasirPingResponder,
} from '@/lib/customerDisplaySync';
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
}

interface DashboardShellProps {
  session: SessionState;
  onUpdateMember: (updated: MemberDTO) => void;
  onLogout: () => void;
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

export function DashboardShell({
  session,
  onUpdateMember,
  onLogout,
  onShowAlert,
  onOpenDialog,
}: DashboardShellProps) {
  const { buttonText, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tabs: NavTab[] =
    session.role === 'MEMBER'
      ? [
          { id: 'TUKAR_POIN', label: 'Tukar Poin' },
          { id: 'RIWAYAT_VOUCHER', label: 'Riwayat Voucher' },
          { id: 'RIWAYAT_MEMBER', label: 'Riwayat Pesanan' },
          { id: 'DAFTAR_MENU', label: 'Daftar Menu' },
        ]
      : session.role === 'KASIR'
      ? [
          { id: 'TRANSAKSI_KASIR', label: 'Transaksi Kasir' },
          { id: 'RIWAYAT_STRUK', label: 'Riwayat Struk' },
          { id: 'BUAT_MEMBER', label: 'Buat Member' },
          { id: 'DAFTAR_MENU', label: 'Daftar Menu' },
        ]
      : [
          { id: 'KELOLA_MENU', label: 'Kelola Menu' },
          { id: 'KELOLA_MEMBER', label: 'Kelola Member' },
          { id: 'KELOLA_KASIR', label: 'Kelola Kasir' },
          { id: 'KELOLA_VOUCHER', label: 'Kelola Voucher' },
          { id: 'KELOLA_TRANSAKSI', label: 'Kelola Transaksi' },
        ];

  const defaultTab: TabId =
    session.role === 'MEMBER'
      ? 'TUKAR_POIN'
      : session.role === 'KASIR'
      ? 'TRANSAKSI_KASIR'
      : 'KELOLA_MENU';

  const [activeTab, setActiveTab] = useState<TabId>(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Keep Kasir online status accurate across page load & tab close
  useEffect(() => {
    const kasirUsername = session.kasir?.username;
    if (!kasirUsername) return;

    void fetch('/api/auth/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: kasirUsername, online: true }),
    }).catch(() => {});

    const sendOfflineBeacon = () => {
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(
            '/api/auth/logout',
            JSON.stringify({ username: kasirUsername })
          );
        }
      } catch {
        // ignore beacon errors
      }
    };

    window.addEventListener('pagehide', sendOfflineBeacon);
    return () => {
      window.removeEventListener('pagehide', sendOfflineBeacon);
    };
  }, [session.kasir?.username]);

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

  const openCustomerDisplay = () => {
    openCustomerDisplayWindow();
  };

  const activeUserLabel =
    session.role === 'MEMBER'
      ? `Member: ${session.member?.nama ?? '-'}`
      : session.role === 'PENGELOLA'
      ? `Pengelola: ${session.kasir?.username ?? '-'}`
      : `Kasir: ${session.kasir?.username ?? '-'}`;

  const renderSidebarContent = () => (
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
              onClick={() => {
                setActiveTab(tab.id);
                setMobileMenuOpen(false);
              }}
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

        {session.role === 'KASIR' && (
          <button
            type="button"
            onClick={openCustomerDisplay}
            className="mt-1 w-full rounded-[9px] border border-[#FDE3A7]/40 bg-[#4A1209]/35 px-3.5 py-2 text-left text-xs font-bold text-[#FDE3A7] transition hover:border-[#F7C644] hover:bg-[#F7C644]/20"
          >
            🖥 Layar Pelanggan
          </button>
        )}
      </nav>

      <div className="flex-1" />

      <div className="rounded-[10px] border border-[#FFF8EE]/30 bg-[#4A1209]/25 px-3 py-2.5 dark:border-[#F7C644]/25 dark:bg-[#FFF3E5]/5">
        <div className="break-words text-[12.5px] font-bold text-[#FFFDF9]">
          {activeUserLabel}
        </div>
      </div>

      <button
        type="button"
        onClick={toggleTheme}
        className="w-full rounded-lg border border-[#F7C644]/50 bg-[#4A1209]/30 px-3 py-2 text-xs font-bold text-[#FFF4D6] transition hover:bg-[#F7C644]/25 hover:text-[#FFFDF9] dark:border-[#F7C644]/35 dark:bg-[#FFF8EE]/10 dark:text-[#FDE3A7]"
      >
        {buttonText}
      </button>

      <button
        type="button"
        onClick={onLogout}
        className="w-full rounded-lg bg-[#3D160A] px-3 py-2 text-[12.5px] font-bold text-[#FFFDF9] transition hover:bg-[#290E06] dark:bg-[#D9321F] dark:hover:bg-[#B52616]"
      >
        Logout
      </button>
    </div>
  );

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#FAF6F0] text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA] md:flex-row">
      {/* Mobile Header Bar */}
      <header className="flex items-center justify-between bg-gradient-to-r from-[#D9321F] to-[#B52212] px-4 py-3 text-white shadow-md dark:from-[#211410] dark:to-[#160D0A] md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F7C644] bg-[#FFF8EE]">
            <img
              src="/logo.png"
              alt="Rock Pizza"
              className="h-6 w-6 object-contain"
            />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">ROCK PIZZA</div>
            <div className="text-[10px] font-semibold text-[#FDE3A7]">
              {activeUserLabel}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-full border border-[#F7C644]/50 bg-[#4A1209]/40 px-2.5 py-1 text-[11px] font-bold text-[#FFF4D6]"
          >
            {buttonText}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="rounded-lg border border-white/25 bg-black/20 px-3 py-1.5 text-xs font-bold"
          >
            {mobileMenuOpen ? '✕' : '☰ Menu'}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="h-full w-[250px] shrink-0 shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden h-full w-[232px] shrink-0 border-r border-[#961B0E] dark:border-[#3A2720] md:block">
        {renderSidebarContent()}
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-[#FAF6F0] pt-1 dark:bg-[#16110F]">
        {activeTab === 'TUKAR_POIN' && session.member && (
          <MemberTukarPoinView
            member={session.member}
            onMemberUpdated={onUpdateMember}
            onShowAlert={onShowAlert}
          />
        )}
        {activeTab === 'RIWAYAT_VOUCHER' && session.member && (
          <MemberRiwayatVoucherView
            member={session.member}
            onShowAlert={onShowAlert}
          />
        )}
        {activeTab === 'RIWAYAT_MEMBER' && (
          <RiwayatStrukView
            mode="RIWAYAT_MEMBER"
            activeMember={session.member}
            activeKasir={null}
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'DAFTAR_MENU' && (
          <DaftarMenuCatalogView onShowAlert={onShowAlert} />
        )}
        {activeTab === 'TRANSAKSI_KASIR' && session.kasir && (
          <KasirTransaksiView
            kasir={session.kasir}
            onOpenCustomerDisplay={openCustomerDisplay}
            onShowAlert={onShowAlert}
          />
        )}
        {activeTab === 'RIWAYAT_STRUK' && (
          <RiwayatStrukView
            mode="RIWAYAT"
            activeMember={null}
            activeKasir={session.kasir}
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'BUAT_MEMBER' && (
          <KasirBuatMemberView onShowAlert={onShowAlert} />
        )}
        {activeTab === 'KELOLA_MENU' && (
          <PengelolaMenuView
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'KELOLA_MEMBER' && (
          <PengelolaPersonView
            isKasirMode={false}
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'KELOLA_KASIR' && (
          <PengelolaPersonView
            isKasirMode={true}
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'KELOLA_VOUCHER' && (
          <PengelolaVoucherView
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
        {activeTab === 'KELOLA_TRANSAKSI' && (
          <RiwayatStrukView
            mode="KELOLA_TRANSAKSI"
            activeMember={null}
            activeKasir={session.kasir}
            onShowAlert={onShowAlert}
            onOpenDialog={onOpenDialog}
          />
        )}
      </main>
    </div>
  );
}
