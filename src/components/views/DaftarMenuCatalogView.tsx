'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatRupiah } from '@/lib/format';
import type { MenuDTO } from '@/models/types';

interface DaftarMenuCatalogViewProps {
  onShowAlert: (title: string, msg: string) => void;
}

export function DaftarMenuCatalogView({
  onShowAlert,
}: DaftarMenuCatalogViewProps) {
  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/menus', { cache: 'no-store' });
      const data = (await res.json()) as {
        menus?: MenuDTO[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat daftar menu');
      }
      setMenus(data.menus ?? []);
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [onShowAlert]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const satuanNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of menus) {
      map.set(m.id.trim().toUpperCase(), m.nama);
    }
    return map;
  }, [menus]);

  const rows = useMemo(() => {
    return menus.map((menu) => {
      let infoSpesifik = '-';
      if (menu.tipe === 'Paket') {
        const parts = (menu.daftarMenu ?? '')
          .split(/[;,]/)
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean);
        if (parts.length > 0) {
          infoSpesifik = parts
            .map((code) => `• ${satuanNameMap.get(code) ?? code}`)
            .join('\n');
        }
      } else {
        infoSpesifik = menu.kategori || '-';
      }
      const searchKey =
        `${menu.tipe} ${menu.nama} ${menu.deskripsi} ${infoSpesifik}`.toLowerCase();
      return { menu, infoSpesifik, searchKey };
    });
  }, [menus, satuanNameMap]);

  const lower = search.trim().toLowerCase();
  const filtered = rows.filter(
    (r) => !lower || r.searchKey.includes(lower)
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            DAFTAR MENU RESTORAN
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Informasi lengkap rincian menu di Rock Pizza!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama menu / kategori..."
            className="rp-input w-full sm:w-[250px]"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshData()}
            className="rounded-lg border border-[#D9C8B4] bg-white px-3.5 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            {loading ? 'Memuat...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Desktop Table Header */}
      <div className="hidden grid-cols-[85px_minmax(150px,1.1fr)_120px_minmax(160px,1.2fr)_minmax(180px,1.4fr)_95px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-5 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] lg:grid">
        <span className="text-center">Tipe</span>
        <span>Nama Menu</span>
        <span className="text-center">Harga / Poin</span>
        <span>Deskripsi</span>
        <span>Kategori / Isi Paket</span>
        <span className="text-center">Status</span>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-[#7D6252] dark:text-[#BFA999]">
            Tidak ada menu yang ditemukan
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map(({ menu, infoSpesifik }) => (
              <div
                key={menu.id}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] lg:grid lg:grid-cols-[85px_minmax(150px,1.1fr)_120px_minmax(160px,1.2fr)_minmax(180px,1.4fr)_95px] lg:items-center lg:gap-2.5"
              >
                <div className="flex items-center justify-between gap-2 lg:contents">
                  <div className="rp-readonly text-center text-xs">
                    {menu.tipe}
                  </div>
                  <div className="rp-readonly flex-1 text-xs">
                    {menu.nama || '-'}
                  </div>
                  <div className="rp-readonly text-center text-xs">
                    {formatRupiah(menu.harga)}
                  </div>
                </div>
                <div className="rp-readonly text-xs">
                  {menu.deskripsi || '-'}
                </div>
                <div className="rp-readonly whitespace-pre-line text-xs">
                  {infoSpesifik}
                </div>
                <div
                  className={`rounded-[7px] border px-2.5 py-1.5 text-center text-xs font-bold ${
                    menu.statusTersedia
                      ? 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                      : 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
                  }`}
                >
                  {menu.statusTersedia ? 'Tersedia' : 'Habis'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
