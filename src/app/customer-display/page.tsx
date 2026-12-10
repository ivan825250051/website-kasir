'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import {
  DEFAULT_CUSTOMER_DISPLAY_STATE,
  notifyDisplayAlive,
  notifyDisplayClosed,
  pingKasirTab,
  publishCustomerDisplayState,
  readCustomerDisplayState,
  readLastKasirHeartbeat,
  subscribeCustomerDisplayState,
  type CustomerDisplayControlType,
  type CustomerDisplayState,
} from '@/lib/customerDisplaySync';
import { formatRupiah } from '@/lib/format';

export default function CustomerDisplayPage() {
  const [state, setState] = useState<CustomerDisplayState>(
    DEFAULT_CUSTOMER_DISPLAY_STATE
  );
  const [isSessionClosed, setIsSessionClosed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrisImgFailed, setQrisImgFailed] = useState(false);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedAtRef = useRef<number>(Date.now());
  const hadOpenerRef = useRef<boolean>(false);
  const kasirSeenRef = useRef<boolean>(false);
  const lastKasirAliveRef = useRef<number>(Date.now());
  const closedRef = useRef<boolean>(false);
  const unloadCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unloadPingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogPingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  useEffect(() => {
    const syncFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  useEffect(() => {
    document.title = 'Rock Pizza - Layar Pelanggan';
    const initialState = readCustomerDisplayState();
    setState(initialState);

    mountedAtRef.current = Date.now();
    const hasOpener = Boolean(window.opener);
    hadOpenerRef.current = hasOpener;
    const initialHeartbeat = readLastKasirHeartbeat();
    const kasirRecentlyAlive =
      initialHeartbeat > 0 && Date.now() - initialHeartbeat < 10000;

    kasirSeenRef.current =
      hasOpener || initialState.kasirActive || kasirRecentlyAlive;
    lastKasirAliveRef.current =
      initialHeartbeat > 0 ? initialHeartbeat : Date.now();

    notifyDisplayAlive();
    const displayAliveInterval = window.setInterval(() => {
      if (!closedRef.current) {
        notifyDisplayAlive();
      }
    }, 1500);

    const handlePageHide = () => {
      notifyDisplayClosed();
    };
    window.addEventListener('pagehide', handlePageHide);

    const clearUnloadTimers = () => {
      if (unloadCheckTimerRef.current) {
        clearTimeout(unloadCheckTimerRef.current);
        unloadCheckTimerRef.current = null;
      }
      if (unloadPingTimerRef.current) {
        clearTimeout(unloadPingTimerRef.current);
        unloadPingTimerRef.current = null;
      }
    };

    const clearWatchdogPingTimer = () => {
      if (watchdogPingTimerRef.current) {
        clearTimeout(watchdogPingTimerRef.current);
        watchdogPingTimerRef.current = null;
      }
    };

    const hasLiveOpener = () => {
      if (!hadOpenerRef.current) return false;
      try {
        return Boolean(window.opener && !window.opener.closed);
      } catch {
        return false;
      }
    };

    const closeSelf = () => {
      if (closedRef.current) return;
      closedRef.current = true;
      clearUnloadTimers();
      clearWatchdogPingTimer();
      notifyDisplayClosed();
      setIsSessionClosed(true);
      try {
        window.close();
      } catch {
        // ignore if browser blocks window.close()
      }
      try {
        window.open('', '_self');
        window.close();
      } catch {
        // fallback handled by isSessionClosed UI
      }
    };

    const onControl = (type: CustomerDisplayControlType, at: number) => {
      if (closedRef.current) return;

      if (type === 'CLOSE') {
        if (at >= mountedAtRef.current - 500 || at === 0) {
          closeSelf();
        }
        return;
      }

      if (type === 'KASIR_ACTIVE') {
        kasirSeenRef.current = true;
        lastKasirAliveRef.current = Math.max(
          lastKasirAliveRef.current,
          at,
          Date.now()
        );
        clearUnloadTimers();
        clearWatchdogPingTimer();
        return;
      }

      if (type === 'KASIR_UNLOADING') {
        kasirSeenRef.current = true;
        const unloadStartedAt = Math.max(at, Date.now());
        clearUnloadTimers();

        unloadPingTimerRef.current = setTimeout(() => {
          pingKasirTab();
        }, 200);

        unloadCheckTimerRef.current = setTimeout(() => {
          const latestHb = readLastKasirHeartbeat();
          if (
            lastKasirAliveRef.current < unloadStartedAt &&
            latestHb < unloadStartedAt
          ) {
            closeSelf();
          }
        }, 900);
      }
    };

    const unsub = subscribeCustomerDisplayState((next) => {
      if (next.kasirActive) {
        kasirSeenRef.current = true;
      }
      if (next.mode === 'SUCCESS' && next.items.length > 0) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        publishCustomerDisplayState({ mode: 'BRANDING' });
        setState({ ...next, mode: 'BRANDING' });
        return;
      }
      setState(next);
    }, onControl);

    pingKasirTab();

    const openerPoll = window.setInterval(() => {
      if (closedRef.current) return;
      if (hadOpenerRef.current) {
        try {
          if (!window.opener || window.opener.closed) {
            closeSelf();
          }
        } catch {
          // ignore if opener closed mid-check
        }
      }
    }, 250);

    const watchdogInterval = window.setInterval(() => {
      if (closedRef.current || !kasirSeenRef.current || hasLiveOpener()) {
        return;
      }
      const latestHb = readLastKasirHeartbeat();
      if (latestHb > lastKasirAliveRef.current) {
        lastKasirAliveRef.current = latestHb;
      }
      if (Date.now() - lastKasirAliveRef.current > 4000) {
        if (!watchdogPingTimerRef.current) {
          const pingSentAt = Date.now();
          pingKasirTab();
          watchdogPingTimerRef.current = setTimeout(() => {
            watchdogPingTimerRef.current = null;
            const newestHb = readLastKasirHeartbeat();
            if (
              lastKasirAliveRef.current < pingSentAt &&
              newestHb < pingSentAt
            ) {
              closeSelf();
            }
          }, 700);
        }
      }
    }, 2000);

    return () => {
      unsub();
      clearUnloadTimers();
      clearWatchdogPingTimer();
      window.clearInterval(displayAliveInterval);
      window.removeEventListener('pagehide', handlePageHide);
      window.clearInterval(openerPoll);
      window.clearInterval(watchdogInterval);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Auto-reset SUCCESS mode after 4.5s matching CustomerDisplayWindow.java (does NOT reset on updatedAt)
  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (state.mode === 'SUCCESS') {
      timerRef.current = setTimeout(() => {
        publishCustomerDisplayState({ mode: 'BRANDING' });
      }, 4500);
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [state.mode]);

  // Draw fallback QRIS canvas if /qris.png fails to load
  useEffect(() => {
    if (!qrisImgFailed || !fallbackCanvasRef.current) return;
    const canvas = fallbackCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 220, 220);

    const drawFinder = (x: number, y: number, size: number) => {
      ctx.fillStyle = '#2C1810';
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + 7, y + 7, size - 14, size - 14);
      ctx.fillStyle = '#2C1810';
      ctx.fillRect(x + 14, y + 14, size - 28, size - 28);
    };

    drawFinder(14, 14, 48);
    drawFinder(158, 14, 48);
    drawFinder(14, 158, 48);

    const cell = 8;
    ctx.fillStyle = '#2C1810';
    for (let r = 0; r < 18; r++) {
      for (let c = 0; c < 18; c++) {
        const x = 38 + c * cell;
        const y = 38 + r * cell;
        if (
          (x < 68 && y < 68) ||
          (x > 150 && y < 68) ||
          (x < 68 && y > 150)
        ) {
          continue;
        }
        if ((r * 7 + c * 13 + (r ^ c)) % 3 === 0) {
          ctx.fillRect(x, y, cell - 1, cell - 1);
        }
      }
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(66, 94, 88, 32);
    ctx.strokeStyle = '#D9321F';
    ctx.lineWidth = 2;
    ctx.strokeRect(66, 94, 88, 32);

    ctx.fillStyle = '#D9321F';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QRIS', 110, 116);
  }, [qrisImgFailed, state.mode]);

  const requestFullscreen = () => {
    try {
      void document.documentElement.requestFullscreen?.();
    } catch {
      // ignore fullscreen errors
    }
  };

  if (isSessionClosed) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#FAF6F0] p-6 text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA]">
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-[18px] border border-[#E6DAC8] bg-white p-8 text-center shadow-sm dark:border-[#3A2D26] dark:bg-[#211A16]">
          <img
            src="/logo.png"
            alt="Rock Pizza Logo"
            className="h-20 w-auto object-contain"
          />
          <span className="rounded-full bg-[#D9321F]/10 px-4 py-1 text-xs font-bold tracking-wide text-[#D9321F] dark:bg-[#E33E2B]/15 dark:text-[#FF7868]">
            LAYAR PELANGGAN DITUTUP
          </span>
          <h1 className="text-xl font-extrabold text-[#3D1D12] dark:text-[#FAF3EA]">
            Sesi Kasir Telah Berakhir
          </h1>
          <p className="text-sm text-[#6E5649] dark:text-[#B9A79B]">
            Layar pelanggan ditutup otomatis karena kasir telah logout atau tab
            kasir ditutup. Jika tab tidak tertutup otomatis oleh kebijakan
            browser, silakan tutup tab ini secara manual.
          </p>
          <button
            type="button"
            onClick={() => {
              try {
                window.close();
              } catch {
                // ignore if browser blocks window.close()
              }
            }}
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#D9321F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#B82515]"
          >
            <Icon name="CLOSE" className="h-4 w-4" />
            <span>Tutup Tab Ini</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col gap-4 bg-[#FAF6F0] p-4 text-[#2C1810] dark:bg-[#16110F] dark:text-[#FAF3EA] lg:h-[100dvh] lg:flex-row lg:p-5">
      {/* Left Mode Panel */}
      <div className="flex w-full shrink-0 lg:w-[420px]">
        {state.mode === 'QRIS' ? (
          <div className="flex w-full flex-col items-center justify-center gap-3.5 rounded-[18px] border-2 border-[#D9321F] bg-white p-6 text-center dark:border-[#E33E2B] dark:bg-[#211A16]">
            <span className="rounded-full bg-[#D9321F] px-4 py-1.5 text-[13px] font-bold text-white">
              SCAN QRIS UNTUK MEMBAYAR
            </span>
            <h2 className="text-base font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
              ROCK PIZZA RESTORAN
            </h2>

            <div className="flex h-[250px] w-[250px] items-center justify-center rounded-xl border-[1.5px] border-[#DFCEB8] bg-white p-2.5">
              {!qrisImgFailed ? (
                <img
                  src="/qris.png"
                  alt="QRIS Rock Pizza"
                  onError={() => setQrisImgFailed(true)}
                  className="h-[230px] w-[230px] object-contain"
                />
              ) : (
                <canvas ref={fallbackCanvasRef} width={220} height={220} />
              )}
            </div>

            <span className="text-[11px] font-bold text-[#7D6252] dark:text-[#BFA999]">
              TOTAL PEMBAYARAN
            </span>
            <span className="text-[26px] font-bold text-[#38802E] dark:text-[#70D465]">
              {formatRupiah(state.qrisTotalHarga)}
            </span>
            <p className="whitespace-pre-line text-xs text-[#755B4C] dark:text-[#BFA999]">
              {`${
                state.qrisInfoPelanggan || 'Pelanggan Umum'
              }\nNo. Transaksi: ${state.qrisIdTransaksi || '-'}`}
            </p>
            <div className="w-full rounded-lg bg-[#F5ECE1] px-3 py-2 text-[11px] font-bold text-[#5C3D2E] dark:bg-[#2E231D] dark:text-[#E3D3C3]">
              Mendukung GoPay, OVO, DANA, ShopeePay, dan Mobile Banking
            </div>
          </div>
        ) : state.mode === 'SUCCESS' ? (
          <div className="flex w-full flex-col items-center justify-center gap-4 rounded-[18px] border-2 border-[#8FD185] bg-[#EFF9ED] p-8 text-center dark:border-[#46993B] dark:bg-[#182916]">
            <div className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-[#3F8C35] text-white">
              <Icon name="CHECK" className="h-11 w-11" />
            </div>
            <h2 className="text-xl font-bold text-[#2B6B23] dark:text-[#7FE075]">
              PEMBAYARAN BERHASIL
            </h2>
            <p className="whitespace-pre-line text-[13px] font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
              {`Total Dibayar: ${formatRupiah(
                state.successTotalHarga
              )}\nNo. Transaksi: ${state.successIdTransaksi || '-'}`}
            </p>
            <p className="whitespace-pre-line text-[13px] text-[#755B4C] dark:text-[#BFA999]">
              {
                'Terima kasih telah berkunjung ke Rock Pizza!\nPesanan Anda sedang diproses'
              }
            </p>
          </div>
        ) : (
          <div className="flex w-full flex-col items-center justify-center gap-4 rounded-[18px] bg-[linear-gradient(to_bottom_right,#D9321F,#961E11_58%,#541B0D)] p-8 text-center dark:bg-[linear-gradient(to_bottom_right,#9E2113,#63180D_58%,#361008)]">
            <div className="flex h-[108px] w-[108px] items-center justify-center rounded-full border-[2.5px] border-[#F7C644] bg-[#FFF8EE] shadow-lg">
              <img
                src="/logo.png"
                alt="Rock Pizza Logo"
                className="h-[76px] w-[76px] object-contain"
              />
            </div>
            <h1 className="text-[32px] font-bold text-[#FFFDF9]">ROCK PIZZA</h1>
            <p className="text-base font-bold text-[#FDE3A7]">
              Selamat Datang!
            </p>
            <hr className="w-[200px] border-[#FDE3A7]/35" />
            <p className="max-w-[310px] whitespace-pre-line text-[12.5px] leading-relaxed text-[#FCECDD]">
              {
                'Silakan periksa rincian pesanan Anda pada daftar di sebelah kanan\n\nKode QRIS pembayaran akan muncul di layar ini saat transaksi siap dibayar'
              }
            </p>
          </div>
        )}
      </div>

      {/* Right Cart Panel */}
      <div className="rp-card flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
            DAFTAR KERANJANG PESANAN
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#F1E7DA] px-3 py-1 text-[13px] font-bold text-[#5C3D2E] dark:bg-[#2F241E] dark:text-[#E3D3C3]">
              {state.totalItems} Item
            </span>
            {state.customerName && state.customerName.trim() !== '' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DFB3] bg-[#E6F4E3] px-3 py-1 text-[13px] font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]">
                <Icon name="USER" className="h-3.5 w-3.5" />
                <span>{state.customerName.trim()}</span>
              </span>
            )}
            {!isFullscreen && (
              <button
                type="button"
                onClick={requestFullscreen}
                title="Tampilan Layar Penuh"
                aria-label="Layar Penuh"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D9C8B4] bg-white text-[#5C3D2E] transition hover:border-[#D9321F] hover:text-[#D9321F] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E3D3C3]"
              >
                <Icon name="FULLSCREEN" className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="hidden grid-cols-[1fr_125px_75px_135px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-4 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] sm:grid">
          <span>Nama Menu</span>
          <span className="text-center">Harga</span>
          <span className="text-center">Qty</span>
          <span className="text-center">Subtotal</span>
        </div>

        <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2.5 dark:border-[#3A2C25] dark:bg-[#1B1512]">
          {state.items.length === 0 ? (
            <div className="whitespace-pre-line px-4 py-9 text-center text-sm text-[#7D6252] dark:text-[#BFA999]">
              {
                'Belum ada pesanan\nSilakan sampaikan pesanan Anda kepada kasir'
              }
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {state.items.map((item, idx) => (
                <div
                  key={`${item.namaMenu}-${idx}`}
                  className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-2.5 dark:border-[#3D2F27] dark:bg-[#241C18] sm:grid sm:grid-cols-[1fr_125px_75px_135px] sm:items-center sm:gap-2.5"
                >
                  <div className="rp-readonly text-[13px]">{item.namaMenu}</div>
                  <div className="rp-readonly text-center text-[13px]">
                    {formatRupiah(item.hargaSatuan)}
                  </div>
                  <div className="rp-readonly text-center text-[13px]">
                    {item.qty}
                  </div>
                  <div
                    className={
                      item.isVoucher
                        ? 'rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-[13px] font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                        : 'rp-readonly text-center text-[13px]'
                    }
                  >
                    {item.isVoucher ? 'GRATIS' : formatRupiah(item.subtotal)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

        <div className="px-1.5 pt-1">
          <div className="text-xs font-bold text-[#7D6252] dark:text-[#BFA999]">
            TOTAL PEMBAYARAN
          </div>
          <div className="text-[28px] font-bold text-[#38802E] dark:text-[#70D465]">
            {formatRupiah(state.totalHarga)}
          </div>
        </div>
      </div>
    </div>
  );
}
