'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { Icon } from '@/components/ui/Icon';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { UndoRedoBar } from '@/components/ui/UndoRedoBar';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { formatNumericString } from '@/lib/format';
import type { KasirDTO, MemberDTO, RecordBackupDTO } from '@/models/types';

interface EditableMemberRow {
  rowKey: string;
  originalId: string | null;
  idPelanggan: string;
  nama: string;
  password: string;
  noMeja: string;
  poin: string;
  akumulasiPoin: number;
}

interface EditableKasirRow {
  rowKey: string;
  originalUsername: string | null;
  username: string;
  password: string;
  statusLogin: boolean;
}

interface PengelolaPersonViewProps {
  isKasirMode: boolean;
  isActive?: boolean;
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

export function PengelolaPersonView({
  isKasirMode,
  isActive = true,
  onShowAlert,
  onOpenDialog,
}: PengelolaPersonViewProps) {
  const [memberRows, setMemberRows] = useState<EditableMemberRow[]>([]);
  const [kasirRows, setKasirRows] = useState<EditableKasirRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusText, setStatusText] = useState('');
  const [loading, setLoading] = useState(false);

  const undoMgr = useUndoRedo(Boolean(isActive));
  const { clearHistory, pushAction, registerFlush, flushPending } = undoMgr;
  const memberRowsRef = useRef(memberRows);
  memberRowsRef.current = memberRows;
  const kasirRowsRef = useRef(kasirRows);
  kasirRowsRef.current = kasirRows;

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const committedRef = useRef<Map<string, string>>(new Map());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
  }, []);

  const refreshMembers = useCallback(async () => {
    setStatusText('');
    setLoading(true);
    try {
      const res = await fetch('/api/members', { cache: 'no-store' });
      const data = (await res.json()) as {
        members?: MemberDTO[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data member');

      const mapped: EditableMemberRow[] = (data.members ?? []).map((m, idx) => ({
        rowKey: `mbr-${m.idPelanggan}-${idx}`,
        originalId: m.idPelanggan,
        idPelanggan: m.idPelanggan,
        nama: m.nama,
        password: '',
        noMeja: m.noMeja > 0 && m.noMeja <= 99 ? String(m.noMeja) : '',
        poin: String(m.poin),
        akumulasiPoin: m.akumulasiPoin,
      }));

      committedRef.current.clear();
      clearPendingTimers();
      for (const r of mapped) {
        committedRef.current.set(`${r.rowKey}:nama`, r.nama);
        committedRef.current.set(`${r.rowKey}:password`, '');
        committedRef.current.set(`${r.rowKey}:noMeja`, r.noMeja);
        committedRef.current.set(`${r.rowKey}:poin`, r.poin);
      }
      setMemberRows(mapped);
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [clearPendingTimers, onShowAlert]);

  const refreshKasir = useCallback(async () => {
    setStatusText('');
    setLoading(true);
    try {
      const res = await fetch('/api/kasir', { cache: 'no-store' });
      const data = (await res.json()) as {
        kasirList?: KasirDTO[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data kasir');

      const mapped: EditableKasirRow[] = (data.kasirList ?? []).map((k, idx) => ({
        rowKey: `ksr-${k.username}-${idx}`,
        originalUsername: k.username,
        username: k.username,
        password: '',
        statusLogin: k.statusLogin,
      }));

      committedRef.current.clear();
      clearPendingTimers();
      for (const r of mapped) {
        committedRef.current.set(`${r.rowKey}:username`, r.username);
        committedRef.current.set(`${r.rowKey}:password`, '');
      }
      setKasirRows(mapped);
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoading(false);
    }
  }, [clearPendingTimers, onShowAlert]);

  useEffect(() => {
    clearHistory();
    if (isKasirMode) {
      void refreshKasir();
    } else {
      void refreshMembers();
    }
    return clearPendingTimers;
  }, [isKasirMode, refreshKasir, refreshMembers, clearHistory, clearPendingTimers]);

  const flushMemberField = useCallback(
    (rowKey: string, field: 'nama' | 'password' | 'noMeja' | 'poin') => {
      const cKey = `${rowKey}:${field}`;
      const timer = timersRef.current.get(cKey);
      if (timer) {
        clearTimeout(timer);
        timersRef.current.delete(cKey);
      }
      const cur = memberRowsRef.current.find((r) => r.rowKey === rowKey);
      if (!cur) return;
      const currVal = cur[field];
      const prevVal = committedRef.current.get(cKey) ?? currVal;
      if (prevVal === currVal) return;
      committedRef.current.set(cKey, currVal);
      pushAction({
        undo: () => {
          committedRef.current.set(cKey, prevVal);
          setMemberRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: prevVal } : r
            )
          );
        },
        redo: () => {
          committedRef.current.set(cKey, currVal);
          setMemberRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: currVal } : r
            )
          );
        },
      });
    },
    [pushAction]
  );

  const flushKasirField = useCallback(
    (rowKey: string, field: 'username' | 'password') => {
      const cKey = `${rowKey}:${field}`;
      const timer = timersRef.current.get(cKey);
      if (timer) {
        clearTimeout(timer);
        timersRef.current.delete(cKey);
      }
      const cur = kasirRowsRef.current.find((r) => r.rowKey === rowKey);
      if (!cur) return;
      const currVal = cur[field];
      const prevVal = committedRef.current.get(cKey) ?? currVal;
      if (prevVal === currVal) return;
      committedRef.current.set(cKey, currVal);
      pushAction({
        undo: () => {
          committedRef.current.set(cKey, prevVal);
          setKasirRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: prevVal } : r
            )
          );
        },
        redo: () => {
          committedRef.current.set(cKey, currVal);
          setKasirRows((prev) =>
            prev.map((r) =>
              r.rowKey === rowKey ? { ...r, [field]: currVal } : r
            )
          );
        },
      });
    },
    [pushAction]
  );

  const flushAllDebounced = useCallback(() => {
    const keys = Array.from(timersRef.current.keys());
    for (const k of keys) {
      const sep = k.lastIndexOf(':');
      if (sep <= 0) continue;
      const rowKey = k.slice(0, sep);
      const field = k.slice(sep + 1);
      if (isKasirMode) {
        flushKasirField(rowKey, field as 'username' | 'password');
      } else {
        flushMemberField(
          rowKey,
          field as 'nama' | 'password' | 'noMeja' | 'poin'
        );
      }
    }
  }, [flushKasirField, flushMemberField, isKasirMode]);

  useEffect(() => {
    return registerFlush(flushAllDebounced);
  }, [registerFlush, flushAllDebounced]);

  const setMemberField = (
    rowKey: string,
    field: 'nama' | 'password' | 'noMeja' | 'poin',
    nextVal: string
  ) => {
    const cKey = `${rowKey}:${field}`;
    if (!committedRef.current.has(cKey)) {
      const cur = memberRowsRef.current.find((r) => r.rowKey === rowKey);
      committedRef.current.set(cKey, cur ? String(cur[field]) : '');
    }

    setMemberRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: nextVal } : r))
    );

    const existingTimer = timersRef.current.get(cKey);
    if (existingTimer) clearTimeout(existingTimer);

    timersRef.current.set(
      cKey,
      setTimeout(() => {
        flushMemberField(rowKey, field);
      }, 320)
    );
  };

  const setKasirField = (
    rowKey: string,
    field: 'username' | 'password',
    nextVal: string
  ) => {
    const cKey = `${rowKey}:${field}`;
    if (!committedRef.current.has(cKey)) {
      const cur = kasirRowsRef.current.find((r) => r.rowKey === rowKey);
      committedRef.current.set(cKey, cur ? String(cur[field]) : '');
    }

    setKasirRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: nextVal } : r))
    );

    const existingTimer = timersRef.current.get(cKey);
    if (existingTimer) clearTimeout(existingTimer);

    timersRef.current.set(
      cKey,
      setTimeout(() => {
        flushKasirField(rowKey, field);
      }, 320)
    );
  };

  const focusRowField = (rowKey: string, field: string) => {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-row-key="${rowKey}"][data-field="${field}"]`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }, 30);
  };

  const generateNextMemberId = () => {
    let max = 0;
    for (const r of memberRowsRef.current) {
      const cid = r.idPelanggan.trim().toUpperCase();
      if (cid.startsWith('MBR-')) {
        const digits = cid.slice(4).replace(/[^0-9]/g, '');
        if (digits) {
          const n = Number.parseInt(digits, 10);
          if (Number.isFinite(n) && n > max) max = n;
        }
      }
    }
    return `MBR-${String(max + 1).padStart(4, '0')}`;
  };

  const handleTambahMember = () => {
    flushPending();
    setStatusText('');
    setSearch('');
    const newRow: EditableMemberRow = {
      rowKey: `mbr-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalId: null,
      idPelanggan: generateNextMemberId(),
      nama: '',
      password: '',
      noMeja: '',
      poin: '',
      akumulasiPoin: 0,
    };
    committedRef.current.set(`${newRow.rowKey}:nama`, '');
    committedRef.current.set(`${newRow.rowKey}:password`, '');
    committedRef.current.set(`${newRow.rowKey}:noMeja`, '');
    committedRef.current.set(`${newRow.rowKey}:poin`, '');
    setMemberRows((prev) => [newRow, ...prev]);
    window.requestAnimationFrame(() => {
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = 0;
      }
      focusRowField(newRow.rowKey, 'nama');
    });
    pushAction({
      undo: () =>
        setMemberRows((prev) => prev.filter((r) => r.rowKey !== newRow.rowKey)),
      redo: () =>
        setMemberRows((prev) =>
          prev.some((r) => r.rowKey === newRow.rowKey) ? prev : [newRow, ...prev]
        ),
    });
  };

  const handleTambahKasir = () => {
    flushPending();
    setStatusText('');
    setSearch('');
    const newRow: EditableKasirRow = {
      rowKey: `ksr-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalUsername: null,
      username: '',
      password: '',
      statusLogin: false,
    };
    committedRef.current.set(`${newRow.rowKey}:username`, '');
    committedRef.current.set(`${newRow.rowKey}:password`, '');
    setKasirRows((prev) => [newRow, ...prev]);
    window.requestAnimationFrame(() => {
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = 0;
      }
      focusRowField(newRow.rowKey, 'username');
    });
    pushAction({
      undo: () =>
        setKasirRows((prev) => prev.filter((r) => r.rowKey !== newRow.rowKey)),
      redo: () =>
        setKasirRows((prev) =>
          prev.some((r) => r.rowKey === newRow.rowKey) ? prev : [newRow, ...prev]
        ),
    });
  };

  const handleDeleteMember = (row: EditableMemberRow) => {
    const labelNama = row.nama.trim() || '(Member Baru)';
    const poinFormatted = formatNumericString(row.poin);
    const badgeText = `${labelNama} (${row.idPelanggan})${
      row.noMeja.trim() ? `  •  Meja ${row.noMeja.trim()}` : ''
    }${poinFormatted ? `  •  ${poinFormatted} Poin` : ''}`;

    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Akun Member?',
      badgeIcon: 'USER',
      badgeText,
      messageText: 'Apakah Anda yakin ingin menghapus akun member tersebut?',
      onConfirm: async () => {
        let backup: RecordBackupDTO | null = null;
        if (row.originalId) {
          try {
            const res = await fetch(
              `/api/members?id=${encodeURIComponent(row.originalId)}`,
              { method: 'DELETE' }
            );
            const data = (await res.json()) as {
              backup?: RecordBackupDTO | null;
              error?: string;
            };
            if (!res.ok) throw new Error(data.error || 'Gagal menghapus');
            backup = data.backup ?? null;
            setStatusText(`Member ${row.originalId} berhasil dihapus`);
          } catch (err) {
            onShowAlert(
              'Gagal Menghapus',
              err instanceof Error ? err.message : String(err)
            );
            return;
          }
        }

        const idx = memberRowsRef.current.findIndex(
          (r) => r.rowKey === row.rowKey
        );
        const snapshot = { ...row };
        setMemberRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));

        pushAction({
          undo: async () => {
            if (backup && backup.existedInDb) {
              await fetch('/api/undo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'RESTORE', backup }),
              });
            }
            setMemberRows((prev) => {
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
            setMemberRows((prev) =>
              prev.filter((r) => r.rowKey !== snapshot.rowKey)
            );
          },
        });
      },
    });
  };

  const handleDeleteKasir = (row: EditableKasirRow) => {
    const labelUser = row.username.trim() || '(Kasir Baru)';
    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Akun Kasir?',
      badgeIcon: 'KEY',
      badgeText: `Username Kasir: ${labelUser}`,
      messageText: 'Apakah Anda yakin ingin menghapus akun kasir tersebut?',
      onConfirm: async () => {
        let backup: RecordBackupDTO | null = null;
        if (row.originalUsername) {
          try {
            const res = await fetch(
              `/api/kasir?username=${encodeURIComponent(row.originalUsername)}`,
              { method: 'DELETE' }
            );
            const data = (await res.json()) as {
              backup?: RecordBackupDTO | null;
              error?: string;
            };
            if (!res.ok) throw new Error(data.error || 'Gagal menghapus');
            backup = data.backup ?? null;
            setStatusText(`Kasir ${row.originalUsername} berhasil dihapus`);
          } catch (err) {
            onShowAlert(
              'Gagal Menghapus',
              err instanceof Error ? err.message : String(err)
            );
            return;
          }
        }

        const idx = kasirRowsRef.current.findIndex(
          (r) => r.rowKey === row.rowKey
        );
        const snapshot = { ...row };
        setKasirRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));

        pushAction({
          undo: async () => {
            if (backup && backup.existedInDb) {
              await fetch('/api/undo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'RESTORE', backup }),
              });
            }
            setKasirRows((prev) => {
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
            setKasirRows((prev) =>
              prev.filter((r) => r.rowKey !== snapshot.rowKey)
            );
          },
        });
      },
    });
  };

  const showValidationError = (
    rowKey: string,
    field: string,
    title: string,
    msg: string
  ) => {
    onOpenDialog({
      mode: 'ALERT',
      title,
      badgeText: msg,
      onConfirm: () => focusRowField(rowKey, field),
      onCancel: () => focusRowField(rowKey, field),
    });
  };

  const handleUpdateAllMembers = () => {
    flushPending();
    setStatusText('');

    onOpenDialog({
      mode: 'UPDATE',
      title: 'Yakin update seluruh baris di database saat ini?',
      badgeIcon: 'WARNING',
      badgeText: 'Anda tidak dapat membatalkan perubahan ini dengan Undo',
      onConfirm: async () => {
        const current = memberRowsRef.current;

        for (const row of current) {
          const id = row.idPelanggan.trim();
          const nama = row.nama.trim();
          const pass = row.password.trim();
          const mejaText = row.noMeja.trim();
          const poinText = row.poin.trim();

          if (!nama) {
            showValidationError(
              row.rowKey,
              'nama',
              'Data Belum Lengkap',
              `Nama Member pada ID ${id} wajib diisi!`
            );
            return;
          }
          if (!row.originalId && !pass) {
            showValidationError(
              row.rowKey,
              'password',
              'Data Belum Lengkap',
              `Password pada member baru ${id} (${nama}) wajib diisi!`
            );
            return;
          }
          if (mejaText) {
            if (!/^\d+$/.test(mejaText)) {
              showValidationError(
                row.rowKey,
                'noMeja',
                'No Meja Tidak Valid',
                `No Meja pada member ${id} (${nama}) harus berupa angka bulat 1 sampai 99 (atau kosongkan untuk Takeaway)!`
              );
              return;
            }
            const meja = Number.parseInt(mejaText, 10);
            if (meja < 1 || meja > 99) {
              showValidationError(
                row.rowKey,
                'noMeja',
                'No Meja Tidak Valid',
                `No Meja pada member ${id} (${nama}) harus antara 1 sampai 99 (atau kosongkan untuk Takeaway)!`
              );
              return;
            }
          }
          if (!poinText) {
            showValidationError(
              row.rowKey,
              'poin',
              'Data Belum Lengkap',
              `Poin Aktif pada member ${id} (${nama}) wajib diisi!`
            );
            return;
          }
          if (!/^-?\d+$/.test(poinText)) {
            showValidationError(
              row.rowKey,
              'poin',
              'Data Tidak Valid',
              `Poin Aktif pada member ${id} (${nama}) harus berupa angka bulat!`
            );
            return;
          }
          const poin = Number.parseInt(poinText, 10);
          if (poin < 0) {
            showValidationError(
              row.rowKey,
              'poin',
              'Data Tidak Valid',
              `Poin Aktif pada member ${id} (${nama}) tidak boleh bernilai negatif!`
            );
            return;
          }
        }

        try {
          const payloadRows = current.map((row) => ({
            originalId: row.originalId,
            idPelanggan: row.idPelanggan.trim(),
            nama: row.nama.trim(),
            password: row.password.trim(),
            noMeja: row.noMeja.trim()
              ? Number.parseInt(row.noMeja.trim(), 10)
              : 0,
            poin: Number.parseInt(row.poin.trim(), 10),
          }));

          const res = await fetch('/api/members', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: payloadRows }),
          });
          const data = (await res.json()) as {
            updatedCount?: number;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Gagal menyimpan member');

          clearHistory();
          if ((data.updatedCount ?? 0) > 0) {
            await refreshMembers();
            setStatusText(
              `Perubahan berhasil disimpan (${data.updatedCount} baris diperbarui)!`
            );
          } else {
            setStatusText('Tidak ada perubahan data member yang perlu disimpan');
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

  const handleUpdateAllKasir = () => {
    flushPending();
    setStatusText('');

    onOpenDialog({
      mode: 'UPDATE',
      title: 'Yakin update seluruh baris di database saat ini?',
      badgeIcon: 'WARNING',
      badgeText: 'Anda tidak dapat membatalkan perubahan ini dengan Undo',
      onConfirm: async () => {
        const current = kasirRowsRef.current;
        const seen = new Set<string>();

        for (const row of current) {
          const user = row.username.trim();
          const pass = row.password.trim();
          if (!user) {
            showValidationError(
              row.rowKey,
              'username',
              'Data Belum Lengkap',
              'Semua baris wajib memiliki Username Kasir!'
            );
            return;
          }
          if (!row.originalUsername && !pass) {
            showValidationError(
              row.rowKey,
              'password',
              'Data Belum Lengkap',
              `Password untuk kasir baru '${user}' wajib diisi!`
            );
            return;
          }
          const lower = user.toLowerCase();
          if (seen.has(lower)) {
            showValidationError(
              row.rowKey,
              'username',
              'Username Duplikat',
              `Username kasir '${user}' tidak boleh kembar!`
            );
            return;
          }
          seen.add(lower);
        }

        try {
          const payloadRows = current.map((row) => ({
            originalUsername: row.originalUsername,
            username: row.username.trim(),
            password: row.password.trim(),
          }));

          const res = await fetch('/api/kasir', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: payloadRows }),
          });
          const data = (await res.json()) as {
            updatedCount?: number;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Gagal menyimpan kasir');

          clearHistory();
          const count = data.updatedCount ?? 0;
          if (count > 0) {
            await refreshKasir();
            setStatusText(
              `Perubahan berhasil disimpan (${count} baris diperbarui)!`
            );
          } else {
            setStatusText('Tidak ada perubahan data kasir yang perlu disimpan');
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

  if (isKasirMode) {
    const visibleKasir = kasirRows.filter(
      (r) => !lower || r.username.trim().toLowerCase().includes(lower)
    );

    return (
      <div className="flex h-full flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
              KELOLA KASIR
            </h1>
            <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
              Kelola akun kasir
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
              placeholder="Cari username kasir..."
              className="rp-input min-w-0 flex-1 sm:w-[240px] sm:flex-none"
            />
            <button
              type="button"
              onClick={handleTambahKasir}
              className="shrink-0 rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              + Tambah Kasir
            </button>
          </div>
        </div>

        <div className="hidden grid-cols-[1fr_1fr_130px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] md:grid">
          <span>Username Kasir</span>
          <span>Password</span>
          <span className="text-center">Status</span>
          <span className="text-center">Hapus</span>
        </div>

        <div
          ref={listContainerRef}
          className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]"
        >
          <div className="flex flex-col gap-2">
            {visibleKasir.map((row) => (
              <div
                key={row.rowKey}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] md:grid md:grid-cols-[1fr_1fr_130px_50px] md:items-center md:gap-2.5"
              >
                <input
                  type="text"
                  data-row-key={row.rowKey}
                  data-field="username"
                  value={row.username}
                  onChange={(e) =>
                    setKasirField(row.rowKey, 'username', e.target.value)
                  }
                  onBlur={() => flushKasirField(row.rowKey, 'username')}
                  placeholder="Username kasir"
                  className="rp-input w-full"
                />
                <input
                  type="text"
                  data-row-key={row.rowKey}
                  data-field="password"
                  value={row.password}
                  onChange={(e) =>
                    setKasirField(row.rowKey, 'password', e.target.value)
                  }
                  onBlur={() => flushKasirField(row.rowKey, 'password')}
                  placeholder={
                    row.originalUsername
                      ? 'Kosongkan jika tidak diubah'
                      : 'Password kasir baru'
                  }
                  className="rp-input w-full"
                />
                <div
                  className={
                    row.statusLogin
                      ? 'rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                      : 'rp-readonly text-center text-xs'
                  }
                >
                  {row.statusLogin ? 'Online' : 'Offline'}
                </div>
                <div className="flex justify-end md:justify-center">
                  <button
                    type="button"
                    onClick={() => handleDeleteKasir(row)}
                    aria-label="Hapus kasir"
                    className="group flex h-8 w-9 items-center justify-center rounded-lg border border-[#F5B7B1] bg-[#FDECEA] transition hover:border-[#D9321F] hover:bg-[#D9321F] dark:border-[#70332D] dark:bg-[#3E1E1B]"
                  >
                    <Icon
                      name="TRASH"
                      className="h-4 w-4 text-[#D9321F] group-hover:text-white"
                    />
                  </button>
                </div>
              </div>
            ))}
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
              onClick={() => void refreshKasir()}
              className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={handleUpdateAllKasir}
              className="rounded-lg bg-[#F7C644] px-5 py-2 text-xs font-bold text-[#3D160A] transition hover:bg-[#E6B12A]"
            >
              Update
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Member Management Mode
  const visibleMembers = memberRows.filter(
    (r) =>
      !lower ||
      r.nama.trim().toLowerCase().includes(lower) ||
      r.idPelanggan.trim().toLowerCase().includes(lower)
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            KELOLA MEMBER
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Kelola akun member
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
            placeholder="Cari nama / ID member..."
            className="rp-input min-w-0 flex-1 sm:w-[240px] sm:flex-none"
          />
          <button
            type="button"
            onClick={handleTambahMember}
            className="shrink-0 rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
          >
            + Tambah Member
          </button>
        </div>
      </div>

      <div className="hidden grid-cols-[105px_minmax(140px,1fr)_minmax(120px,1fr)_80px_150px_150px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] py-2.5 pl-[22px] pr-[30px] text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] xl:grid">
        <span>ID Member</span>
        <span>Nama Member</span>
        <span>Password</span>
        <span className="text-center">No Meja</span>
        <span className="text-center">Poin Aktif</span>
        <span className="text-center">Akumulasi Poin</span>
        <span className="text-center">Hapus</span>
      </div>

      <div
        ref={listContainerRef}
        className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]"
      >
        <div className="flex flex-col gap-2">
          {visibleMembers.map((row) => (
            <div
              key={row.rowKey}
              className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] xl:grid xl:grid-cols-[105px_minmax(140px,1fr)_minmax(120px,1fr)_80px_150px_150px_50px] xl:items-center xl:gap-2.5"
            >
              <input
                type="text"
                readOnly
                value={row.idPelanggan}
                className="rp-readonly w-full text-xs"
              />
              <input
                type="text"
                data-row-key={row.rowKey}
                data-field="nama"
                value={row.nama}
                onChange={(e) =>
                  setMemberField(row.rowKey, 'nama', e.target.value)
                }
                onBlur={() => flushMemberField(row.rowKey, 'nama')}
                placeholder="Nama member"
                className="rp-input w-full"
              />
              <input
                type="text"
                data-row-key={row.rowKey}
                data-field="password"
                value={row.password}
                onChange={(e) =>
                  setMemberField(row.rowKey, 'password', e.target.value)
                }
                onBlur={() => flushMemberField(row.rowKey, 'password')}
                placeholder={
                  row.originalId
                    ? 'Kosongkan jika tidak diubah'
                    : 'Password member baru'
                }
                className="rp-input w-full"
              />
              <input
                type="text"
                data-row-key={row.rowKey}
                data-field="noMeja"
                inputMode="numeric"
                value={row.noMeja}
                onChange={(e) =>
                  setMemberField(
                    row.rowKey,
                    'noMeja',
                    e.target.value.replace(/\D/g, '').slice(0, 2)
                  )
                }
                onBlur={() => flushMemberField(row.rowKey, 'noMeja')}
                className="rp-input w-full text-center"
              />
              <div
                onBlur={() => flushMemberField(row.rowKey, 'poin')}
                data-row-key={row.rowKey}
                data-field="poin"
                tabIndex={-1}
                className="w-full outline-none"
              >
                <NumberStepper
                  value={row.poin}
                  onChange={(val) => setMemberField(row.rowKey, 'poin', val)}
                  step={1}
                  minValue={0}
                  maxDigits={9}
                />
              </div>
              <input
                type="text"
                readOnly
                value={String(row.akumulasiPoin)}
                className="rp-readonly w-full text-center text-xs"
              />
              <div className="flex justify-end xl:justify-center">
                <button
                  type="button"
                  onClick={() => handleDeleteMember(row)}
                  aria-label="Hapus member"
                  className="group flex h-8 w-9 items-center justify-center rounded-lg border border-[#F5B7B1] bg-[#FDECEA] transition hover:border-[#D9321F] hover:bg-[#D9321F] dark:border-[#70332D] dark:bg-[#3E1E1B]"
                >
                  <Icon
                    name="TRASH"
                    className="h-4 w-4 text-[#D9321F] group-hover:text-white"
                  />
                </button>
              </div>
            </div>
          ))}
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
            onClick={() => void refreshMembers()}
            className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleUpdateAllMembers}
            className="rounded-lg bg-[#F7C644] px-5 py-2 text-xs font-bold text-[#3D160A] transition hover:bg-[#E6B12A]"
          >
            Update
          </button>
        </div>
      </div>
    </div>
  );
}
