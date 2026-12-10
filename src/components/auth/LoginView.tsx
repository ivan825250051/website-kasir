'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Icon, StatusMessage, type StatusState } from '@/components/ui/Icon';
import { MemberIdInput } from '@/components/ui/MemberIdInput';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { MEMBER_PREFIX, isValidMemberId } from '@/lib/format';
import type { SessionState } from '@/models/types';

interface LoginViewProps {
  isMobilePhone: boolean;
  onLoginSuccess: (session: SessionState) => void;
}

export function LoginView({ isMobilePhone, onLoginSuccess }: LoginViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [isMemberLogin, setIsMemberLogin] = useState(true);
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  const [username, setUsername] = useState('');
  const [namaMember, setNamaMember] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pengelolaUser, setPengelolaUser] = useState('');
  const [pengelolaPass, setPengelolaPass] = useState('');

  const [passwordResetSignal, setPasswordResetSignal] = useState(0);
  const [status, setStatus] = useState<StatusState | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const memberIdRef = useRef<HTMLInputElement | null>(null);
  const kasirUsernameRef = useRef<HTMLInputElement | null>(null);
  const namaMemberRef = useRef<HTMLInputElement | null>(null);

  const focusField = (
    el: HTMLInputElement | null,
    moveCaretToEnd = false
  ) => {
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      if (moveCaretToEnd) {
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // ignore
        }
      }
    });
  };

  // Enforce member-only on HP
  useEffect(() => {
    if (isMobilePhone && showForm && !isMemberLogin) {
      setShowForm(false);
      setIsMemberLogin(true);
      setIsRegisterMode(false);
      setStatus(null);
      setPasswordResetSignal((n) => n + 1);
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
    setStatus(null);
    clearFields(memberMode);
    setPasswordResetSignal((n) => n + 1);
    setShowForm(true);
    window.setTimeout(() => {
      if (memberMode) {
        focusField(memberIdRef.current, true);
      } else {
        focusField(kasirUsernameRef.current, false);
      }
    }, 10);
  };

  const handleBack = () => {
    if (isRegisterMode) {
      openLoginForm(isMemberLogin);
      return;
    }
    setShowForm(false);
    setStatus(null);
    clearFields(false);
    setPasswordResetSignal((n) => n + 1);
  };

  const handleToggleMode = async () => {
    const nextReg = !isRegisterMode;
    if (!nextReg) {
      openLoginForm(isMemberLogin);
      return;
    }

    setIsRegisterMode(true);
    setStatus(null);
    clearFields(isMemberLogin);
    setPasswordResetSignal((n) => n + 1);

    if (isMemberLogin) {
      window.setTimeout(() => {
        focusField(namaMemberRef.current, false);
      }, 10);
      try {
        const res = await fetch('/api/members?nextId=1', { cache: 'no-store' });
        const data = (await res.json()) as { nextId?: string };
        setUsername(data.nextId || 'MBR-0001');
      } catch {
        setUsername('MBR-0001');
      }
    } else {
      window.setTimeout(() => {
        focusField(kasirUsernameRef.current, false);
      }, 10);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (isMemberLogin && !isValidMemberId(cleanUser)) {
      setStatus({
        kind: 'error',
        text: 'Masukkan 4 angka ID Member setelah MBR- (contoh: MBR-0001)!',
      });
      focusField(memberIdRef.current, true);
      return;
    }

    if (!cleanUser || !cleanPass) {
      setStatus({
        kind: 'error',
        text: 'ID/Username dan Password wajib diisi!',
      });
      return;
    }

    setSubmitting(true);
    setStatus(null);

    try {
      if (isRegisterMode) {
        const cleanConfirm = confirmPassword.trim();

        if (isMemberLogin) {
          const cleanNama = namaMember.trim();
          if (!cleanNama || !cleanConfirm) {
            setStatus({
              kind: 'error',
              text: 'Nama Member dan Konfirmasi Password wajib diisi!',
            });
            return;
          }
          if (cleanPass !== cleanConfirm) {
            setStatus({
              kind: 'error',
              text: 'Konfirmasi password member tidak cocok!',
            });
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
            setStatus({
              kind: 'error',
              text: data.error || 'Gagal daftar member',
            });
            return;
          }

          const finalId = data.id || cleanUser;
          setIsRegisterMode(false);
          clearFields(true);
          setUsername(finalId);
          setPasswordResetSignal((n) => n + 1);
          setStatus({
            kind: 'success',
            text:
              data.message ||
              `Member berhasil terdaftar dengan ID: ${finalId}! Silakan Sign In`,
          });
          window.setTimeout(() => {
            focusField(memberIdRef.current, true);
          }, 10);
          return;
        }

        // Kasir registration (PC only)
        const cleanPengUser = pengelolaUser.trim();
        const cleanPengPass = pengelolaPass.trim();
        if (!cleanConfirm || !cleanPengUser || !cleanPengPass) {
          setStatus({
            kind: 'error',
            text: 'Semua kolom termasuk otorisasi Pengelola wajib diisi!',
          });
          return;
        }
        if (cleanPass !== cleanConfirm) {
          setStatus({
            kind: 'error',
            text: 'Konfirmasi password kasir tidak cocok!',
          });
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
          setStatus({
            kind: 'error',
            text: data.error || 'Gagal daftar kasir',
          });
          return;
        }

        setIsRegisterMode(false);
        clearFields(false);
        setUsername(cleanUser);
        setPasswordResetSignal((n) => n + 1);
        setStatus({
          kind: 'success',
          text: data.message || 'Kasir berhasil didaftarkan! Silakan Sign In',
        });
        window.setTimeout(() => {
          focusField(kasirUsernameRef.current, true);
        }, 10);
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
        setStatus({
          kind: 'error',
          text: data.error || 'Login gagal',
        });
        return;
      }

      onLoginSuccess({
        role: data.role,
        member: data.member ?? null,
        kasir: data.kasir ?? null,
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        text: `Database Error: ${err instanceof Error ? err.message : String(err)}`,
      });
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
    <div className="flex min-h-[100dvh] w-full flex-col bg-[#FAF6F0] text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA] md:flex-row">
      {/* Left Brand Panel */}
      <aside className="flex flex-col items-center justify-center gap-3 bg-[linear-gradient(to_bottom_right,#D9321F,#961E11_58%,#541B0D)] px-5 py-6 text-center dark:bg-[linear-gradient(to_bottom_right,#9E2113,#63180D_58%,#361008)] md:w-[400px] md:shrink-0 md:gap-4 md:p-10 lg:w-[420px]">
        <div className="flex h-[82px] w-[82px] items-center justify-center rounded-full border-[2.5px] border-[#F7C644] bg-[#FFF8EE] shadow-lg sm:h-[108px] sm:w-[108px]">
          <img
            src="/logo.png"
            alt="Rock Pizza Logo"
            className="h-[58px] w-[58px] object-contain sm:h-[76px] sm:w-[76px]"
          />
        </div>

        <div className="space-y-1">
          <h1 className="text-[26px] font-bold tracking-wide text-[#FFFDF9] sm:text-[32px]">
            ROCK PIZZA
          </h1>
          <p className="text-[12.5px] font-bold text-[#FDE3A7] sm:text-[13px]">
            Point of Sale &amp; Member Loyalty System
          </p>
        </div>

        <hr className="w-[160px] border-[#FDE3A7]/35 sm:w-[180px]" />

        <p className="max-w-[290px] text-[12px] leading-relaxed text-[#FCECDD] sm:text-[12.5px]">
          Seluruh kebutuhan restoran dalam satu aplikasi. Mudah digunakan,
          cepat, dan efisien
        </p>
      </aside>

      {/* Right Auth Area */}
      <main className="relative flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
        <div className="mb-3 flex w-full max-w-[430px] justify-end md:mb-0 md:w-auto md:max-w-none md:absolute md:right-6 md:top-6">
          <ThemeToggleButton />
        </div>

        {!showForm ? (
          <div className="w-full max-w-[430px] rounded-[18px] border-[1.5px] border-[#E4D6C4] bg-white px-5 py-7 shadow-[0_12px_32px_rgba(61,22,10,0.10)] dark:border-[#3D2F27] dark:bg-[#211A16] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] sm:px-8 sm:py-8">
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
                    <Icon
                      name="USER"
                      className="h-5 w-5 text-[#C92A18] dark:text-[#FF9E8F]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#B52616] dark:text-[#FF9585]">
                      Masuk sebagai Member
                    </div>
                    <div className="text-[11px] text-[#7F261A] dark:text-[#E0B4AC]">
                      Cek poin aktif, tukar voucher &amp; riwayat pesanan
                    </div>
                  </div>
                  <Icon
                    name="CHEVRON_RIGHT"
                    className="h-5 w-5 text-[#B52616] dark:text-[#FF9585]"
                  />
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
                        <Icon
                          name="RECEIPT"
                          className="h-5 w-5 text-[#6E2D12] dark:text-[#F7C644]"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#4A1D0E] dark:text-[#FDE3A7]">
                          Masuk sebagai Kasir
                        </div>
                        <div className="text-[11px] text-[#7A573B] dark:text-[#CBB6A4]">
                          Input transaksi kasir &amp; manajemen restoran
                        </div>
                      </div>
                      <Icon
                        name="CHEVRON_RIGHT"
                        className="h-5 w-5 text-[#4A1D0E] dark:text-[#FDE3A7]"
                      />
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
            className="w-full max-w-[430px] rounded-[18px] border-[1.5px] border-[#E4D6C4] bg-white px-5 py-6 shadow-[0_12px_32px_rgba(61,22,10,0.10)] dark:border-[#3D2F27] dark:bg-[#211A16] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] sm:px-8 sm:py-7"
          >
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D9C8B4] bg-white px-2.5 py-1 text-[11.5px] font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
                >
                  <Icon name="ARROW_BACK" className="h-3.5 w-3.5" />
                  <span>Kembali</span>
                </button>
                <h2 className="min-w-0 truncate text-center text-[15px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
                  {formTitle}
                </h2>
                <div className="w-[72px]" aria-hidden="true" />
              </div>

              <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

              <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[125px_1fr]">
                {isRegisterMode && isMemberLogin && (
                  <>
                    <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                      Nama Pelanggan:
                    </label>
                    <input
                      ref={namaMemberRef}
                      type="text"
                      value={namaMember}
                      onChange={(e) => setNamaMember(e.target.value)}
                      placeholder="Masukkan nama lengkap"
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
                {isMemberLogin && !isRegisterMode ? (
                  <MemberIdInput
                    ref={memberIdRef}
                    value={username}
                    onChange={setUsername}
                    placeholder="MBR-0001"
                    className="rp-input w-full"
                  />
                ) : (
                  <input
                    ref={
                      isMemberLogin && isRegisterMode
                        ? undefined
                        : kasirUsernameRef
                    }
                    type="text"
                    readOnly={isMemberLogin && isRegisterMode}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      isMemberLogin
                        ? 'MBR-0001'
                        : isRegisterMode
                        ? 'Username kasir baru'
                        : 'Masukkan username'
                    }
                    className={`${
                      isMemberLogin && isRegisterMode ? 'rp-readonly' : 'rp-input'
                    } w-full`}
                  />
                )}

                <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                  Password:
                </label>
                <PasswordInput
                  value={password}
                  onChange={setPassword}
                  placeholder="Masukkan password"
                  resetSignal={passwordResetSignal}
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
                      resetSignal={passwordResetSignal}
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
                      resetSignal={passwordResetSignal}
                    />
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 min-h-[44px] w-full rounded-lg bg-[#D9321F] py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B52616] disabled:opacity-60 dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
              >
                {isRegisterMode ? 'Daftar Sekarang' : 'Sign In'}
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

              {status && (
                <div className="flex justify-center">
                  <StatusMessage
                    status={status}
                    className="justify-center text-center text-[11.5px]"
                  />
                </div>
              )}
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
