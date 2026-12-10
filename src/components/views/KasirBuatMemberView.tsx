'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { StatusMessage, type StatusState } from '@/components/ui/Icon';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { formatNumber } from '@/lib/format';
import type { MemberDTO } from '@/models/types';

interface KasirBuatMemberViewProps {
  isActive?: boolean;
  onShowAlert: (title: string, msg: string) => void;
}

export function KasirBuatMemberView({ onShowAlert }: KasirBuatMemberViewProps) {
  const [members, setMembers] = useState<MemberDTO[]>([]);
  const [nextId, setNextId] = useState('MBR-0001');
  const [nama, setNama] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordResetSignal, setPasswordResetSignal] = useState(0);
  const [status, setStatus] = useState<StatusState | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/members', { cache: 'no-store' });
      const data = (await res.json()) as {
        members?: MemberDTO[];
        nextId?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat daftar member');
      setMembers(data.members ?? []);
      setNextId(data.nextId || 'MBR-0001');
    } catch {
      setNextId('MBR-0001');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleSimpan = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    const cleanPass = password.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!cleanNama || !cleanPass || !cleanConfirm) {
      onShowAlert(
        'Data Belum Lengkap',
        'Nama Pelanggan, Password, dan Konfirmasi Password wajib diisi!'
      );
      return;
    }
    if (cleanPass !== cleanConfirm) {
      onShowAlert(
        'Password Tidak Cocok',
        'Password dan Konfirmasi Password tidak cocok!'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idPelanggan: nextId,
          nama: cleanNama,
          password: cleanPass,
          confirmPassword: cleanConfirm,
        }),
      });
      const data = (await res.json()) as {
        idPelanggan?: string;
        members?: MemberDTO[];
        nextId?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan member');
      }

      setStatus({
        kind: 'success',
        text: `Member ${data.idPelanggan || nextId} (${cleanNama}) berhasil didaftarkan!`,
      });
      setNama('');
      setPassword('');
      setConfirmPassword('');
      setPasswordResetSignal((n) => n + 1);
      if (data.members) setMembers(data.members);
      if (data.nextId) setNextId(data.nextId);
    } catch (err) {
      onShowAlert(
        'Gagal Menyimpan Member',
        `Gagal menyimpan member: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 p-5 sm:p-6">
      <div>
        <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
          PENDAFTARAN MEMBER
        </h1>
        <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
          Daftarkan pelanggan menjadi member secara langsung
        </p>
      </div>

      <form onSubmit={handleSimpan} className="rp-card flex flex-col gap-3.5 p-5">
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[170px_1fr]">
          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            ID Member Otomatis:
          </label>
          <input
            type="text"
            readOnly
            value={nextId}
            className="rp-readonly w-full"
          />

          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Nama Pelanggan:
          </label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Masukkan nama lengkap pelanggan..."
            className="rp-input w-full"
          />

          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Password Member:
          </label>
          <PasswordInput
            value={password}
            onChange={setPassword}
            placeholder="Masukkan password akun member..."
            resetSignal={passwordResetSignal}
          />

          <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
            Konfirmasi Password:
          </label>
          <PasswordInput
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Ulangi password akun member..."
            resetSignal={passwordResetSignal}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#3F8C35] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] disabled:opacity-60 dark:bg-[#46993B] dark:hover:bg-[#398030]"
          >
            + Daftarkan Member Baru
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setStatus(null);
              void refreshData();
            }}
            className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            Refresh Daftar
          </button>
          <StatusMessage status={status} />
        </div>
      </form>

      <h2 className="text-[13.5px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
        DAFTAR MEMBER TERDAFTAR
      </h2>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
        <div className="flex flex-col gap-2">
          {members.map((m) => (
            <div
              key={m.idPelanggan}
              className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#E7DACA] bg-white p-2.5 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C]"
            >
              <span className="rp-readonly w-[110px] shrink-0 text-center text-xs">
                {m.idPelanggan}
              </span>
              <span className="min-w-[140px] flex-1 text-[13px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
                {m.nama}
              </span>
              <span className="rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]">
                {formatNumber(m.poin)} Poin
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
