'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarcodeModal } from '@/components/modals/BarcodeModal';
import { formatNumber } from '@/lib/format';
import type { MemberDTO, VoucherDTO } from '@/models/types';

interface MemberRiwayatVoucherViewProps {
  member: MemberDTO;
  isActive?: boolean;
  onShowAlert: (title: string, msg: string) => void;
}

export function MemberRiwayatVoucherView({
  member,
  onShowAlert,
}: MemberRiwayatVoucherViewProps) {
  const [vouchers, setVouchers] = useState<VoucherDTO[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [barcodeTarget, setBarcodeTarget] = useState<VoucherDTO | null>(null);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const memId = member.idPelanggan.trim();
      const res = await fetch(
        `/api/vouchers?member=${encodeURIComponent(memId)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json()) as {
        vouchers?: VoucherDTO[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat riwayat voucher');
      }
      setVouchers(
        (data.vouchers ?? []).filter((v) => v.kodeVoucher.trim().length > 0)
      );
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [member.idPelanggan, onShowAlert]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const lower = search.trim().toLowerCase();
  const filtered = vouchers.filter((v) => {
    if (!lower) return true;
    const key = `${v.kodeVoucher} ${v.menu?.nama ?? ''}`.toLowerCase();
    return key.includes(lower);
  });

  return (
    <div className="flex flex-col gap-3 p-4 pb-6 sm:p-5 md:h-full">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            RIWAYAT PENUKARAN VOUCHER
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Daftar voucher yang telah Anda tukarkan
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode / menu hadiah..."
            className="rp-input min-w-0 flex-1 sm:w-[240px] sm:flex-none"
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

      {/* Desktop Header */}
      <div className="hidden grid-cols-[minmax(160px,210px)_1fr_160px_140px_125px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] md:grid">
        <span>Kode Voucher</span>
        <span>Menu Hadiah</span>
        <span className="text-center">Nilai Poin</span>
        <span className="text-center">Status Voucher</span>
        <span className="text-center">Barcode</span>
      </div>

      <div className="md:flex-1 md:overflow-y-auto md:rounded-xl md:border md:border-[#E3D4C1] md:bg-[#F6EFE6] md:p-2.5 md:dark:border-[#3A2C25] md:dark:bg-[#1B1512]">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E3D4C1] bg-white p-6 text-center text-[13px] text-[#7D6252] dark:border-[#3A2C25] dark:bg-[#241C18] dark:text-[#BFA999] md:border-0 md:bg-transparent md:dark:bg-transparent">
            Belum ada riwayat penukaran voucher untuk akun Anda
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 md:gap-2">
            {filtered.map((v) => {
              const nilaiPoin = v.menu ? Math.round(v.menu.harga) : 0;
              return (
                <React.Fragment key={v.kodeVoucher}>
                  {/* Mobile Card */}
                  <div className="flex flex-col gap-2.5 rounded-xl border border-[#E7DACA] bg-white p-3.5 shadow-sm dark:border-[#3D2F27] dark:bg-[#241C18] md:hidden">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-[15px] font-bold leading-snug text-[#2C1810] dark:text-[#FAF3EA]">
                          {v.menu?.nama ?? '-'}
                        </div>
                        <div className="mt-0.5 text-[12px] font-semibold text-[#7D6252] dark:text-[#BFA999]">
                          {formatNumber(nilaiPoin)} Poin
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          v.isUsed
                            ? 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
                            : 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                        }`}
                      >
                        {v.isUsed ? 'Sudah Dipakai' : 'Belum Dipakai'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#EADCCB] bg-[#FAF4EC] px-3 py-2 dark:border-[#3D2F27] dark:bg-[#2B221D]">
                      <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-[#7D6252] dark:text-[#BFA999]">
                        Kode Voucher
                      </span>
                      <div className="break-all text-[13.5px] font-bold tracking-tight text-[#4A2516] dark:text-[#F2E2D0]">
                        {v.kodeVoucher}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBarcodeTarget(v)}
                      className="min-h-[40px] w-full rounded-lg border border-[#F2C794] bg-[#FFF4E4] px-3 py-2 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#4C3420]"
                    >
                      Lihat Barcode
                    </button>
                  </div>

                  {/* Desktop Row */}
                  <div className="hidden rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] md:grid md:grid-cols-[minmax(160px,210px)_1fr_160px_140px_125px] md:items-stretch md:gap-2.5">
                    <div className="rp-readonly flex h-full items-center break-all text-xs">
                      {v.kodeVoucher}
                    </div>
                    <div className="rp-readonly flex h-full items-center break-words text-xs">
                      {v.menu?.nama ?? '-'}
                    </div>
                    <div className="rp-readonly flex h-full items-center justify-center text-center text-xs">
                      {formatNumber(nilaiPoin)} Poin
                    </div>
                    <div
                      className={`flex h-full items-center justify-center rounded-[7px] border px-2.5 py-1.5 text-center text-xs font-bold ${
                        v.isUsed
                          ? 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
                          : 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                      }`}
                    >
                      {v.isUsed ? 'Sudah Dipakai' : 'Belum Dipakai'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setBarcodeTarget(v)}
                      className="min-h-[40px] w-full rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2.5 py-1.5 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#4C3420]"
                    >
                      Lihat Barcode
                    </button>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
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
