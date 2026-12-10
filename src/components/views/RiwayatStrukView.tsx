'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ReceiptModal } from '@/components/modals/ReceiptModal';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { Icon } from '@/components/ui/Icon';
import { UndoRedoBar } from '@/components/ui/UndoRedoBar';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { formatRupiah } from '@/lib/format';
import {
  batalkanAntrean,
  enqueueStrukCall,
  subscribeVoiceQueue,
  warmUpVoice,
  type VoiceQueueState,
} from '@/lib/voiceService';
import type {
  KasirDTO,
  MemberDTO,
  RecordBackupDTO,
  StrukDTO,
} from '@/models/types';

export type RiwayatViewMode = 'RIWAYAT' | 'RIWAYAT_MEMBER' | 'KELOLA_TRANSAKSI';

interface RiwayatStrukViewProps {
  mode: RiwayatViewMode;
  isActive?: boolean;
  activeMember: MemberDTO | null;
  activeKasir: KasirDTO | null;
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

export function RiwayatStrukView({
  mode,
  isActive = true,
  activeMember,
  activeKasir,
  onShowAlert,
  onOpenDialog,
}: RiwayatStrukViewProps) {
  const isPengelola = mode === 'KELOLA_TRANSAKSI';
  const isMember = mode === 'RIWAYAT_MEMBER';

  const [strukList, setStrukList] = useState<StrukDTO[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceQueueState>({
    activeId: null,
    queue: [],
  });
  const [receiptTarget, setReceiptTarget] = useState<StrukDTO | null>(null);

  const undoMgr = useUndoRedo(isPengelola && Boolean(isActive));

  useEffect(() => {
    if (isPengelola || isMember) return;
    return subscribeVoiceQueue(setVoiceState);
  }, [isMember, isPengelola]);

  useEffect(() => {
    if (!isPengelola && !isMember && isActive) {
      warmUpVoice();
    }
  }, [isActive, isMember, isPengelola]);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      let url = '/api/struk';
      if (isMember) {
        const memId = activeMember?.idPelanggan?.trim() ?? '';
        if (!memId) {
          setStrukList([]);
          return;
        }
        url = `/api/struk?member=${encodeURIComponent(memId)}`;
      } else if (!isPengelola) {
        const kasirName = activeKasir?.username?.trim() ?? '';
        url = `/api/struk?kasir=${encodeURIComponent(kasirName)}`;
      }

      const res = await fetch(url, { cache: 'no-store' });
      const data = (await res.json()) as {
        strukList?: StrukDTO[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat riwayat struk');
      setStrukList(data.strukList ?? []);
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [
    activeKasir?.username,
    activeMember?.idPelanggan,
    isMember,
    isPengelola,
    onShowAlert,
  ]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleToggleSudahDiambil = async (struk: StrukDTO, checked: boolean) => {
    if (checked) {
      batalkanAntrean(struk.idTransaksi);
    }
    setStrukList((prev) =>
      prev.map((s) =>
        s.idTransaksi === struk.idTransaksi
          ? { ...s, sudahDiambil: checked }
          : s
      )
    );
    try {
      await fetch('/api/struk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idTransaksi: struk.idTransaksi,
          sudahDiambil: checked,
        }),
      });
    } catch {
      // ignore transient error
    }
  };

  const executeDeleteStruk = async (struk: StrukDTO) => {
    try {
      const res = await fetch(
        `/api/struk?id=${encodeURIComponent(struk.idTransaksi)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json()) as {
        deleted?: boolean;
        backup?: RecordBackupDTO | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus transaksi');

      await refreshData();

      if (data.backup && data.backup.existedInDb) {
        const backup = data.backup;
        undoMgr.pushAction({
          undo: async () => {
            await fetch('/api/undo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'RESTORE', backup }),
            });
            await refreshData();
          },
          redo: async () => {
            await fetch('/api/undo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'DELETE', backup }),
            });
            await refreshData();
          },
        });
      }
    } catch (err) {
      onShowAlert(
        'Gagal Menghapus Transaksi',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleDeleteRequest = (struk: StrukDTO) => {
    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Riwayat Transaksi?',
      badgeIcon: 'RECEIPT',
      badgeText: `${struk.idTransaksi}  •  ${struk.formattedPelanggan} (${formatRupiah(
        struk.totalHarga
      )})`,
      messageText: 'Apakah Anda yakin ingin menghapus transaksi tersebut?',
      onConfirm: () => {
        void executeDeleteStruk(struk);
      },
    });
  };

  const lower = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return strukList.filter((s) => {
      if (!lower) return true;
      const key = `${s.idTransaksi} ${s.waktu} ${
        isMember ? '' : s.usernameKasir
      } ${s.formattedPelanggan} ${s.ringkasanPesanan}`.toLowerCase();
      return key.includes(lower);
    });
  }, [isMember, lower, strukList]);

  const groupedByKasir = useMemo(() => {
    if (!isPengelola) return [];
    const map = new Map<string, StrukDTO[]>();
    for (const s of filtered) {
      const kName = s.usernameKasir?.trim() || 'Lainnya';
      const arr = map.get(kName) ?? [];
      arr.push(s);
      map.set(kName, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
  }, [filtered, isPengelola]);

  const headerTitle = isPengelola
    ? 'KELOLA TRANSAKSI KASIR'
    : isMember
    ? 'RIWAYAT PESANAN SAYA'
    : 'RIWAYAT TRANSAKSI';

  const headerSubtitle = isPengelola
    ? 'Daftar seluruh transaksi dari masing-masing kasir'
    : isMember
    ? 'Daftar seluruh riwayat pesanan Anda sebagai member'
    : 'Daftar transaksi yang Anda layani';

  const formatBullets = (raw: string) => {
    if (!raw || raw === '-') return '-';
    const formatted = raw.replace(/, /g, '\n• ');
    return formatted.startsWith('• ') ? formatted : `• ${formatted}`;
  };

  const renderRow = (s: StrukDTO) => {
    const bullets = formatBullets(s.ringkasanPesanan);
    const isCalling = voiceState.activeId === s.idTransaksi;
    const queuePos = voiceState.queue.indexOf(s.idTransaksi) + 1;

    if (isMember) {
      return (
        <React.Fragment key={s.idTransaksi}>
          {/* Mobile Card */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-[#E7DACA] bg-white p-3.5 shadow-sm dark:border-[#3D2F27] dark:bg-[#241C18] lg:hidden">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold tracking-tight text-[#2C1810] dark:text-[#FAF3EA]">
                  {s.idTransaksi}
                </div>
                <div className="mt-0.5 text-[11.5px] text-[#7D6252] dark:text-[#BFA999]">
                  {s.waktu}
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  s.sudahDiambil
                    ? 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                    : 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
                }`}
              >
                {s.sudahDiambil ? 'Sudah Diambil' : 'Belum Diambil'}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-y border-[#EFE5D8] py-2 dark:border-[#352922]">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-[#7D6252] dark:text-[#BFA999]">
                  Pelanggan &amp; Meja
                </span>
                <span className="block truncate text-[13px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
                  {s.formattedPelanggan}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-[#7D6252] dark:text-[#BFA999]">
                  Total Bayar
                </span>
                <span className="block text-[14px] font-extrabold text-[#2E7326] dark:text-[#7FE075]">
                  {formatRupiah(s.totalHarga)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-[#EADCCB] bg-[#FAF4EC] px-3 py-2 dark:border-[#3D2F27] dark:bg-[#2B221D]">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#7D6252] dark:text-[#BFA999]">
                Rincian Pesanan
              </span>
              <div className="whitespace-pre-line break-words text-[12.5px] font-semibold leading-relaxed text-[#4A2516] dark:text-[#F2E2D0]">
                {bullets}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReceiptTarget(s)}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F2C794] bg-[#FFF4E4] px-3 py-2 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
            >
              <Icon name="PRINTER" className="h-3.5 w-3.5" />
              <span>Lihat &amp; Cetak</span>
            </button>
          </div>

          {/* Desktop Row */}
          <div className="hidden rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] lg:grid lg:grid-cols-[165px_140px_155px_120px_1fr_120px_125px] lg:items-stretch lg:gap-2.5">
            <div className="rp-readonly flex h-full items-center break-all text-xs">
              {s.idTransaksi}
            </div>
            <div className="rp-readonly flex h-full items-center justify-center text-center text-xs">
              {s.waktu}
            </div>
            <div className="rp-readonly flex h-full items-center break-words text-xs">
              {s.formattedPelanggan}
            </div>
            <div className="flex h-full items-center justify-center rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]">
              {formatRupiah(s.totalHarga)}
            </div>
            <div className="rp-readonly flex h-full items-center whitespace-pre-line break-words text-xs">
              {bullets}
            </div>
            <button
              type="button"
              onClick={() => setReceiptTarget(s)}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2.5 py-1.5 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
            >
              <Icon name="PRINTER" className="h-3.5 w-3.5" />
              <span>Lihat &amp; Cetak</span>
            </button>
            <div
              className={`flex min-h-[38px] items-center justify-center rounded-[7px] border px-2.5 py-1.5 text-center text-xs font-bold ${
                s.sudahDiambil
                  ? 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                  : 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
              }`}
            >
              {s.sudahDiambil ? 'Sudah Diambil' : 'Belum Diambil'}
            </div>
          </div>
        </React.Fragment>
      );
    }

    if (isPengelola) {
      return (
        <div
          key={s.idTransaksi}
          className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] lg:grid lg:grid-cols-[155px_135px_80px_150px_115px_1fr_115px_115px_55px] lg:items-stretch lg:gap-2.5"
        >
          <div className="rp-readonly flex items-center break-all text-xs">
            {s.idTransaksi}
          </div>
          <div className="rp-readonly flex items-center justify-center text-center text-xs">
            {s.waktu}
          </div>
          <div className="rp-readonly flex items-center justify-center break-words text-center text-xs">
            {s.usernameKasir}
          </div>
          <div className="rp-readonly flex items-center break-words text-xs">
            {s.formattedPelanggan}
          </div>
          <div className="flex items-center justify-center rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]">
            {formatRupiah(s.totalHarga)}
          </div>
          <div className="rp-readonly flex items-center whitespace-pre-line break-words text-xs">
            {bullets}
          </div>
          <button
            type="button"
            onClick={() => setReceiptTarget(s)}
            className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2 py-1.5 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
          >
            <Icon name="PRINTER" className="h-3.5 w-3.5" />
            <span>Lihat &amp; Cetak</span>
          </button>
          <div
            className={`flex items-center justify-center rounded-[7px] border px-2 py-1.5 text-center text-xs font-bold ${
              s.sudahDiambil
                ? 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                : 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
            }`}
          >
            {s.sudahDiambil ? 'Sudah Diambil' : 'Belum Diambil'}
          </div>
          <div className="flex items-center justify-end lg:justify-center">
            <button
              type="button"
              onClick={() => handleDeleteRequest(s)}
              aria-label="Hapus transaksi"
              className="group flex h-8 w-9 items-center justify-center rounded-lg border border-[#F5B7B1] bg-[#FDECEA] transition hover:border-[#D9321F] hover:bg-[#D9321F] dark:border-[#70332D] dark:bg-[#3E1E1B]"
            >
              <Icon
                name="TRASH"
                className="h-4 w-4 text-[#D9321F] group-hover:text-white"
              />
            </button>
          </div>
        </div>
      );
    }

    // Kasir RIWAYAT mode
    return (
      <div
        key={s.idTransaksi}
        className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] lg:grid lg:grid-cols-[155px_135px_80px_150px_115px_1fr_115px_120px_70px] lg:items-stretch lg:gap-2.5"
      >
        <div className="rp-readonly flex items-center break-all text-xs">
          {s.idTransaksi}
        </div>
        <div className="rp-readonly flex items-center justify-center text-center text-xs">
          {s.waktu}
        </div>
        <div className="rp-readonly flex items-center justify-center break-words text-center text-xs">
          {s.usernameKasir}
        </div>
        <div className="rp-readonly flex items-center break-words text-xs">
          {s.formattedPelanggan}
        </div>
        <div className="flex items-center justify-center rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]">
          {formatRupiah(s.totalHarga)}
        </div>
        <div className="rp-readonly flex items-center whitespace-pre-line break-words text-xs">
          {bullets}
        </div>
        <button
          type="button"
          onClick={() => setReceiptTarget(s)}
          className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2 py-1.5 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
        >
          <Icon name="PRINTER" className="h-3.5 w-3.5" />
          <span>Lihat &amp; Cetak</span>
        </button>
        <button
          type="button"
          disabled={s.sudahDiambil}
          onClick={() => enqueueStrukCall(s)}
          className={`inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[7px] border px-2 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
            isCalling
              ? 'cursor-wait border-[#A82012] bg-[#D9321F] text-white'
              : queuePos > 0
              ? 'border-[#E08236] bg-[#FFF4E4] text-[#C46818] dark:border-[#C46B22] dark:bg-[#382719] dark:text-[#F5A65B]'
              : 'border-[#F2C96B] bg-[#FFF4D6] text-[#9A520B] hover:bg-[#FDE5A8] dark:border-[#735723] dark:bg-[#3B2D16] dark:text-[#F7C644] dark:hover:bg-[#4D3B1D]'
          }`}
        >
          <Icon name={queuePos > 0 ? 'QUEUE' : 'SPEAKER'} className="h-3.5 w-3.5" />
          <span>
            {isCalling
              ? 'Memanggil'
              : queuePos > 0
              ? `Antrean #${queuePos}`
              : 'Panggil'}
          </span>
        </button>
        <label className="flex cursor-pointer items-center justify-center gap-1.5 text-xs font-bold">
          <input
            type="checkbox"
            checked={s.sudahDiambil}
            onChange={(e) =>
              void handleToggleSudahDiambil(s, e.target.checked)
            }
            className="h-4 w-4 accent-[#D9321F]"
          />
          <span className="lg:hidden">Sudah Diambil</span>
        </label>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 p-4 pb-6 sm:p-5 lg:h-full">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            {headerTitle}
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            {headerSubtitle}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {isPengelola && (
            <UndoRedoBar
              canUndo={undoMgr.canUndo}
              canRedo={undoMgr.canRedo}
              onUndo={() => void undoMgr.undo()}
              onRedo={() => void undoMgr.redo()}
            />
          )}
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID transaksi / menu / meja..."
              className="rp-input min-w-0 flex-1 sm:w-[250px] sm:flex-none"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshData()}
              className="shrink-0 rounded-lg border border-[#D9C8B4] bg-white px-3.5 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Column Headers */}
      {isMember ? (
        <div className="hidden grid-cols-[165px_140px_155px_120px_1fr_120px_125px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] lg:grid">
          <span>ID Transaksi</span>
          <span className="text-center">Waktu</span>
          <span>Pelanggan &amp; Meja</span>
          <span className="text-center">Total Bayar</span>
          <span>Rincian Pesanan</span>
          <span className="text-center">Detail Struk</span>
          <span className="text-center">Status Pesanan</span>
        </div>
      ) : isPengelola ? (
        <div className="hidden grid-cols-[155px_135px_80px_150px_115px_1fr_115px_115px_55px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] lg:grid">
          <span>ID Transaksi</span>
          <span className="text-center">Waktu</span>
          <span className="text-center">Kasir</span>
          <span>Pelanggan &amp; Meja</span>
          <span className="text-center">Total Bayar</span>
          <span>Rincian Pesanan</span>
          <span className="text-center">Detail Struk</span>
          <span className="text-center">Status</span>
          <span className="text-center">Hapus</span>
        </div>
      ) : (
        <div className="hidden grid-cols-[155px_135px_80px_150px_115px_1fr_115px_120px_70px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] lg:grid">
          <span>ID Transaksi</span>
          <span className="text-center">Waktu</span>
          <span className="text-center">Kasir</span>
          <span>Pelanggan &amp; Meja</span>
          <span className="text-center">Total Bayar</span>
          <span>Rincian Pesanan</span>
          <span className="text-center">Detail Struk</span>
          <span className="text-center">Panggil</span>
          <span className="text-center">Diambil</span>
        </div>
      )}

      <div className="lg:flex-1 lg:overflow-y-auto lg:rounded-xl lg:border lg:border-[#E3D4C1] lg:bg-[#F6EFE6] lg:p-2.5 lg:dark:border-[#3A2C25] lg:dark:bg-[#1B1512]">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E3D4C1] bg-white p-6 text-center text-[13px] text-[#7D6252] dark:border-[#3A2C25] dark:bg-[#241C18] dark:text-[#BFA999] lg:border-0 lg:bg-transparent lg:dark:bg-transparent">
            {isPengelola
              ? 'Tidak ada data transaksi kasir yang ditemukan'
              : isMember
              ? 'Belum ada riwayat pesanan untuk akun member Anda'
              : 'Belum ada data riwayat struk transaksi untuk akun kasir Anda'}
          </div>
        ) : isPengelola ? (
          <div className="flex flex-col gap-3">
            {groupedByKasir.map(([kasirName, rows]) => {
              const totalOmzet = rows.reduce((acc, r) => acc + r.totalHarga, 0);
              return (
                <div key={kasirName} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-[#F2B8AD] bg-[#FDECE8] px-4 py-2 dark:border-[#6B3227] dark:bg-[#361C17]">
                    <div className="flex items-center gap-2">
                      <Icon
                        name="USER"
                        className="h-4 w-4 text-[#8C1D11] dark:text-[#FFB0A3]"
                      />
                      <span className="text-[13px] font-bold text-[#8C1D11] dark:text-[#FFB0A3]">
                        KASIR: {kasirName.toUpperCase()}
                      </span>
                      <span className="rounded-xl bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#B52616] dark:bg-[#241411] dark:text-[#F7C644]">
                        {rows.length} Transaksi
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#2E7326] dark:text-[#70D465]">
                      Total Transaksi Kasir: {formatRupiah(totalOmzet)}
                    </span>
                  </div>
                  {rows.map(renderRow)}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 lg:gap-2">
            {filtered.map(renderRow)}
          </div>
        )}
      </div>

      <ReceiptModal
        struk={receiptTarget}
        onClose={() => setReceiptTarget(null)}
      />
    </div>
  );
}
