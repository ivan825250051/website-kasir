'use client';

import React, { useEffect, useState } from 'react';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useTheme } from '@/context/ThemeContext';
import {
  MEMBER_PREFIX,
  SVG_PATHS,
  enforceMemberIdPrefix,
  isValidMemberId,
} from '@/lib/format';
import type { SessionState } from '@/models/types';

interface LoginViewProps {
  isMobilePhone: boolean;
  onLoginSuccess: (session: SessionState) => void;
}

export function LoginView({ isMobilePhone, onLoginSuccess }: LoginViewProps) {
  const { buttonText, toggleTheme } = useTheme();

  const [showForm, setShowForm] = useState(false);
  const [isMemberLogin, setIsMemberLogin] = useState(true);
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  const [username, setUsername] = useState('');
  const [namaMember, setNamaMember] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pengelolaUser, setPengelolaUser] = useState('');
  const [pengelolaPass, setPengelolaPass] = useState('');

  const [statusKind, setStatusKind] = useState<'error' | 'success' | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Enforce member-only on HP
  useEffect(() => {
    if (isMobilePhone && showForm && !isMemberLogin) {
      setShowForm(false);
      setIsMemberLogin(true);
      setIsRegisterMode(false);
      setStatusKind(null);
      setStatusMessage('');
    }
  }, [isMobilePhone, isMemberLogin, showForm]);

  const clearFields = (memberMode: boolean) => {
    setUsername(memberMode ? MEMBER_PREFIX : '');
    setNamaMember('');
    setPassword('');
    setConfirmPassword('');
    setPengelolaUser('');
    setPengelolaPass('');
  };

  const openLoginForm = (memberMode: boolean) => {
    if (isMobilePhone && !memberMode) return;
    setIsMemberLogin(memberMode);
    setIsRegisterMode(false);
    setStatusKind(null);
    setStatusMessage('');
    clearFields(memberMode);
    setShowForm(true);
  };

  const handleBack = () => {
    if (isRegisterMode) {
      openLoginForm(isMemberLogin);
      return;
    }
    setShowForm(false);
    setStatusKind(null);
    setStatusMessage('');
    clearFields(false);
  };

  const handleToggleMode = async () => {
    const nextReg = !isRegisterMode;
    if (!nextReg) {
      openLoginForm(isMemberLogin);
      return;
    }

    setIsRegisterMode(true);
    setStatusKind(null);
    setStatusMessage('');
    clearFields(isMemberLogin);

    if (isMemberLogin) {
      try {
        const res = await fetch('/api/members?nextId=1', { cache: 'no-store' });
        const data = (await res.json()) as { nextId?: string };
        setUsername(data.nextId || 'MBR-0001');
      } catch {
        setUsername('MBR-0001');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (isMemberLogin && !isValidMemberId(cleanUser)) {
      setStatusKind('error');
      setStatusMessage(
        'Masukkan 4 angka ID Member setelah MBR- (contoh: MBR-0001)!'
      );
      return;
    }

    if (!cleanUser || !cleanPass) {
      setStatusKind('error');
      setStatusMessage('ID/Username dan Password wajib diisi!');
      return;
    }

    setSubmitting(true);
    setStatusKind(null);
    setStatusMessage('');

    try {
      if (isRegisterMode) {
        const cleanConfirm = confirmPassword.trim();

        if (isMemberLogin) {
          const cleanNama = namaMember.trim();
          if (!cleanNama || !cleanConfirm) {
            setStatusKind('error');
            setStatusMessage('Nama Member dan Konfirmasi Password wajib diisi!');
            return;
          }
          if (cleanPass !== cleanConfirm) {
            setStatusKind('error');
            setStatusMessage('Konfirmasi password member tidak cocok!');
            return;
          }

          const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'MEMBER',
              identifier: cleanUser,
              namaMember: cleanNama,
              password: cleanPass,
              confirmPassword: cleanConfirm,
            }),
          });
          const data = (await res.json()) as {
            id?: string;
            message?: string;
            error?: string;
          };
          if (!res.ok) {
            setStatusKind('error');
            setStatusMessage(data.error || 'Gagal daftar member');
            return;
          }

          setIsRegisterMode(false);
          clearFields(true);
          setUsername(data.id || cleanUser);
          setStatusKind('success');
          setStatusMessage(
            data.message ||
              `Member berhasil terdaftar dengan ID: ${cleanUser}! Silakan Sign In`
          );
          return;
        }

        // Kasir registration (PC only)
        const cleanPengUser = pengelolaUser.trim();
        const cleanPengPass = pengelolaPass.trim();
        if (!cleanConfirm || !cleanPengUser || !cleanPengPass) {
          setStatusKind('error');
          setStatusMessage(
            'Semua kolom termasuk otorisasi Pengelola wajib diisi!'
          );
          return;
        }
        if (cleanPass !== cleanConfirm) {
          setStatusKind('error');
          setStatusMessage('Konfirmasi password kasir tidak cocok!');
          return;
        }

        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'KASIR',
            identifier: cleanUser,
            password: cleanPass,
            confirmPassword: cleanConfirm,
            pengelolaUser: cleanPengUser,
            pengelolaPass: cleanPengPass,
          }),
        });
        const data = (await res.json()) as {
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          setStatusKind('error');
          setStatusMessage(data.error || 'Gagal daftar kasir');
          return;
        }

        setIsRegisterMode(false);
        clearFields(false);
        setUsername(cleanUser);
        setStatusKind('success');
        setStatusMessage(
          data.message || 'Kasir berhasil didaftarkan! Silakan Sign In'
        );
        return;
      }

      // Sign In
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: isMemberLogin ? 'MEMBER' : 'KASIR',
          identifier: cleanUser,
          password: cleanPass,
        }),
      });
      const data = (await res.json()) as SessionState & { error?: string };
      if (!res.ok) {
        setStatusKind('error');
        setStatusMessage(data.error || 'Login gagal');
        return;
      }

      onLoginSuccess({
        role: data.role,
        member: data.member ?? null,
        kasir: data.kasir ?? null,
      });
    } catch (err) {
      setStatusKind('error');
      setStatusMessage(
        `Database Error: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formTitle = isRegisterMode
    ? isMemberLogin
      ? 'DAFTAR MEMBER BARU'
      : 'DAFTAR KASIR BARU'
    : isMemberLogin
    ? 'LOGIN MEMBER'
    : 'LOGIN KASIR';

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#FAF6F0] text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA] md:flex-row">
      {/* Left Brand Panel */}
      <aside className="flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#D9321F] via-[#961E11] to-[#541B0D] px-6 py-8 text-center dark:from-[#9E2113] dark:via-[#63180D] dark:to-[#361008] md:w-[400px] md:shrink-0 md:p-10 lg:w-[420px]">
        <div className="flex h-[96px] w-[96px] items-center justify-center rounded-full border-[2.5px] border-[#F7C644] bg-[#FFF8EE] shadow-lg sm:h-[108px] sm:w-[108px]">
          <img
            src="/logo.png"
            alt="Rock Pizza Logo"
            className="h-[68px] w-[68px] object-contain sm:h-[76px] sm:w-[76px]"
          />
        </div>

        <div className="space-y-1">
          <h1 className="text-[28px] font-bold tracking-wide text-[#FFFDF9] sm:text-[32px]">
            ROCK PIZZA
          </h1>
          <p className="text-[13px] font-bold text-[#FDE3A7]">
            Point of Sale &amp; Member Loyalty System
          </p>
        </div>

        <hr className="w-[180px] border-[#FDE3A7]/35" />

        <p className="max-w-[290px] text-[12.5px] leading-relaxed text-[#FCECDD]">
          Seluruh kebutuhan restoran dalam satu aplikasi. Mudah digunakan,
          cepat, dan efisien
        </p>
      </aside>

      {/* Right Auth Area */}
      <main className="relative flex flex-1 items-center justify-center p-5 sm:p-8">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute right-4 top-4 rounded-full border border-[#DECDB8] bg-white px-3.5 py-1.5 text-xs font-bold text-[#5C2412] shadow-sm transition hover:border-[#D9321F] hover:bg-[#FFF4E4] hover:text-[#D9321F] dark:border-[#4D3B31] dark:bg-[#2A201B] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#382A23] sm:right-6 sm:top-6"
        >
          {buttonText}
        </button>

        {!showForm ? (
          <div className="mt-8 w-full max-w-[430px] rounded-[18px] border-[1.5px] border-[#E4D6C4] bg-white px-6 py-8 shadow-[0_12px_32px_rgba(61,22,10,0.10)] dark:border-[#3D2F27] dark:bg-[#211A16] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] sm:mt-0 sm:px-8">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="space-y-1">
                <h2 className="text-[22px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
                  Selamat Datang
                </h2>
                <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
                  {isMobilePhone
                    ? 'Silakan masuk menggunakan akun Member Anda'
                    : 'Silakan pilih jenis akun untuk melanjutkan'}
                </p>
              </div>

              <div className="flex w-full flex-col gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openLoginForm(true)}
                  className="flex min-h-[66px] w-full items-center gap-3.5 rounded-xl border-[1.5px] border-[#F4BFB5] bg-[#FFF3EF] px-4 py-2.5 text-left transition hover:border-[#D9321F] hover:bg-[#FFE6DF] dark:border-[#6B2C24] dark:bg-[#311B18] dark:hover:border-[#EB4A36] dark:hover:bg-[#3E211D]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#F4BFB5] bg-[#FDE0D8] dark:border-[#8C3B30] dark:bg-[#4D241E]">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 fill-[#C92A18] dark:fill-[#FF9E8F]"
                    >
                      <path d={SVG_PATHS.USER} />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#B52616] dark:text-[#FF9585]">
                      Masuk sebagai Member
                    </div>
                    <div className="text-[11px] text-[#7F261A] dark:text-[#E0B4AC]">
                      Cek poin aktif, tukar voucher &amp; riwayat pesanan
                    </div>
                  </div>
                  <span className="text-base font-bold text-[#B52616] dark:text-[#FF9585]">
                    →
                  </span>
                </button>

                {!isMobilePhone && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <hr className="flex-1 border-[#E7DAC9] dark:border-[#3D2F27]" />
                      <span className="text-[11.5px] font-bold text-[#8A6F5E] dark:text-[#BFA999]">
                        atau
                      </span>
                      <hr className="flex-1 border-[#E7DAC9] dark:border-[#3D2F27]" />
                    </div>

                    <button
                      type="button"
                      onClick={() => openLoginForm(false)}
                      className="flex min-h-[66px] w-full items-center gap-3.5 rounded-xl border-[1.5px] border-[#E7CE9F] bg-[#FDF7EC] px-4 py-2.5 text-left transition hover:border-[#D97724] hover:bg-[#FBF0D9] dark:border-[#5C4430] dark:bg-[#2D221A] dark:hover:border-[#F7C644] dark:hover:bg-[#3A2B20]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E7CE9F] bg-[#FAE7C4] dark:border-[#7D5D36] dark:bg-[#453322]">
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5 fill-[#6E2D12] dark:fill-[#F7C644]"
                        >
                          <path d={SVG_PATHS.RECEIPT} />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#4A1D0E] dark:text-[#FDE3A7]">
                          Masuk sebagai Kasir
                        </div>
                        <div className="text-[11px] text-[#7A573B] dark:text-[#CBB6A4]">
                          Input transaksi kasir &amp; manajemen restoran
                        </div>
                      </div>
                      <span className="text-base font-bold text-[#4A1D0E] dark:text-[#FDE3A7]">
                        →
                      </span>
                    </button>
                  </>
                )}
              </div>

              <span className="pt-1 text-[11.5px] text-[#8A6F5E] dark:text-[#BFA999]">
                By Ivan, Billy &amp; Rocky
              </span>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-8 w-full max-w-[430px] rounded-[18px] border-[1.5px] border-[#E4D6C4] bg-white px-6 py-7 shadow-[0_12px_32px_rgba(61,22,10,0.10)] dark:border-[#3D2F27] dark:bg-[#211A16] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] sm:mt-0 sm:px-8"
          >
            <div className="flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-lg border border-[#D9C8B4] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
                >
                  ← Kembali
                </button>
                <h2 className="text-center text-[15px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
                  {formTitle}
                </h2>
                <div className="w-[65px]" />
              </div>

              <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

              <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[125px_1fr]">
                {isRegisterMode && isMemberLogin && (
                  <>
                    <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                      Nama Pelanggan:
                    </label>
                    <input
                      type="text"
                      value={namaMember}
                      onChange={(e) => setNamaMember(e.target.value)}
                      placeholder="Masukkan nama lengkap"
                      autoFocus
                      className="rp-input w-full"
                    />
                  </>
                )}

                <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                  {isMemberLogin
                    ? 'ID Member:'
                    : isRegisterMode
                    ? 'Nama Kasir:'
                    : 'Username:'}
                </label>
                <input
                  type="text"
                  readOnly={isMemberLogin && isRegisterMode}
                  value={username}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUsername(
                      isMemberLogin ? enforceMemberIdPrefix(val) : val
                    );
                  }}
                  placeholder={
                    isMemberLogin
                      ? 'MBR-0001'
                      : isRegisterMode
                      ? 'Username kasir baru'
                      : 'Masukkan username'
                  }
                  autoFocus={!isRegisterMode || !isMemberLogin}
                  className={`${
                    isMemberLogin && isRegisterMode ? 'rp-readonly' : 'rp-input'
                  } w-full`}
                />

                <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                  Password:
                </label>
                <PasswordInput
                  value={password}
                  onChange={setPassword}
                  placeholder="Masukkan password"
                />

                {isRegisterMode && (
                  <>
                    <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                      Konfirmasi:
                    </label>
                    <PasswordInput
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      placeholder="Ulangi password"
                    />
                  </>
                )}

                {isRegisterMode && !isMemberLogin && (
                  <>
                    <label className="text-[11px] font-bold text-[#B52616] dark:text-[#FF8E80]">
                      User Pengelola:
                    </label>
                    <input
                      type="text"
                      value={pengelolaUser}
                      onChange={(e) => setPengelolaUser(e.target.value)}
                      placeholder="Username pengelola"
                      className="rp-input w-full"
                    />

                    <label className="text-[11px] font-bold text-[#B52616] dark:text-[#FF8E80]">
                      Pass Pengelola:
                    </label>
                    <PasswordInput
                      value={pengelolaPass}
                      onChange={setPengelolaPass}
                      placeholder="Password pengelola"
                    />
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full rounded-lg bg-[#D9321F] py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B52616] disabled:opacity-60 dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
              >
                {submitting
                  ? 'Memproses...'
                  : isRegisterMode
                  ? 'Daftar Sekarang'
                  : 'Sign In'}
              </button>

              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11.5px]">
                <span className="text-[#8A6F5E] dark:text-[#BFA999]">
                  {isRegisterMode
                    ? isMemberLogin
                      ? 'Sudah terdaftar sebagai member?'
                      : 'Sudah terdaftar sebagai kasir?'
                    : isMemberLogin
                    ? 'Belum terdaftar sebagai member?'
                    : 'Belum terdaftar sebagai kasir?'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleMode()}
                  className="font-bold text-[#D9321F] hover:text-[#A82012] hover:underline dark:text-[#F7C644] dark:hover:text-[#FFE18A]"
                >
                  {isRegisterMode ? 'Login disini!' : 'Daftar disini!'}
                </button>
              </div>

              {statusMessage && (
                <p
                  className={`text-center text-[11.5px] font-bold ${
                    statusKind === 'success'
                      ? 'text-[#38802E] dark:text-[#70D465]'
                      : 'text-[#C92A18] dark:text-[#FF8274]'
                  }`}
                >
                  {statusMessage}
                </p>
              )}
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
