'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { UndoRedoBar } from '@/components/ui/UndoRedoBar';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { SVG_PATHS, formatNumericString } from '@/lib/format';
import type { MenuDTO, RecordBackupDTO } from '@/models/types';

const KATEGORI_LIST = ['Pizza', 'PastaAndRice', 'Snack', 'Drink', 'Lainnya'];

interface EditableMenuRow {
  rowKey: string;
  originalId: string | null;
  originalNama: string;
  originalHarga: number;
  originalDeskripsi: string;
  originalSpesifik: string;
  originalStatus: boolean;
  tipe: 'Satuan' | 'Paket';
  id: string;
  nama: string;
  harga: string;
  deskripsi: string;
  kategori: string;
  paketItems: string[];
  statusTersedia: boolean;
}

interface PengelolaMenuViewProps {
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

function menuDtoToRow(m: MenuDTO, idx: number): EditableMenuRow {
  const isPaket = m.tipe === 'Paket' || m.id.toUpperCase().startsWith('P');
  const parsedPaket = isPaket
    ? (m.daftarMenu ?? '')
        .split(/[;,]/)
        .map((c) => c.trim())
        .filter(Boolean)
    : [];
  const normDaftar = parsedPaket.join(';');
  const kat = !isPaket && m.kategori
    ? KATEGORI_LIST.includes(m.kategori)
      ? m.kategori
      : 'Lainnya'
    : '';

  return {
    rowKey: `menu-${m.id}-${idx}`,
    originalId: m.id,
    originalNama: m.nama.trim(),
    originalHarga: Math.round(m.harga),
    originalDeskripsi: m.deskripsi.trim(),
    originalSpesifik: isPaket ? normDaftar : kat,
    originalStatus: m.statusTersedia,
    tipe: isPaket ? 'Paket' : 'Satuan',
    id: m.id,
    nama: m.nama,
    harga: String(Math.round(m.harga)),
    deskripsi: m.deskripsi,
    kategori: kat,
    paketItems: isPaket ? (parsedPaket.length > 0 ? parsedPaket : ['']) : [''],
    statusTersedia: m.statusTersedia,
  };
}

export function PengelolaMenuView({
  onShowAlert,
  onOpenDialog,
}: PengelolaMenuViewProps) {
  const [rows, setRows] = useState<EditableMenuRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusInfo, setStatusInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const undoMgr = useUndoRedo(true);
  const rowsRef = useRef<EditableMenuRow[]>(rows);
  rowsRef.current = rows;

  const committedFieldRef = useRef<Map<string, string>>(new Map());
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const generateNextId = useCallback(
    (prefix: 'M' | 'P', currentRows: EditableMenuRow[]) => {
      let max = 0;
      const upperPrefix = prefix.toUpperCase();
      for (const r of currentRows) {
        const curId = r.id.trim().toUpperCase();
        if (curId.startsWith(upperPrefix)) {
          const digits = curId.slice(upperPrefix.length).replace(/[^0-9]/g, '');
          if (digits) {
            const num = Number.parseInt(digits, 10);
            if (Number.isFinite(num) && num > max) max = num;
          }
        }
      }
      return `${upperPrefix}${String(max + 1).padStart(4, '0')}`;
    },
    []
  );

  const refreshList = useCallback(async () => {
    setStatusInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/menus', { cache: 'no-store' });
      const data = (await res.json()) as { menus?: MenuDTO[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat menu');
      const mapped = (data.menus ?? []).map((m, i) => menuDtoToRow(m, i));
      committedFieldRef.current.clear();
      for (const r of mapped) {
        committedFieldRef.current.set(`${r.rowKey}:nama`, r.nama);
        committedFieldRef.current.set(`${r.rowKey}:harga`, r.harga);
        committedFieldRef.current.set(`${r.rowKey}:deskripsi`, r.deskripsi);
      }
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
    void refreshList();
    return () => {
      debounceTimersRef.current.forEach((t) => clearTimeout(t));
    };
  }, [refreshList]);

  const satuanOptions = useMemo(() => {
    return rows
      .filter((r) => r.tipe === 'Satuan' && r.id.trim() !== '')
      .map((r) => ({ id: r.id, label: `${r.id} - ${r.nama}` }));
  }, [rows]);

  const setTextFieldWithUndo = (
    rowKey: string,
    field: 'nama' | 'harga' | 'deskripsi',
    nextVal: string,
    immediate = false
  ) => {
    const commitKey = `${rowKey}:${field}`;
    if (!committedFieldRef.current.has(commitKey)) {
      const currentRow = rowsRef.current.find((r) => r.rowKey === rowKey);
      committedFieldRef.current.set(
        commitKey,
        currentRow ? String(currentRow[field]) : ''
      );
    }

    setRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: nextVal } : r))
    );

    const existingTimer = debounceTimersRef.current.get(commitKey);
    if (existingTimer) clearTimeout(existingTimer);

    const commitNow = () => {
      debounceTimersRef.current.delete(commitKey);
      const prevVal = committedFieldRef.current.get(commitKey) ?? '';
      if (prevVal === nextVal) return;
      committedFieldRef.current.set(commitKey, nextVal);
      undoMgr.pushAction({
        undo: () => {
          committedFieldRef.current.set(commitKey, prevVal);
          setRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: prevVal } : r
            )
          );
        },
        redo: () => {
          committedFieldRef.current.set(commitKey, nextVal);
          setRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: nextVal } : r
            )
          );
        },
      });
    };

    if (immediate) {
      commitNow();
    } else {
      debounceTimersRef.current.set(commitKey, setTimeout(commitNow, 320));
    }
  };

  const flushFieldCommit = (
    rowKey: string,
    field: 'nama' | 'harga' | 'deskripsi'
  ) => {
    const commitKey = `${rowKey}:${field}`;
    const timer = debounceTimersRef.current.get(commitKey);
    if (timer) {
      clearTimeout(timer);
      debounceTimersRef.current.delete(commitKey);
    }
    const row = rowsRef.current.find((r) => r.rowKey === rowKey);
    if (!row) return;
    const currVal = row[field];
    const prevVal = committedFieldRef.current.get(commitKey) ?? currVal;
    if (prevVal === currVal) return;
    committedFieldRef.current.set(commitKey, currVal);
    undoMgr.pushAction({
      undo: () => {
        committedFieldRef.current.set(commitKey, prevVal);
        setRows((prev) =>
          prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: prevVal } : r))
        );
      },
      redo: () => {
        committedFieldRef.current.set(commitKey, currVal);
        setRows((prev) =>
          prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: currVal } : r))
        );
      },
    });
  };

  const handleTambahBaris = () => {
    setStatusInfo('');
    setSearch('');
    const newId = generateNextId('M', rowsRef.current);
    const newRow: EditableMenuRow = {
      rowKey: `menu-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalId: null,
      originalNama: '',
      originalHarga: 0,
      originalDeskripsi: '',
      originalSpesifik: '',
      originalStatus: false,
      tipe: 'Satuan',
      id: newId,
      nama: '',
      harga: '',
      deskripsi: '',
      kategori: '',
      paketItems: [''],
      statusTersedia: true,
    };

    committedFieldRef.current.set(`${newRow.rowKey}:nama`, '');
    committedFieldRef.current.set(`${newRow.rowKey}:harga`, '');
    committedFieldRef.current.set(`${newRow.rowKey}:deskripsi`, '');

    setRows((prev) => [newRow, ...prev]);

    undoMgr.pushAction({
      undo: () => {
        setRows((prev) => prev.filter((r) => r.rowKey !== newRow.rowKey));
      },
      redo: () => {
        setRows((prev) =>
          prev.some((r) => r.rowKey === newRow.rowKey) ? prev : [newRow, ...prev]
        );
      },
    });
  };

  const handleDeleteRow = (row: EditableMenuRow) => {
    const labelNama = row.nama.trim() || '(Menu Baru)';
    const hargaFormatted = formatNumericString(row.harga);
    const badgeText = `🍕  ${labelNama} (${row.id})${
      hargaFormatted ? `  •  Rp ${hargaFormatted}` : ''
    }`;

    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Menu Restoran?',
      badgeText,
      messageText: 'Apakah Anda yakin ingin menghapus menu tersebut?',
      onConfirm: async () => {
        let backup: RecordBackupDTO | null = null;
        if (row.originalId) {
          try {
            const res = await fetch(
              `/api/menus?id=${encodeURIComponent(row.originalId)}`,
              { method: 'DELETE' }
            );
            const data = (await res.json()) as {
              backup?: RecordBackupDTO | null;
              error?: string;
            };
            if (!res.ok) {
              throw new Error(data.error || 'Gagal menghapus menu');
            }
            backup = data.backup ?? null;
            setStatusInfo(`Menu ${row.originalId} berhasil dihapus`);
          } catch (err) {
            onShowAlert(
              'Gagal Menghapus',
              err instanceof Error ? err.message : String(err)
            );
            return;
          }
        }

        const idx = rowsRef.current.findIndex((r) => r.rowKey === row.rowKey);
        const snapshot = { ...row, paketItems: [...row.paketItems] };
        setRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));

        undoMgr.pushAction({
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
    setStatusInfo('');
    const currentRows = rowsRef.current;

    for (const row of currentRows) {
      const id = row.id.trim();
      const nama = row.nama.trim();
      const hargaText = row.harga.trim();
      const deskripsi = row.deskripsi.trim();
      const isPaket = row.tipe === 'Paket' || id.toUpperCase().startsWith('P');

      if (!nama) {
        onShowAlert('Data Belum Lengkap', `Nama Menu pada ID ${id} wajib diisi!`);
        return;
      }
      if (!hargaText) {
        onShowAlert(
          'Data Belum Lengkap',
          `Harga pada menu ${id} (${nama}) wajib diisi!`
        );
        return;
      }
      const harga = Number.parseFloat(hargaText);
      if (!Number.isFinite(harga) || harga <= 0) {
        onShowAlert(
          'Harga Tidak Valid',
          `Harga pada menu ${id} (${nama}) harus lebih dari 0!`
        );
        return;
      }
      if (!deskripsi) {
        onShowAlert(
          'Data Belum Lengkap',
          `Deskripsi pada menu ${id} (${nama}) wajib diisi!`
        );
        return;
      }
      if (isPaket) {
        if (row.paketItems.length === 0) {
          onShowAlert(
            'Data Belum Lengkap',
            `Menu Paket ${id} (${nama}) wajib memiliki minimal 1 isi paket!`
          );
          return;
        }
        for (const itemCode of row.paketItems) {
          if (!itemCode.trim()) {
            onShowAlert(
              'Data Belum Lengkap',
              `Silakan pilih semua item pada '-- Pilih Isi Paket' untuk menu ${id} (${nama})!`
            );
            return;
          }
        }
      } else if (!row.kategori.trim()) {
        onShowAlert(
          'Data Belum Lengkap',
          `Silakan pilih '-- Pilih Kategori' untuk menu ${id} (${nama})!`
        );
        return;
      }
    }

    onOpenDialog({
      mode: 'UPDATE',
      title: 'Yakin update seluruh baris di database saat ini?',
      badgeText: '⚠  Anda tidak dapat membatalkan perubahan ini dengan Undo',
      onConfirm: async () => {
        try {
          const payloadRows = currentRows.map((row) => ({
            originalId: row.originalId,
            originalNama: row.originalNama,
            originalHarga: row.originalHarga,
            originalDeskripsi: row.originalDeskripsi,
            originalSpesifik: row.originalSpesifik,
            originalStatus: row.originalStatus,
            id: row.id.trim(),
            nama: row.nama.trim(),
            harga: Number.parseFloat(row.harga.trim()),
            deskripsi: row.deskripsi.trim(),
            statusTersedia: row.statusTersedia,
            tipe: row.tipe,
            kategori: row.kategori,
            daftarMenu: row.paketItems.map((c) => c.trim()).join(';'),
          }));

          const res = await fetch('/api/menus', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: payloadRows }),
          });
          const data = (await res.json()) as {
            updatedCount?: number;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Gagal menyimpan perubahan');

          undoMgr.clearHistory();
          if ((data.updatedCount ?? 0) > 0) {
            await refreshList();
            setStatusInfo(
              `Perubahan berhasil disimpan (${data.updatedCount} baris diperbarui)!`
            );
          } else {
            setStatusInfo('Tidak ada perubahan menu yang perlu disimpan');
          }
        } catch (err) {
          onShowAlert(
            'Gagal Menyimpan Perubahan',
            err instanceof Error ? err.message : String(err)
          );
        }
      },
    });
  };

  const lower = search.trim().toLowerCase();
  const visibleRows = rows.filter(
    (r) => !lower || r.nama.trim().toLowerCase().includes(lower)
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            KELOLA MENU
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Kelola menu satuan &amp; menu paket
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
            placeholder="Cari nama menu..."
            className="rp-input w-full sm:w-[220px]"
          />
          <button
            type="button"
            onClick={handleTambahBaris}
            className="rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
          >
            + Tambah Menu
          </button>
        </div>
      </div>

      {/* Desktop Column Headers */}
      <div className="hidden grid-cols-[105px_80px_1fr_155px_1fr_240px_65px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-5 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] xl:grid">
        <span>Tipe</span>
        <span>ID Menu</span>
        <span>Nama Menu</span>
        <span className="text-center">Harga (Rp)</span>
        <span>Deskripsi</span>
        <span>Kategori / Isi Paket</span>
        <span className="text-center">Tersedia</span>
        <span className="text-center">Hapus</span>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
        <div className="flex flex-col gap-2">
          {visibleRows.map((row) => {
            const isPaket = row.tipe === 'Paket';
            return (
              <div
                key={row.rowKey}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] xl:grid xl:grid-cols-[105px_80px_1fr_155px_1fr_240px_65px_50px] xl:items-center xl:gap-2.5"
              >
                <select
                  disabled={Boolean(row.originalId)}
                  value={row.tipe}
                  onChange={(e) => {
                    const nextTipe = e.target.value as 'Satuan' | 'Paket';
                    const prevTipe = row.tipe;
                    const prevId = row.id;
                    const nextId = row.originalId
                      ? row.id
                      : generateNextId(
                          nextTipe === 'Paket' ? 'P' : 'M',
                          rowsRef.current.filter((r) => r.rowKey !== row.rowKey)
                        );
                    setRows((prev) =>
                      prev.map((r) =>
                        r.rowKey === row.rowKey
                          ? { ...r, tipe: nextTipe, id: nextId }
                          : r
                      )
                    );
                    undoMgr.pushAction({
                      undo: () =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.rowKey === row.rowKey
                              ? { ...r, tipe: prevTipe, id: prevId }
                              : r
                          )
                        ),
                      redo: () =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.rowKey === row.rowKey
                              ? { ...r, tipe: nextTipe, id: nextId }
                              : r
                          )
                        ),
                    });
                  }}
                  className="rp-input w-full disabled:opacity-60"
                >
                  <option value="Satuan">Satuan</option>
                  <option value="Paket">Paket</option>
                </select>

                <input
                  type="text"
                  readOnly
                  value={row.id}
                  className="rp-readonly w-full text-xs"
                />

                <input
                  type="text"
                  value={row.nama}
                  onChange={(e) =>
                    setTextFieldWithUndo(row.rowKey, 'nama', e.target.value)
                  }
                  onBlur={() => flushFieldCommit(row.rowKey, 'nama')}
                  placeholder="Nama menu"
                  className="rp-input w-full"
                />

                <NumberStepper
                  value={row.harga}
                  onChange={(val) =>
                    setTextFieldWithUndo(row.rowKey, 'harga', val)
                  }
                  step={1000}
                  minValue={0}
                  maxDigits={9}
                />

                <input
                  type="text"
                  value={row.deskripsi}
                  onChange={(e) =>
                    setTextFieldWithUndo(row.rowKey, 'deskripsi', e.target.value)
                  }
                  onBlur={() => flushFieldCommit(row.rowKey, 'deskripsi')}
                  placeholder="Deskripsi"
                  className="rp-input w-full"
                />

                {!isPaket ? (
                  <select
                    value={row.kategori}
                    onChange={(e) => {
                      const nextKat = e.target.value;
                      const prevKat = row.kategori;
                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey
                            ? { ...r, kategori: nextKat }
                            : r
                        )
                      );
                      undoMgr.pushAction({
                        undo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, kategori: prevKat }
                                : r
                            )
                          ),
                        redo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, kategori: nextKat }
                                : r
                            )
                          ),
                      });
                    }}
                    className="rp-input w-full"
                  >
                    <option value="">-- Pilih Kategori</option>
                    {KATEGORI_LIST.map((kat) => (
                      <option key={kat} value={kat}>
                        {kat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {row.paketItems.map((selectedCode, idx) => (
                      <div key={idx} className="flex items-center gap-1">
                        <select
                          value={selectedCode}
                          onChange={(e) => {
                            const nextCode = e.target.value;
                            const prevItems = [...row.paketItems];
                            const nextItems = prevItems.map((v, i) =>
                              i === idx ? nextCode : v
                            );
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, paketItems: nextItems }
                                  : r
                              )
                            );
                            undoMgr.pushAction({
                              undo: () =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? { ...r, paketItems: prevItems }
                                      : r
                                  )
                                ),
                              redo: () =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? { ...r, paketItems: nextItems }
                                      : r
                                  )
                                ),
                            });
                          }}
                          className="rp-input min-w-0 flex-1 text-xs"
                        >
                          <option value="">-- Pilih Isi Paket</option>
                          {satuanOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (row.paketItems.length <= 1) return;
                            const prevItems = [...row.paketItems];
                            const nextItems = prevItems.filter(
                              (_, i) => i !== idx
                            );
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, paketItems: nextItems }
                                  : r
                              )
                            );
                            undoMgr.pushAction({
                              undo: () =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? { ...r, paketItems: prevItems }
                                      : r
                                  )
                                ),
                              redo: () =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? { ...r, paketItems: nextItems }
                                      : r
                                  )
                                ),
                            });
                          }}
                          className="rounded-[7px] border border-[#F5B7B1] bg-[#FDECEA] px-2 py-1 text-[11px] font-bold text-[#C92A18] hover:bg-[#D9321F] hover:text-white dark:border-[#70332D] dark:bg-[#3E1E1B]"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const prevItems = [...row.paketItems];
                        const nextItems = [...prevItems, ''];
                        setRows((prev) =>
                          prev.map((r) =>
                            r.rowKey === row.rowKey
                              ? { ...r, paketItems: nextItems }
                              : r
                          )
                        );
                        undoMgr.pushAction({
                          undo: () =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, paketItems: prevItems }
                                  : r
                              )
                            ),
                          redo: () =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, paketItems: nextItems }
                                  : r
                              )
                            ),
                        });
                      }}
                      className="w-full rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2 py-1 text-[11.5px] font-bold text-[#A84A10] hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644]"
                    >
                      + Tambah Isi Paket
                    </button>
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-center gap-1.5 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={row.statusTersedia}
                    onChange={(e) => {
                      const nextStatus = e.target.checked;
                      const prevStatus = row.statusTersedia;
                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey
                            ? { ...r, statusTersedia: nextStatus }
                            : r
                        )
                      );
                      undoMgr.pushAction({
                        undo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, statusTersedia: prevStatus }
                                : r
                            )
                          ),
                        redo: () =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, statusTersedia: nextStatus }
                                : r
                            )
                          ),
                      });
                    }}
                    className="h-4 w-4 accent-[#D9321F]"
                  />
                  <span className="xl:hidden">Tersedia</span>
                </label>

                <div className="flex justify-end xl:justify-center">
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(row)}
                    aria-label="Hapus menu"
                    className="group flex h-8 w-9 items-center justify-center rounded-lg border border-[#F5B7B1] bg-[#FDECEA] transition hover:border-[#D9321F] hover:bg-[#D9321F] dark:border-[#70332D] dark:bg-[#3E1E1B]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 fill-[#D9321F] group-hover:fill-white"
                    >
                      <path d={SVG_PATHS.TRASH} />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[12.5px] font-bold text-[#38802E] dark:text-[#70D465]">
          {statusInfo}
        </span>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshList()}
            className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            {loading ? 'Memuat...' : 'Refresh'}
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
    </div>
  );
}
