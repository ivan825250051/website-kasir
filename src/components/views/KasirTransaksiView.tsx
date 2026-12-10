'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QrisConfirmModal } from '@/components/modals/QrisConfirmModal';
import { ReceiptModal } from '@/components/modals/ReceiptModal';
import { WebcamScannerModal } from '@/components/modals/WebcamScannerModal';
import { ComboSelect, type ComboOption } from '@/components/ui/ComboSelect';
import { Icon } from '@/components/ui/Icon';
import { MemberIdInput } from '@/components/ui/MemberIdInput';
import { NumberStepper } from '@/components/ui/NumberStepper';
import {
  closeCustomerDisplayWindow,
  openCustomerDisplayWindow,
  publishCustomerDisplayState,
  subscribeDisplayPresence,
} from '@/lib/customerDisplaySync';
import {
  MEMBER_PREFIX,
  formatNumber,
  formatRupiah,
  isValidMemberId,
} from '@/lib/format';
import type { KasirDTO, MemberDTO, MenuDTO, StrukDTO, VoucherDTO } from '@/models/types';

interface CartEntry {
  key: string;
  menu: MenuDTO;
  qty: number;
  isVoucher: boolean;
  kodeVoucher?: string;
}

interface KasirTransaksiViewProps {
  kasir: KasirDTO;
  isActive?: boolean;
  onShowAlert: (title: string, msg: string) => void;
}

export function KasirTransaksiView({
  kasir,
  onShowAlert,
}: KasirTransaksiViewProps) {
  const [availableMenus, setAvailableMenus] = useState<MenuDTO[]>([]);
  const [displayOpen, setDisplayOpen] = useState(false);

  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [idMemberInput, setIdMemberInput] = useState('');
  const [activeMember, setActiveMember] = useState<MemberDTO | null>(null);
  const [namaPelanggan, setNamaPelanggan] = useState('');
  const [noMejaInput, setNoMejaInput] = useState('');
  const [memberInfoKind, setMemberInfoKind] = useState<
    'neutral' | 'info' | 'success' | 'danger'
  >('neutral');
  const [memberInfoText, setMemberInfoText] = useState(
    'Status: Pelanggan Umum (Non-Member)'
  );

  const [filterMenu, setFilterMenu] = useState('');
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [qtyInput, setQtyInput] = useState('1');

  const [kodeVoucherInput, setKodeVoucherInput] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [pendingQris, setPendingQris] = useState<{
    idTransaksi: string;
    infoPelanggan: string;
    totalHarga: number;
    payload: {
      idTransaksi: string;
      usernameKasir: string;
      isMember: boolean;
      idPelanggan: string | null;
      namaPelanggan: string;
      noMeja: number;
      items: {
        idMenu: string;
        namaMenu: string;
        hargaSatuan: number;
        jumlah: number;
        isVoucher: boolean;
      }[];
      claimedVoucherCodes: string[];
    };
  } | null>(null);
  const [submittingTrx, setSubmittingTrx] = useState(false);
  const [completedStruk, setCompletedStruk] = useState<StrukDTO | null>(null);

  const idMemberRef = useRef<HTMLInputElement | null>(null);
  const namaPelangganRef = useRef<HTMLInputElement | null>(null);
  const noMejaRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeDisplayPresence(setDisplayOpen);
  }, []);

  const refreshMenus = useCallback(async () => {
    try {
      const res = await fetch('/api/menus', { cache: 'no-store' });
      const data = (await res.json()) as {
        menus?: MenuDTO[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat menu');
      setAvailableMenus(
        (data.menus ?? []).filter((m) => m.statusTersedia)
      );
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [onShowAlert]);

  useEffect(() => {
    void refreshMenus();
  }, [refreshMenus]);

  const filteredMenus = useMemo(() => {
    const lower = filterMenu.trim().toLowerCase();
    if (!lower) return availableMenus;
    return availableMenus.filter(
      (m) =>
        m.nama.toLowerCase().includes(lower) ||
        m.id.toLowerCase().includes(lower)
    );
  }, [availableMenus, filterMenu]);

  useEffect(() => {
    if (filterMenu.trim()) {
      if (filteredMenus.length > 0) {
        setSelectedMenuId(filteredMenus[0].id);
      } else {
        setSelectedMenuId('');
      }
    }
  }, [filterMenu, filteredMenus]);

  const menuOptions: ComboOption<MenuDTO>[] = useMemo(
    () => filteredMenus.map((m) => ({ value: m.id, data: m })),
    [filteredMenus]
  );

  const { totalItems, totalHarga } = useMemo(() => {
    let items = 0;
    let total = 0;
    for (const e of cart) {
      items += e.qty;
      if (!e.isVoucher) {
        total += Math.round(e.menu.harga) * e.qty;
      }
    }
    return { totalItems: items, totalHarga: total };
  }, [cart]);

  // Live sync cart & nama pelanggan to Customer Display
  useEffect(() => {
    publishCustomerDisplayState({
      customerName: namaPelanggan,
      items: cart.map((entry) => {
        const displayNama = entry.isVoucher
          ? `${entry.menu.nama} (Voucher: ${entry.kodeVoucher})`
          : entry.menu.nama;
        const hargaSatuan = entry.isVoucher ? 0 : Math.round(entry.menu.harga);
        return {
          namaMenu: displayNama,
          hargaSatuan,
          qty: entry.qty,
          subtotal: hargaSatuan * entry.qty,
          isVoucher: entry.isVoucher,
        };
      }),
      totalItems,
      totalHarga,
    });
  }, [cart, namaPelanggan, totalHarga, totalItems]);

  const handleToggleDisplay = () => {
    if (displayOpen) {
      closeCustomerDisplayWindow();
    } else {
      openCustomerDisplayWindow();
    }
  };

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

  const handleToggleMember = (checked: boolean) => {
    setIsMember(checked);
    if (checked) {
      setIdMemberInput(MEMBER_PREFIX);
      setActiveMember(null);
      setNamaPelanggan('');
      setMemberInfoKind('info');
      setMemberInfoText(
        'Ketik 4 digit ID Member lalu tekan Enter atau klik Cari'
      );
      window.setTimeout(() => {
        focusField(idMemberRef.current, true);
      }, 10);
    } else {
      setActiveMember(null);
      setIdMemberInput('');
      setNamaPelanggan('');
      setMemberInfoKind('neutral');
      setMemberInfoText('Status: Pelanggan Umum (Non-Member)');
    }
  };

  const handleCariMember = async () => {
    const idCari = idMemberInput.trim().toUpperCase();
    if (!isValidMemberId(idCari)) {
      onShowAlert(
        'Format ID Member',
        'Masukkan 4 angka ID Member setelah MBR- (contoh: MBR-0001)!'
      );
      return;
    }

    try {
      const res = await fetch(
        `/api/members?id=${encodeURIComponent(idCari)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json()) as {
        member?: MemberDTO | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Gagal mencari member');

      if (data.member) {
        setActiveMember(data.member);
        setNamaPelanggan(data.member.nama);
        setMemberInfoKind('success');
        setMemberInfoText(
          `Member Ditemukan: ${data.member.nama} | Poin Aktif: ${formatNumber(
            data.member.poin
          )} Poin`
        );
      } else {
        setActiveMember(null);
        setNamaPelanggan('');
        setMemberInfoKind('danger');
        setMemberInfoText(`Member dengan ID ${idCari} tidak ditemukan!`);
      }
    } catch (err) {
      onShowAlert(
        'Database Error',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleTambahPesanan = () => {
    const selected =
      filteredMenus.find((m) => m.id === selectedMenuId) ?? null;
    if (!selected) {
      onShowAlert('Pilih Menu', 'Silakan pilih menu terlebih dahulu!');
      return;
    }

    const parsedQty = Number.parseInt(qtyInput.trim(), 10);
    const qty = Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1;

    setCart((prev) => {
      const idx = prev.findIndex(
        (e) =>
          !e.isVoucher && e.menu.id.toUpperCase() === selected.id.toUpperCase()
      );
      if (idx >= 0) {
        return prev.map((e, i) =>
          i === idx ? { ...e, qty: e.qty + qty } : e
        );
      }
      return [
        ...prev,
        {
          key: `MENU-${selected.id}-${Date.now()}`,
          menu: selected,
          qty,
          isVoucher: false,
        },
      ];
    });

    setQtyInput('1');
    setFilterMenu('');
    setSelectedMenuId('');
  };

  const klaimVoucherByKode = useCallback(
    async (rawKode: string) => {
      const cleanKode = rawKode.trim().toUpperCase();
      if (!cleanKode) {
        onShowAlert(
          'Kode Voucher Kosong',
          'Masukkan kode voucher atau gunakan tombol Scan Barcode!'
        );
        return;
      }

      const alreadyInCart = cart.some(
        (e) => e.isVoucher && e.kodeVoucher?.toUpperCase() === cleanKode
      );
      if (alreadyInCart) {
        onShowAlert(
          'Voucher Sudah Diklaim',
          `Kode voucher ${cleanKode} sudah ada di dalam keranjang!`
        );
        return;
      }

      try {
        const res = await fetch(
          `/api/vouchers?checkKode=${encodeURIComponent(cleanKode)}`,
          { cache: 'no-store' }
        );
        const data = (await res.json()) as {
          voucher?: VoucherDTO | null;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Gagal memeriksa voucher');

        if (!data.voucher) {
          onShowAlert(
            'Voucher Tidak Valid',
            `Voucher ${cleanKode} tidak ditemukan atau sudah pernah dipakai!`
          );
          return;
        }
        if (!data.voucher.menu) {
          onShowAlert(
            'Error Voucher',
            'Menu hadiah untuk voucher ini tidak ditemukan'
          );
          return;
        }

        setCart((prev) => [
          ...prev,
          {
            key: `VCR-${cleanKode}`,
            menu: data.voucher!.menu,
            qty: 1,
            isVoucher: true,
            kodeVoucher: cleanKode,
          },
        ]);
        setKodeVoucherInput('');
      } catch (err) {
        onShowAlert(
          'Database Error',
          err instanceof Error ? err.message : String(err)
        );
      }
    },
    [cart, onShowAlert]
  );

  const resetDataPelanggan = () => {
    setActiveMember(null);
    setIsMember(false);
    setIdMemberInput('');
    setNamaPelanggan('');
    setOrderType(null);
    setNoMejaInput('');
    setKodeVoucherInput('');
    setMemberInfoKind('neutral');
    setMemberInfoText('Status: Pelanggan Umum (Non-Member)');
  };

  const finalizeTransaction = async (
    payload: NonNullable<typeof pendingQris>['payload']
  ) => {
    setSubmittingTrx(true);
    try {
      const res = await fetch('/api/struk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        struk?: StrukDTO;
        updatedMember?: MemberDTO | null;
        error?: string;
      };
      if (!res.ok || !data.struk) {
        throw new Error(data.error || 'Transaksi Gagal');
      }

      setCart([]);
      resetDataPelanggan();
      setPendingQris(null);

      publishCustomerDisplayState({
        mode: 'SUCCESS',
        customerName: '',
        items: [],
        totalItems: 0,
        totalHarga: 0,
        successIdTransaksi: data.struk.idTransaksi,
        successTotalHarga: data.struk.totalHarga,
      });

      setCompletedStruk(data.struk);
    } catch (err) {
      publishCustomerDisplayState({ mode: 'BRANDING' });
      setPendingQris(null);
      onShowAlert(
        'Transaksi Gagal',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setSubmittingTrx(false);
    }
  };

  const handleProsesTransaksi = () => {
    if (cart.length === 0) {
      onShowAlert(
        'Keranjang Kosong',
        'Tambahkan minimal 1 pesanan ke dalam keranjang terlebih dahulu!'
      );
      return;
    }

    if (!orderType) {
      onShowAlert(
        'Tipe Pesanan Belum Dipilih',
        'Silakan pilih Tipe Pesanan (Dine In atau Takeaway) terlebih dahulu!'
      );
      return;
    }

    let noMeja = 0;
    if (orderType === 'DINE_IN') {
      const mejaText = noMejaInput.trim();
      if (!mejaText) {
        onShowAlert(
          'No Meja Wajib Diisi',
          'Silakan isi No Meja (antara 1 sampai 99) untuk Dine In!'
        );
        focusField(noMejaRef.current);
        return;
      }
      if (!/^\d+$/.test(mejaText)) {
        onShowAlert(
          'No Meja Tidak Valid',
          'No Meja harus berupa angka bulat 1 sampai 99!'
        );
        focusField(noMejaRef.current);
        return;
      }
      const parsed = Number.parseInt(mejaText, 10);
      if (parsed < 1 || parsed > 99) {
        onShowAlert(
          'No Meja Tidak Valid',
          'No Meja harus berada di antara 1 sampai 99!'
        );
        focusField(noMejaRef.current);
        return;
      }
      noMeja = parsed;
    }

    let finalNama = '';
    let finalIdPel: string | null = null;
    if (isMember) {
      if (!activeMember) {
        onShowAlert(
          'Member Belum Dipilih',
          'Klik tombol Cari untuk memverifikasi ID Member terlebih dahulu!'
        );
        focusField(idMemberRef.current, true);
        return;
      }
      finalNama = activeMember.nama;
      finalIdPel = activeMember.idPelanggan;
    } else {
      finalNama = namaPelanggan.trim();
      if (!finalNama) {
        onShowAlert(
          'Nama Pelanggan Kosong',
          'Silakan isi Nama Pelanggan terlebih dahulu!'
        );
        focusField(namaPelangganRef.current);
        return;
      }
    }

    const idTransaksi = `TRX-${Date.now()}`;
    const infoPelanggan =
      noMeja > 0 ? `${finalNama} (Meja ${noMeja})` : `${finalNama} (Takeaway)`;

    const payload = {
      idTransaksi,
      usernameKasir: kasir.username || 'kasir',
      isMember,
      idPelanggan: finalIdPel,
      namaPelanggan: finalNama,
      noMeja,
      items: cart.map((e) => ({
        idMenu: e.menu.id,
        namaMenu: e.isVoucher ? `${e.menu.nama} (Voucher)` : e.menu.nama,
        hargaSatuan: e.isVoucher ? 0 : Math.round(e.menu.harga),
        jumlah: e.qty,
        isVoucher: e.isVoucher,
      })),
      claimedVoucherCodes: cart
        .filter((e) => e.isVoucher && e.kodeVoucher)
        .map((e) => e.kodeVoucher!),
    };

    if (totalHarga > 0) {
      publishCustomerDisplayState({
        mode: 'QRIS',
        qrisIdTransaksi: idTransaksi,
        qrisInfoPelanggan: infoPelanggan,
        qrisTotalHarga: totalHarga,
      });
      setPendingQris({
        idTransaksi,
        infoPelanggan,
        totalHarga,
        payload,
      });
    } else {
      void finalizeTransaction(payload);
    }
  };

  const memberBadgeClass =
    memberInfoKind === 'success'
      ? 'border border-[#B9DFB3] bg-[#E6F4E3] text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
      : memberInfoKind === 'danger'
      ? 'border border-[#F5B7B1] bg-[#FDECEA] text-[#C92A18] dark:border-[#6E302A] dark:bg-[#3D1C19] dark:text-[#FF8E82]'
      : memberInfoKind === 'info'
      ? 'border border-[#F2C794] bg-[#FFF4E4] text-[#A84A10] dark:border-[#664627] dark:bg-[#382719] dark:text-[#F7C644]'
      : 'bg-[#F1E7DA] text-[#5C4334] dark:bg-[#2D221D] dark:text-[#CBB6A4]';

  return (
    <div className="flex h-full flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            TRANSAKSI KASIR
          </h1>
          <p className="text-xs text-[#755B4C] dark:text-[#BFA999]">
            Input pesanan pelanggan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleDisplay}
            className={
              displayOpen
                ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#9ED197] bg-[#E6F4E3] px-3.5 py-2 text-[12.5px] font-bold text-[#2E7326] transition hover:border-[#3F8C35] hover:bg-[#D7EDD3] dark:border-[#386B32] dark:bg-[#1D351A] dark:text-[#7FE075] dark:hover:border-[#53A848] dark:hover:bg-[#254521]'
                : 'inline-flex items-center gap-1.5 rounded-lg border border-[#D9C8B4] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#755B4C] transition hover:border-[#C4AE95] hover:bg-[#F4ECE1] hover:text-[#2C1810] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#BFA999] dark:hover:border-[#7A6050] dark:hover:bg-[#382B24] dark:hover:text-[#FAF3EA]'
            }
          >
            <Icon
              name={displayOpen ? 'MONITOR' : 'MONITOR_OFF'}
              className="h-4 w-4"
            />
            <span>
              {displayOpen ? 'Layar Pelanggan: ON' : 'Layar Pelanggan: OFF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void refreshMenus()}
            className="rounded-lg border border-[#D9C8B4] bg-white px-3.5 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
          >
            Refresh Menu
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-hidden lg:flex-row">
        {/* Left Inputs */}
        <div className="flex w-full shrink-0 flex-col gap-3 overflow-y-auto pr-1 lg:w-[390px]">
          {/* DATA PELANGGAN */}
          <div className="rp-card flex flex-col gap-2.5 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[13.5px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
                DATA PELANGGAN
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#2C1810] dark:text-[#FAF3EA]">
                <input
                  type="checkbox"
                  checked={isMember}
                  onChange={(e) => handleToggleMember(e.target.checked)}
                  className="h-4 w-4 accent-[#D9321F]"
                />
                Member
              </label>
            </div>
            <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

            <div className="grid grid-cols-[95px_1fr] items-center gap-2.5">
              <span className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                Tipe Pesanan:
              </span>
              <div className="flex items-center gap-4 text-xs font-bold">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="orderType"
                    checked={orderType === 'DINE_IN'}
                    onChange={() => setOrderType('DINE_IN')}
                    className="accent-[#D9321F]"
                  />
                  Dine In
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="orderType"
                    checked={orderType === 'TAKEAWAY'}
                    onChange={() => {
                      setOrderType('TAKEAWAY');
                      setNoMejaInput('');
                    }}
                    className="accent-[#D9321F]"
                  />
                  Takeaway
                </label>
              </div>

              <span className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                ID Member:
              </span>
              <div className="flex items-center gap-1.5">
                <MemberIdInput
                  ref={idMemberRef}
                  disabled={!isMember}
                  value={idMemberInput}
                  onChange={setIdMemberInput}
                  onEnter={() => void handleCariMember()}
                  placeholder="MBR-0001"
                  className="rp-input min-w-0 flex-1 disabled:opacity-55"
                />
                <button
                  type="button"
                  disabled={!isMember}
                  onClick={() => void handleCariMember()}
                  className="rounded-lg bg-[#D9321F] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#B52616] disabled:opacity-50 dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
                >
                  Cari
                </button>
              </div>

              <span className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                Pelanggan:
              </span>
              <input
                ref={namaPelangganRef}
                type="text"
                readOnly={isMember}
                value={namaPelanggan}
                onChange={(e) => setNamaPelanggan(e.target.value)}
                placeholder="Nama pelanggan"
                className={`${isMember ? 'rp-readonly' : 'rp-input'} w-full`}
              />

              <span className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                No Meja:
              </span>
              <input
                ref={noMejaRef}
                type="text"
                inputMode="numeric"
                disabled={orderType !== 'DINE_IN'}
                value={noMejaInput}
                onChange={(e) =>
                  setNoMejaInput(e.target.value.replace(/\D/g, '').slice(0, 2))
                }
                placeholder={
                  orderType == null
                    ? 'Pilih Dine In / Takeaway'
                    : orderType === 'TAKEAWAY'
                    ? 'Takeaway'
                    : 'Masukkan angka 1-99'
                }
                className="rp-input w-full disabled:opacity-55"
              />
            </div>

            <div
              className={`flex items-start gap-1.5 rounded-[7px] px-2.5 py-2 text-xs font-bold ${memberBadgeClass}`}
            >
              {memberInfoKind === 'success' && (
                <Icon name="CHECK_CIRCLE" className="mt-[1px] h-4 w-4" />
              )}
              {memberInfoKind === 'danger' && (
                <Icon name="ERROR" className="mt-[1px] h-4 w-4" />
              )}
              <span className="min-w-0 break-words">{memberInfoText}</span>
            </div>
          </div>

          {/* TAMBAH PESANAN MENU */}
          <div className="rp-card flex flex-col gap-2.5 p-4">
            <span className="text-[13.5px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
              TAMBAH PESANAN MENU
            </span>
            <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                Cari / Pilih Menu:
              </label>
              <input
                type="text"
                value={filterMenu}
                onChange={(e) => setFilterMenu(e.target.value)}
                placeholder="Ketik nama menu untuk menyaring..."
                className="rp-input w-full"
              />
              <ComboSelect
                options={menuOptions}
                value={selectedMenuId}
                onChange={setSelectedMenuId}
                placeholder="-- Pilih Menu Restoran --"
                listFormatter={(m) =>
                  `${m.id} - ${m.nama} (${formatRupiah(m.harga)})`
                }
                buttonFormatter={(m) => `${m.nama} — ${formatRupiah(m.harga)}`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#5C3D2E] dark:text-[#E3D3C3]">
                  Jumlah:
                </span>
                <NumberStepper
                  value={qtyInput}
                  onChange={setQtyInput}
                  step={1}
                  minValue={1}
                  maxDigits={3}
                  grow={false}
                />
              </div>
              <button
                type="button"
                onClick={handleTambahPesanan}
                className="rounded-lg bg-[#3F8C35] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
              >
                + Tambah Pesanan
              </button>
            </div>
          </div>

          {/* KLAIM VOUCHER HADIAH */}
          <div className="rp-card flex flex-col gap-2.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
                KLAIM VOUCHER HADIAH
              </span>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#F2C794] bg-[#FFF4E4] px-2.5 py-1 text-[11.5px] font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#4C3420]"
              >
                <Icon name="CAMERA" className="h-3.5 w-3.5" />
                <span>Scan Barcode</span>
              </button>
            </div>
            <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={kodeVoucherInput}
                onChange={(e) => setKodeVoucherInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void klaimVoucherByKode(kodeVoucherInput);
                  }
                }}
                placeholder="VCR-XXXX-XXXX"
                className="rp-input min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={() => void klaimVoucherByKode(kodeVoucherInput)}
                className="rounded-lg bg-[#F7C644] px-3.5 py-2 text-xs font-bold text-[#3D160A] transition hover:bg-[#E6B12A]"
              >
                Klaim Voucher
              </button>
            </div>
          </div>
        </div>

        {/* Right Cart Panel */}
        <div className="rp-card flex min-h-[360px] flex-1 flex-col gap-2.5 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#3D1D12] dark:text-[#FAF3EA]">
              DAFTAR KERANJANG PESANAN
            </span>
            <span className="rounded-full bg-[#F1E7DA] px-3 py-1 text-[13px] font-bold text-[#5C3D2E] dark:bg-[#2F241E] dark:text-[#E3D3C3]">
              {totalItems} Item
            </span>
          </div>

          <div className="hidden grid-cols-[1fr_110px_115px_120px_45px] items-center gap-2.5 rounded-[10px] border border-[#DFCEB8] bg-[#EFE5D8] px-4 py-2.5 text-[12.5px] font-bold text-[#4A2516] dark:border-[#42332B] dark:bg-[#2B221D] dark:text-[#F3E2CE] md:grid">
            <span>Nama Menu</span>
            <span className="text-center">Harga</span>
            <span className="text-center">Qty</span>
            <span className="text-center">Subtotal</span>
            <span className="text-center">Hapus</span>
          </div>

          <div className="flex-1 overflow-y-auto rounded-xl border border-[#E3D4C1] bg-[#F6EFE6] p-2 dark:border-[#3A2C25] dark:bg-[#1B1512]">
            {cart.length === 0 ? (
              <div className="whitespace-pre-line p-6 text-center text-[13px] text-[#7D6252] dark:text-[#BFA999]">
                {
                  'Keranjang pesanan masih kosong\nSilakan pilih menu atau scan barcode voucher'
                }
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {cart.map((entry) => {
                  const displayNama = entry.isVoucher
                    ? `${entry.menu.nama} (Voucher: ${entry.kodeVoucher})`
                    : entry.menu.nama;
                  const hargaSatuan = entry.isVoucher
                    ? 0
                    : Math.round(entry.menu.harga);
                  const subtotal = hargaSatuan * entry.qty;

                  return (
                    <div
                      key={entry.key}
                      className="flex flex-col gap-2 rounded-[10px] border border-[#E7DACA] bg-white p-2.5 transition hover:border-[#E08236] hover:bg-[#FFFBF5] dark:border-[#3D2F27] dark:bg-[#241C18] dark:hover:bg-[#2B211C] md:grid md:grid-cols-[1fr_110px_115px_120px_45px] md:items-center md:gap-2.5"
                    >
                      <div className="rp-readonly truncate text-xs">
                        {displayNama}
                      </div>
                      <div className="rp-readonly text-center text-xs">
                        {formatRupiah(hargaSatuan)}
                      </div>

                      <div className="flex items-center justify-center gap-1">
                        {entry.isVoucher ? (
                          <div className="rp-readonly w-11 text-center text-xs">
                            {entry.qty}
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((c) =>
                                    c.key === entry.key && c.qty > 1
                                      ? { ...c, qty: c.qty - 1 }
                                      : c
                                  )
                                )
                              }
                              className="h-7 w-7 rounded-md border border-[#D8C5AF] bg-[#EFE5D8] text-xs font-bold text-[#3D160A] hover:bg-[#D9321F] hover:text-white dark:border-[#524036] dark:bg-[#352923] dark:text-[#FAF3EA]"
                            >
                              -
                            </button>
                            <div className="rp-readonly w-11 text-center text-xs">
                              {entry.qty}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((c) =>
                                    c.key === entry.key
                                      ? { ...c, qty: c.qty + 1 }
                                      : c
                                  )
                                )
                              }
                              className="h-7 w-7 rounded-md border border-[#D8C5AF] bg-[#EFE5D8] text-xs font-bold text-[#3D160A] hover:bg-[#D9321F] hover:text-white dark:border-[#524036] dark:bg-[#352923] dark:text-[#FAF3EA]"
                            >
                              +
                            </button>
                          </>
                        )}
                      </div>

                      <div
                        className={
                          entry.isVoucher
                            ? 'rounded-[7px] border border-[#B9DFB3] bg-[#E6F4E3] px-2.5 py-1.5 text-center text-xs font-bold text-[#2E7326] dark:border-[#33612D] dark:bg-[#1D351A] dark:text-[#7FE075]'
                            : 'rp-readonly text-center text-xs'
                        }
                      >
                        {entry.isVoucher ? 'GRATIS' : formatRupiah(subtotal)}
                      </div>

                      <div className="flex justify-end md:justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.filter((c) => c.key !== entry.key)
                            )
                          }
                          aria-label="Hapus item"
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
            )}
          </div>

          <hr className="border-[#E7DAC9] dark:border-[#3D2F27]" />

          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
            <div>
              <span className="block text-[11px] font-bold text-[#7D6252] dark:text-[#BFA999]">
                TOTAL PEMBAYARAN
              </span>
              <span className="text-2xl font-bold text-[#38802E] dark:text-[#70D465]">
                {formatRupiah(totalHarga)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCart([])}
                className="rounded-lg border border-[#D9C8B4] bg-white px-4 py-2 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
              >
                Reset Keranjang
              </button>
              <button
                type="button"
                disabled={submittingTrx}
                onClick={handleProsesTransaksi}
                className="rounded-lg bg-[#D9321F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#B52616] disabled:opacity-60 dark:bg-[#E33E2B] dark:hover:bg-[#C92E1C]"
              >
                Bayar &amp; Cetak Struk
              </button>
            </div>
          </div>
        </div>
      </div>

      <WebcamScannerModal
        isOpen={scannerOpen}
        onShowAlert={onShowAlert}
        onDetected={(decoded) => {
          setKodeVoucherInput(decoded);
          void klaimVoucherByKode(decoded);
        }}
        onClose={() => setScannerOpen(false)}
      />

      <QrisConfirmModal
        isOpen={Boolean(pendingQris)}
        displayOpen={displayOpen}
        totalHarga={pendingQris?.totalHarga ?? 0}
        infoPelanggan={pendingQris?.infoPelanggan ?? ''}
        idTransaksi={pendingQris?.idTransaksi ?? ''}
        submitting={submittingTrx}
        onConfirm={() => {
          if (pendingQris) {
            void finalizeTransaction(pendingQris.payload);
          }
        }}
        onCancel={() => {
          publishCustomerDisplayState({ mode: 'BRANDING' });
          setPendingQris(null);
        }}
      />

      <ReceiptModal
        struk={completedStruk}
        onClose={() => setCompletedStruk(null)}
      />
    </div>
  );
}
