'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { DialogConfig } from '@/components/ui/DialogModal';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { UndoRedoBar } from '@/components/ui/UndoRedoBar';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { SVG_PATHS, formatNumericString } from '@/lib/format';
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
  onShowAlert: (title: string, msg: string) => void;
  onOpenDialog: (config: DialogConfig) => void;
}

export function PengelolaPersonView({
  isKasirMode,
  onShowAlert,
  onOpenDialog,
}: PengelolaPersonViewProps) {
  const [memberRows, setMemberRows] = useState<EditableMemberRow[]>([]);
  const [kasirRows, setKasirRows] = useState<EditableKasirRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusText, setStatusText] = useState('');
  const [loading, setLoading] = useState(false);

  const undoMgr = useUndoRedo(true);
  const { clearHistory } = undoMgr;
  const memberRowsRef = useRef(memberRows);
  memberRowsRef.current = memberRows;
  const kasirRowsRef = useRef(kasirRows);
  kasirRowsRef.current = kasirRows;

  const committedRef = useRef<Map<string, string>>(new Map());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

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
  }, [onShowAlert]);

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
  }, [onShowAlert]);

  useEffect(() => {
    clearHistory();
    if (isKasirMode) {
      void refreshKasir();
    } else {
      void refreshMembers();
    }
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
    };
  }, [isKasirMode, refreshKasir, refreshMembers, clearHistory]);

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
        timersRef.current.delete(cKey);
        const prevVal = committedRef.current.get(cKey) ?? '';
        if (prevVal === nextVal) return;
        committedRef.current.set(cKey, nextVal);
        undoMgr.pushAction({
          undo: () => {
            committedRef.current.set(cKey, prevVal);
            setMemberRows((prev) =>
              prev.map((r) =>
                r.rowKey === rowKey ? { ...r, [field]: prevVal } : r
              )
            );
          },
          redo: () => {
            committedRef.current.set(cKey, nextVal);
            setMemberRows((prev) =>
              prev.map((r) =>
                r.rowKey === rowKey ? { ...r, [field]: nextVal } : r
              )
            );
          },
        });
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
        timersRef.current.delete(cKey);
        const prevVal = committedRef.current.get(cKey) ?? '';
        if (prevVal === nextVal) return;
        committedRef.current.set(cKey, nextVal);
        undoMgr.pushAction({
          undo: () => {
            committedRef.current.set(cKey, prevVal);
            setKasirRows((prev) =>
              prev.map((r) =>
                r.rowKey === rowKey ? { ...r, [field]: prevVal } : r
              )
            );
          },
          redo: () => {
            committedRef.current.set(cKey, nextVal);
            setKasirRows((prev) =>
              prev.map((r) =>
                r.rowKey === rowKey ? { ...r, [field]: nextVal } : r
              )
            );
          },
        });
      }, 320)
    );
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
    setMemberRows((prev) => [newRow, ...prev]);
    undoMgr.pushAction({
      undo: () =>
        setMemberRows((prev) => prev.filter((r) => r.rowKey !== newRow.rowKey)),
      redo: () =>
        setMemberRows((prev) =>
          prev.some((r) => r.rowKey === newRow.rowKey) ? prev : [newRow, ...prev]
        ),
    });
  };

  const handleTambahKasir = () => {
    setStatusText('');
    setSearch('');
    const newRow: EditableKasirRow = {
      rowKey: `ksr-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalUsername: null,
      username: '',
      password: '',
      statusLogin: false,
    };
    setKasirRows((prev) => [newRow, ...prev]);
    undoMgr.pushAction({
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
    const badgeText = `👤  ${labelNama} (${row.idPelanggan})${
      row.noMeja.trim() ? `  •  Meja ${row.noMeja.trim()}` : ''
    }${poinFormatted ? `  •  ${poinFormatted} Poin` : ''}`;

    onOpenDialog({
      mode: 'DELETE',
      title: 'Hapus Akun Member?',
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

        undoMgr.pushAction({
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
      badgeText: `🔑  Username Kasir: ${labelUser}`,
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

        undoMgr.pushAction({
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

  const handleUpdateAllMembers = () => {
    setStatusText('');
    const current = memberRowsRef.current;

    for (const row of current) {
      const id = row.idPelanggan.trim();
      const nama = row.nama.trim();
      const pass = row.password.trim();
      const mejaText = row.noMeja.trim();
      const poinText = row.poin.trim();

      if (!nama) {
        onShowAlert(
          'Data Belum Lengkap',
          `Nama Member pada ID ${id} wajib diisi!`
        );
        return;
      }
      if (!row.originalId && !pass) {
        onShowAlert(
          'Data Belum Lengkap',
          `Password pada member baru ${id} (${nama}) wajib diisi!`
        );
        return;
      }
      if (mejaText) {
        const meja = Number.parseInt(mejaText, 10);
        if (!Number.isInteger(meja) || meja < 1 || meja > 99) {
          onShowAlert(
            'No Meja Tidak Valid',
            `No Meja pada member ${id} (${nama}) harus antara 1 sampai 99 (atau kosongkan untuk Takeaway)!`
          );
          return;
        }
      }
      if (!poinText) {
        onShowAlert(
          'Data Belum Lengkap',
          `Poin Aktif pada member ${id} (${nama}) wajib diisi!`
        );
        return;
      }
      const poin = Number.parseInt(poinText, 10);
      if (!Number.isInteger(poin) || poin < 0) {
        onShowAlert(
          'Data Tidak Valid',
          `Poin Aktif pada member ${id} (${nama}) tidak boleh bernilai negatif!`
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

          undoMgr.clearHistory();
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
    setStatusText('');
    const current = kasirRowsRef.current;
    const seen = new Set<string>();

    for (const row of current) {
      const user = row.username.trim();
      const pass = row.password.trim();
      if (!user) {
        onShowAlert(
          'Data Belum Lengkap',
          'Semua baris wajib memiliki Username Kasir!'
        );
        return;
      }
      if (!row.originalUsername && !pass) {
        onShowAlert(
          'Data Belum Lengkap',
          `Password untuk kasir baru '${user}' wajib diisi!`
        );
        return;
      }
      const lower = user.toLowerCase();
      if (seen.has(lower)) {
        onShowAlert(
          'Username Duplikat',
          `Username kasir '${user}' tidak boleh kembar!`
        );
        return;
      }
      seen.add(lower);
    }

    onOpenDialog({
      mode: 'UPDATE',
      title: 'Yakin update seluruh baris di database saat ini?',
      badgeText: '⚠  Anda tidak dapat membatalkan perubahan ini dengan Undo',
      onConfirm: async () => {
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

          undoMgr.clearHistory();
          await refreshKasir();
          setStatusText(
            `Perubahan berhasil disimpan (${data.updatedCount ?? 0} baris diperbarui)!`
          );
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
              className="rp-input w-full sm:w-[220px]"
            />
            <button
              type="button"
              onClick={handleTambahKasir}
              className="rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              + Tambah Kasir
            </button>
          </div>
        </div>

        <div className="hidden grid-cols-[1fr_1fr_130px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-5 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] md:grid">
          <span>Username Kasir</span>
          <span>Password</span>
          <span className="text-center">Status</span>
          <span className="text-center">Hapus</span>
        </div>

        <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
          <div className="flex flex-col gap-2">
            {visibleKasir.map((row) => (
              <div
                key={row.rowKey}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] md:grid md:grid-cols-[1fr_1fr_130px_50px] md:items-center md:gap-2.5"
              >
                <input
                  type="text"
                  value={row.username}
                  onChange={(e) =>
                    setKasirField(row.rowKey, 'username', e.target.value)
                  }
                  placeholder="Username kasir"
                  className="rp-input w-full"
                />
                <input
                  type="text"
                  value={row.password}
                  onChange={(e) =>
                    setKasirField(row.rowKey, 'password', e.target.value)
                  }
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
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 fill-[#D9321F] group-hover:fill-white"
                    >
                      <path d={SVG_PATHS.TRASH} />
                    </svg>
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
              {loading ? 'Memuat...' : 'Refresh'}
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
            className="rp-input w-full sm:w-[220px]"
          />
          <button
            type="button"
            onClick={handleTambahMember}
            className="rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
          >
            + Tambah Member
          </button>
        </div>
      </div>

      <div className="hidden grid-cols-[105px_1fr_1fr_80px_150px_150px_50px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-5 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] xl:grid">
        <span>ID Member</span>
        <span>Nama Member</span>
        <span>Password</span>
        <span className="text-center">No Meja</span>
        <span className="text-center">Poin Aktif</span>
        <span className="text-center">Akumulasi Poin</span>
        <span className="text-center">Hapus</span>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
        <div className="flex flex-col gap-2">
          {visibleMembers.map((row) => (
            <div
              key={row.rowKey}
              className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-3 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] xl:grid xl:grid-cols-[105px_1fr_1fr_80px_150px_150px_50px] xl:items-center xl:gap-2.5"
            >
              <input
                type="text"
                readOnly
                value={row.idPelanggan}
                className="rp-readonly w-full text-xs"
              />
              <input
                type="text"
                value={row.nama}
                onChange={(e) =>
                  setMemberField(row.rowKey, 'nama', e.target.value)
                }
                placeholder="Nama member"
                className="rp-input w-full"
              />
              <input
                type="text"
                value={row.password}
                onChange={(e) =>
                  setMemberField(row.rowKey, 'password', e.target.value)
                }
                placeholder={
                  row.originalId
                    ? 'Kosongkan jika tidak diubah'
                    : 'Password member baru'
                }
                className="rp-input w-full"
              />
              <input
                type="text"
                inputMode="numeric"
                value={row.noMeja}
                onChange={(e) =>
                  setMemberField(
                    row.rowKey,
                    'noMeja',
                    e.target.value.replace(/\D/g, '').slice(0, 2)
                  )
                }
                placeholder="Meja"
                className="rp-input w-full text-center"
              />
              <NumberStepper
                value={row.poin}
                onChange={(val) => setMemberField(row.rowKey, 'poin', val)}
                step={1}
                minValue={0}
                maxDigits={9}
              />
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
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 fill-[#D9321F] group-hover:fill-white"
                  >
                    <path d={SVG_PATHS.TRASH} />
                  </svg>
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
            {loading ? 'Memuat...' : 'Refresh'}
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
