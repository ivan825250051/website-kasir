'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarcodeModal } from '@/views/modals/BarcodeModal';
import { ComboSelect, type ComboOption } from '@/views/ui/ComboSelect';
import { formatNumber, formatRupiah } from '@/utils/format';
import type { MemberDTO, MenuDTO, VoucherDTO } from '@/models/types';

interface MemberTukarPoinViewProps {
  member: MemberDTO;
  isActive?: boolean;
  onMemberUpdated: (updated: MemberDTO) => void;
  onShowAlert: (title: string, msg: string) => void;
}

export function MemberTukarPoinView({
  member,
  onMemberUpdated,
  onShowAlert,
}: MemberTukarPoinViewProps) {
  const [availableMenus, setAvailableMenus] = useState<MenuDTO[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [barcodeTarget, setBarcodeTarget] = useState<VoucherDTO | null>(null);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const [menuRes, memberRes] = await Promise.all([
        fetch('/api/menus', { cache: 'no-store' }),
        fetch(
          `/api/members?id=${encodeURIComponent(member.idPelanggan)}`,
          { cache: 'no-store' }
        ),
      ]);
      const menuData = (await menuRes.json()) as {
        menus?: MenuDTO[];
        error?: string;
      };
      if (!menuRes.ok) {
        throw new Error(menuData.error || 'Gagal memuat daftar menu');
      }
      setAvailableMenus(
        (menuData.menus ?? []).filter((m) => m.statusTersedia)
      );

      if (memberRes.ok) {
        const memData = (await memberRes.json()) as {
          member?: MemberDTO | null;
        };
        if (memData.member) {
          onMemberUpdated(memData.member);
        }
      }
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [member.idPelanggan, onMemberUpdated, onShowAlert]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const menuOptions: ComboOption<MenuDTO>[] = useMemo(
    () => availableMenus.map((m) => ({ value: m.id, data: m })),
    [availableMenus]
  );

  const selectedMenu =
    availableMenus.find((m) => m.id === selectedMenuId) ?? null;
  const poinButuh = selectedMenu ? Math.round(selectedMenu.harga) : 0;
  const poinDimiliki = member.poin ?? 0;

  const handleTukarPoin = async () => {
    if (!selectedMenu) {
      onShowAlert(
        'Peringatan',
        'Silakan pilih menu yang ingin ditukar terlebih dahulu!'
      );
      return;
    }
    if (poinDimiliki < poinButuh) {
      onShowAlert(
        'Poin Tidak Cukup',
        `Poin aktif Anda (${formatNumber(
          poinDimiliki
        )} Poin) belum mencukupi untuk menukar ${
          selectedMenu.nama
        } (${formatNumber(poinButuh)} Poin)`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idPelanggan: member.idPelanggan,
          idMenu: selectedMenu.id,
        }),
      });
      const data = (await res.json()) as {
        voucher?: VoucherDTO;
        member?: MemberDTO;
        error?: string;
      };
      if (!res.ok || !data.voucher) {
        throw new Error(data.error || 'Gagal menukar poin');
      }

      if (data.member) {
        onMemberUpdated(data.member);
      }
      setSelectedMenuId('');
      setBarcodeTarget(data.voucher);
      await refreshData();
    } catch (err) {
      onShowAlert(
        'Gagal Menukar Poin',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 pb-7 sm:p-6 md:gap-4">
      <div>
        <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
          TUKAR POIN
        </h1>
        <p className="text-[13px] text-[#755B4C] dark:text-[#BFA999]">
          Tukar poin Anda dengan voucher
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:max-w-[772px] md:grid-cols-3 md:gap-4">
        <div className="rp-card col-span-2 flex flex-col justify-center gap-1 px-3.5 py-3 md:col-span-1 md:gap-1.5 md:p-4">
          <span className="text-[10px] font-bold text-[#7D6252] dark:text-[#BFA999] md:text-[11px]">
            ID &amp; NAMA MEMBER
          </span>
          <span className="break-words text-[15px] font-bold text-[#2C1810] dark:text-[#FAF3EA] md:text-base">
            {member.idPelanggan} - {member.nama}
          </span>
        </div>

        <div className="flex min-w-0 flex-col justify-center rounded-[14px] bg-gradient-to-br from-[#D9321F] to-[#9E1F11] px-3 py-3 shadow-[0_6px_16px_rgba(217,50,31,0.24)] md:p-4">
          <span className="block text-[10px] font-bold leading-tight text-[#FDE3A7] md:text-[11px]">
            POIN AKTIF ANDA
          </span>
          <span className="mt-1 block break-words text-[15px] font-bold leading-snug text-white sm:text-lg md:text-[22px]">
            {formatNumber(poinDimiliki)} Poin
          </span>
        </div>

        <div className="rp-card flex min-w-0 flex-col justify-center gap-1 px-3 py-3 md:gap-1.5 md:p-4">
          <span className="text-[10px] font-bold leading-tight text-[#7D6252] dark:text-[#BFA999] md:text-[11px]">
            TOTAL AKUMULASI POIN
          </span>
          <span className="break-words text-[15px] font-bold leading-snug text-[#2C1810] dark:text-[#FAF3EA] sm:text-lg md:text-lg">
            {formatNumber(member.akumulasiPoin)} Poin
          </span>
        </div>
      </div>

      <div className="rp-card flex max-w-[772px] flex-col gap-3.5 p-4 sm:p-6">
        <h2 className="text-[15px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
          Tukar Poin dengan Menu Pilihan
        </h2>
        <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[140px_1fr]">
          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Pilih Menu:
          </label>
          <ComboSelect
            options={menuOptions}
            value={selectedMenuId}
            onChange={setSelectedMenuId}
            placeholder="-- Pilih Menu untuk Ditukar --"
            listFormatter={(m) => {
              const p = Math.round(m.harga);
              return `${m.nama} — ${formatNumber(p)} Poin (${formatRupiah(p)})`;
            }}
            buttonFormatter={(m) => {
              const p = Math.round(m.harga);
              return `${m.nama} (${formatNumber(p)} Poin)`;
            }}
          />

          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Poin Dibutuhkan:
          </label>
          <input
            type="text"
            readOnly
            value={
              selectedMenu
                ? `${formatNumber(poinButuh)} Poin (Setara ${formatRupiah(
                    poinButuh
                  )})`
                : ''
            }
            placeholder="Otomatis sesuai harga menu (1 Poin = Rp 1)"
            className="rp-readonly w-full"
          />

          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Status Poin:
          </label>
          <div className="text-[12.5px] font-bold">
            {!selectedMenu ? (
              <span className="text-[#7D6252] dark:text-[#BFA999]">
                Silakan pilih menu terlebih dahulu
              </span>
            ) : poinDimiliki >= poinButuh ? (
              <span className="text-[#38802E] dark:text-[#70D465]">
                Poin mencukupi! Estimasi sisa poin Anda setelah ditukar:{' '}
                {formatNumber(poinDimiliki - poinButuh)} Poin
              </span>
            ) : (
              <span className="text-[#C92A18] dark:text-[#FF8274]">
                Poin belum cukup (Kurang{' '}
                {formatNumber(poinButuh - poinDimiliki)} Poin lagi)
              </span>
            )}
          </div>
        </div>

        <div className="mt-1 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleTukarPoin()}
            className="min-h-[42px] w-full rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] disabled:opacity-60 dark:bg-[#46993B] dark:hover:bg-[#398030] sm:w-auto"
          >
            Tukar Poin &amp; Tampilkan Barcode
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshData()}
            className="min-h-[42px] w-full rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] disabled:opacity-60 dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24] sm:w-auto"
          >
            Refresh Poin
          </button>
        </div>
      </div>

      <BarcodeModal
        isOpen={Boolean(barcodeTarget)}
        kodeVoucher={barcodeTarget?.kodeVoucher ?? ''}
        namaMenu={barcodeTarget?.menu?.nama ?? '-'}
        onClose={() => setBarcodeTarget(null)}
      />
    </div>
  );
}
