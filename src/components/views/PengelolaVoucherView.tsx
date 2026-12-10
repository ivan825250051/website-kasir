'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarcodeModal } from '@/components/modals/BarcodeModal';
import { ComboSelect, type ComboOption } from '@/components/ui/ComboSelect';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { Icon } from '@/components/ui/Icon';
import { UndoRedoBar } from '@/components/ui/UndoRedoBar';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { formatMenuToString, formatRupiah } from '@/lib/format';
import type { MenuDTO, RecordBackupDTO, VoucherDTO } from '@/models/types';

interface EditableVoucherRow {
  rowKey: string;
  originalKode: string | null;
  originalMenuId: string | null;
  kodeVoucher: string;
  idMenu: string;
  isUsed: boolean;
}

interface PengelolaVoucherViewProps {
  isActive?: boolean;
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

function generateKodeVoucher(menuId: string): string {
  const rand4 = 1000 + Math.floor(Math.random() * 9000);
  return `VCR-${menuId}-${rand4}`.toUpperCase();
}

export function PengelolaVoucherView({
  isActive = true,
  onShowAlert,
  onOpenDialog,
}: PengelolaVoucherViewProps) {
  const [rows, setRows] = useState<EditableVoucherRow[]>([]);
  const [availableMenus, setAvailableMenus] = useState<MenuDTO[]>([]);
  const [allMenus, setAllMenus] = useState<MenuDTO[]>([]);
  const [search, setSearch] = useState('');
  const [statusText, setStatusText] = useState('');
  const [loading, setLoading] = useState(false);
  const [barcodeTarget, setBarcodeTarget] = useState<{
    kode: string;
    namaMenu: string;
  } | null>(null);

  const undoMgr = useUndoRedo(Boolean(isActive));
  const { pushAction, clearHistory } = undoMgr;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const refreshData = useCallback(async () => {
    setStatusText('');
    setLoading(true);
    try {
      const [menuRes, vcrRes] = await Promise.all([
        fetch('/api/menus', { cache: 'no-store' }),
        fetch('/api/vouchers', { cache: 'no-store' }),
      ]);
      const menuData = (await menuRes.json()) as {
        menus?: MenuDTO[];
        error?: string;
      };
      const vcrData = (await vcrRes.json()) as {
        vouchers?: VoucherDTO[];
        error?: string;
      };
      if (!menuRes.ok) throw new Error(menuData.error || 'Gagal memuat menu');
      if (!vcrRes.ok) throw new Error(vcrData.error || 'Gagal memuat voucher');

      const allM = menuData.menus ?? [];
      setAllMenus(allM);
      setAvailableMenus(allM.filter((m) => m.statusTersedia));

      const mapped: EditableVoucherRow[] = (vcrData.vouchers ?? []).map(
        (v, idx) => ({
          rowKey: `vcr-${v.kodeVoucher}-${idx}`,
          originalKode: v.kodeVoucher,
          originalMenuId: v.idMenu,
          kodeVoucher: v.kodeVoucher,
          idMenu: v.idMenu,
          isUsed: v.isUsed,
        })
      );
      setRows(mapped);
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

  const focusRowField = (rowKey: string, field: string) => {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-row-key="${rowKey}"][data-field="${field}"] button, [data-row-key="${rowKey}"][data-field="${field}"]`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }, 30);
  };

  const handleTambahBaris = () => {
    setStatusText('');
    setSearch('');
    const newRow: EditableVoucherRow = {
      rowKey: `vcr-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalKode: null,
      originalMenuId: null,
      kodeVoucher: generateKodeVoucher('NEW'),
      idMenu: '',
      isUsed: false,
    };
    setRows((prev) => [newRow, ...prev]);
    window.requestAnimationFrame(() => {
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = 0;
      }
      focusRowField(newRow.rowKey, 'idMenu');
    });
    pushAction({
      undo: () =>
        setRows((prev) => prev.filter((r) => r.rowKey !== newRow.rowKey)),
      redo: () =>
        setRows((prev) =>
          prev.some((r) => r.rowKey === newRow.rowKey) ? prev : [newRow, ...prev]
        ),
    });
  };

  const handleDeleteRow = (row: EditableVoucherRow) => {
    const matchedMenu = allMenus.find(
      (m) => m.id.toUpperCase() === row.idMenu.toUpperCase()
    );
    const menuLabel = matchedMenu ? formatMenuToString(matchedMenu) : row.idMenu;

    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Voucher Hadiah?',
      badgeIcon: 'TICKET',
      badgeText: `${row.kodeVoucher || '(Voucher Baru)'}${
        menuLabel ? `  •  ${menuLabel}` : ''
      }`,
      messageText: 'Apakah Anda yakin ingin menghapus voucher tersebut?',
      onConfirm: async () => {
        let backup: RecordBackupDTO | null = null;
        if (row.originalKode) {
          try {
            const res = await fetch(
              `/api/vouchers?kode=${encodeURIComponent(row.originalKode)}`,
              { method: 'DELETE' }
            );
            const data = (await res.json()) as {
              backup?: RecordBackupDTO | null;
              error?: string;
            };
            if (!res.ok) throw new Error(data.error || 'Gagal menghapus');
            backup = data.backup ?? null;
            setStatusText(`Voucher ${row.originalKode} berhasil dihapus`);
          } catch (err) {
            onShowAlert(
              'Gagal Menghapus',
              err instanceof Error ? err.message : String(err)
            );
            return;
          }
        }

        const idx = rowsRef.current.findIndex((r) => r.rowKey === row.rowKey);
        const snapshot = { ...row };
        setRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));

        pushAction({
          undo: async () => {
            if (backup && backup.existedInDb) {
              await fetch('/api/undo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'RESTORE', backup }),
              });
            }
            setRows((prev) => {
              if (prev.some((r) => r.rowKey === snapshot.rowKey)) return prev;
              const copy = [...prev];
              copy.splice(Math.max(0, Math.min(idx, copy.length)), 0, snapshot);
              return copy;
            });
          },
          redo: async () => {
            if (backup && backup.existedInDb) {
              await fetch('/api/undo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'DELETE', backup }),
              });
            }
            setRows((prev) => prev.filter((r) => r.rowKey !== snapshot.rowKey));
          },
        });
      },
    });
  };

  const handleUpdateAll = () => {
    setStatusText('');

    onOpenDialog({
      mode: 'UPDATE',
      title: 'Yakin update seluruh baris di database saat ini?',
      badgeIcon: 'WARNING',
      badgeText: 'Anda tidak dapat membatalkan perubahan ini dengan Undo',
      onConfirm: async () => {
        const current = rowsRef.current;

        for (const row of current) {
          if (!row.idMenu.trim()) {
            onOpenDialog({
              mode: 'ALERT',
              title: 'Data Belum Lengkap',
              badgeText: `Silakan pilih '-- Pilih Menu Hadiah --' pada voucher ${row.kodeVoucher}!`,
              onConfirm: () => focusRowField(row.rowKey, 'idMenu'),
              onCancel: () => focusRowField(row.rowKey, 'idMenu'),
            });
            return;
          }
        }

        try {
          const payloadRows = current.map((row) => ({
            originalKode: row.originalKode,
            originalMenuId: row.originalMenuId,
            kodeVoucher: row.kodeVoucher.trim(),
            idMenu: row.idMenu.trim(),
          }));

          const res = await fetch('/api/vouchers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: payloadRows }),
          });
          const data = (await res.json()) as {
            updatedCount?: number;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Gagal menyimpan voucher');

          clearHistory();
          const count = data.updatedCount ?? 0;
          if (count > 0) {
            await refreshData();
            setStatusText(
              `Perubahan berhasil disimpan (${count} baris diperbarui)!`
            );
          } else {
            setStatusText(
              'Tidak ada perubahan voucher yang perlu disimpan'
            );
          }
        } catch (err) {
          onShowAlert(
            'Gagal Menyimpan Voucher',
            err instanceof Error ? err.message : String(err)
          );
        }
      },
    });
  };

  const lower = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => {
    if (!lower) return true;
    const menu = allMenus.find(
      (m) => m.id.toUpperCase() === row.idMenu.toUpperCase()
    );
    const key = `${row.kodeVoucher} ${menu?.nama ?? ''} ${
      menu?.id ?? ''
    }`.toLowerCase();
    return key.includes(lower);
  });

  return (
    <div className="flex h-full flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            KELOLA VOUCHER
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Buat voucher sebagai hadiah untuk member
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <UndoRedoBar
            canUndo={undoMgr.canUndo}
            canRedo={undoMgr.canRedo}
            onUndo={() => void undoMgr.undo()}
            onRedo={() => void undoMgr.redo()}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode / menu hadiah..."
            className="rp-input min-w-0 flex-1 sm:w-[240px] sm:flex-none"
          />
          <button
            type="button"
            onClick={handleTambahBaris}
            className="shrink-0 rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
          >
            + Tambah Voucher
          </button>
        </div>
      </div>

      <div className="hidden grid-cols-[minmax(180px,210px)_1fr_130px_115px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] md:grid">
        <span>Kode Voucher</span>
        <span>Menu Hadiah</span>
        <span className="text-center">Sudah Dipakai</span>
        <span className="text-center">Barcode</span>
        <span className="text-center">Hapus</span>
      </div>

      <div
        ref={listContainerRef}
        className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]"
      >
        <div className="flex flex-col gap-2">
          {visibleRows.map((row) => {
            const matchedMenu = allMenus.find(
              (m) => m.id.toUpperCase() === row.idMenu.toUpperCase()
            );
            const inAvailable = availableMenus.some(
              (m) => m.id.toUpperCase() === row.idMenu.toUpperCase()
            );

            const menuComboOptions: ComboOption<MenuDTO>[] = [
              ...(!inAvailable && matchedMenu
                ? [{ value: matchedMenu.id, data: matchedMenu }]
                : []),
              ...availableMenus.map((m) => ({ value: m.id, data: m })),
            ];

            return (
              <div
                key={row.rowKey}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] md:grid md:grid-cols-[minmax(180px,210px)_1fr_130px_115px_50px] md:items-center md:gap-2.5"
              >
                <input
                  type="text"
                  readOnly
                  value={row.kodeVoucher}
                  className="rp-readonly w-full text-xs"
                />

                <div data-row-key={row.rowKey} data-field="idMenu" className="w-full">
                  <ComboSelect
                    options={menuComboOptions}
                    value={row.idMenu}
                    fallbackLabel={row.idMenu}
                    placeholder="-- Pilih Menu Hadiah --"
                    listFormatter={(m) =>
                      `${m.id} - ${m.nama} (${formatRupiah(m.harga)})`
                    }
                    buttonFormatter={(m) => `${m.id} - ${m.nama}`}
                    onChange={(nextMenuId) => {
                      const prevMenuId = row.idMenu;
                      const prevKode = row.kodeVoucher;
                      const nextKode =
                        !row.originalKode && nextMenuId
                          ? generateKodeVoucher(nextMenuId)
                          : row.kodeVoucher;

                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey
                            ? { ...r, idMenu: nextMenuId, kodeVoucher: nextKode }
                            : r
                        )
                      );

                      pushAction({
                        undo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? {
                                    ...r,
                                    idMenu: prevMenuId,
                                    kodeVoucher: prevKode,
                                  }
                                : r
                            )
                          ),
                        redo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? {
                                    ...r,
                                    idMenu: nextMenuId,
                                    kodeVoucher: nextKode,
                                  }
                                : r
                            )
                          ),
                      });
                    }}
                  />
                </div>

                <div
                  className={`rounded-[7px] border px-2.5 py-1.5 text-center text-xs font-bold ${
                    row.isUsed
                      ? 'border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                      : 'border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
                  }`}
                >
                  {row.isUsed ? 'Sudah' : 'Belum'}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!matchedMenu) {
                      onShowAlert(
                        'Pilih Menu Hadiah',
                        'Silakan pilih Menu Hadiah terlebih dahulu sebelum membuka barcode!'
                      );
                      return;
                    }
                    setBarcodeTarget({
                      kode: row.kodeVoucher,
                      namaMenu: matchedMenu.nama,
                    });
                  }}
                  className="w-full rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2.5 py-1.5 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
                >
                  Lihat Barcode
                </button>

                <div className="flex justify-end md:justify-center">
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(row)}
                    aria-label="Hapus voucher"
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
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[12.5px] font-bold text-[#38802E] dark:text-[#70D465]">
          {statusText}
        </span>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshData()}
            className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleUpdateAll}
            className="rounded-lg bg-[#F7C644] px-5 py-2 text-xs font-bold text-[#3D160A] transition hover:bg-[#E6B12A]"
          >
            Update
          </button>
        </div>
      </div>

      <BarcodeModal
        isOpen={Boolean(barcodeTarget)}
        kodeVoucher={barcodeTarget?.kode ?? ''}
        namaMenu={barcodeTarget?.namaMenu ?? '-'}
        onClose={() => setBarcodeTarget(null)}
      />
    </div>
  );
}
