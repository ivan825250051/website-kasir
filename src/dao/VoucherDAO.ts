import { nullableString, query, withTransaction } from '@/utils/db';
import type { MemberDTO, MenuDTO, VoucherDTO } from '@/models/types';
import { mapPelangganRow } from './PersonDAO';

let ownerColumnChecked = false;

interface VoucherDetailRow {
  kode_voucher: string;
  is_used: boolean | null;
  id_pelanggan: string | null;
  id: string;
  menu_nama: string;
  harga: number;
  deskripsi: string | null;
  status_tersedia: boolean | null;
  kategori: string | null;
  daftar_menu: string | null;
  nama: string | null;
  no_meja: number | null;
  poin: number | null;
  akumulasi_poin: number | null;
}

export interface VoucherBatchInputRow {
  originalKode?: string | null;
  originalMenuId?: string | null;
  kodeVoucher: string;
  idMenu: string;
}

const BASE_VOUCHER_SELECT = `
  SELECT v.kode_voucher, v.is_used, v.id_pelanggan,
         m.id, m.nama AS menu_nama, m.harga, m.deskripsi, m.status_tersedia,
         ms.kategori, mp.daftar_menu,
         p.nama, p.no_meja, p.poin, p.akumulasi_poin
  FROM public.voucher v
  JOIN public.menu m ON UPPER(v.id_menu) = UPPER(m.id)
  LEFT JOIN public.menu_satuan ms ON m.id = ms.id_menu
  LEFT JOIN public.menu_paket mp ON m.id = mp.id_menu
  LEFT JOIN public.pelanggan p ON UPPER(v.id_pelanggan) = UPPER(p.id_pelanggan)
`;

function mapVoucherDetailRow(row: VoucherDetailRow): VoucherDTO {
  const isPaket = row.id.toUpperCase().startsWith('P') || row.daftar_menu != null;
  const menu: MenuDTO = {
    id: row.id,
    nama: row.menu_nama,
    harga: Math.round(Number(row.harga ?? 0)),
    deskripsi: row.deskripsi ?? '',
    statusTersedia: Boolean(row.status_tersedia ?? false),
    tipe: isPaket ? 'Paket' : 'Satuan',
    kategori: isPaket ? '' : (row.kategori ?? ''),
    daftarMenu: isPaket ? (row.daftar_menu ?? '') : '',
  };

  return {
    kodeVoucher: row.kode_voucher,
    idMenu: row.id,
    menu,
    isUsed: Boolean(row.is_used),
    idPelanggan: row.id_pelanggan ? row.id_pelanggan.trim() : null,
    namaPelanggan: row.nama ?? null,
  };
}

export class VoucherDAO {
  public async ensureOwnerColumn(): Promise<void> {
    if (ownerColumnChecked) return;
    ownerColumnChecked = true;
    try {
      await query(
        `ALTER TABLE public.voucher ADD COLUMN IF NOT EXISTS id_pelanggan character varying(32)`
      );
    } catch {
      // ignore if permissions restrict ALTER
    }
  }

  public async getAllVouchers(): Promise<VoucherDTO[]> {
    await this.ensureOwnerColumn();
    const res = await query<VoucherDetailRow>(
      `${BASE_VOUCHER_SELECT} ORDER BY v.kode_voucher ASC`
    );
    return res.rows.map(mapVoucherDetailRow);
  }

  public async getVouchersByMember(idPelanggan: string): Promise<VoucherDTO[]> {
    if (!idPelanggan || !idPelanggan.trim()) {
      return [];
    }
    await this.ensureOwnerColumn();
    const res = await query<VoucherDetailRow>(
      `${BASE_VOUCHER_SELECT}
       WHERE UPPER(TRIM(COALESCE(v.id_pelanggan, ''))) = UPPER($1)
       ORDER BY v.kode_voucher ASC`,
      [idPelanggan.trim()]
    );
    return res.rows.map(mapVoucherDetailRow);
  }

  public async findAvailableByKode(
    kodeVoucher: string
  ): Promise<VoucherDTO | null> {
    await this.ensureOwnerColumn();
    const res = await query<VoucherDetailRow>(
      `${BASE_VOUCHER_SELECT}
       WHERE UPPER(v.kode_voucher) = UPPER($1) AND COALESCE(v.is_used, false) = false`,
      [kodeVoucher.trim()]
    );
    const row = res.rows[0];
    return row ? mapVoucherDetailRow(row) : null;
  }

  public async saveAndUpdateVouchers(
    rows: VoucherBatchInputRow[]
  ): Promise<number> {
    await this.ensureOwnerColumn();
    return withTransaction(async (client) => {
      let updatedCount = 0;
      for (const row of rows) {
        const kode = String(row.kodeVoucher ?? '').trim();
        const idMenu = String(row.idMenu ?? '').trim();
        const oldKode = row.originalKode ? String(row.originalKode).trim() : '';
        const oldMenuId = row.originalMenuId
          ? String(row.originalMenuId).trim()
          : '';

        if (!oldKode) {
          await client.query(
            `INSERT INTO public.voucher (kode_voucher, id_menu, is_used, id_pelanggan)
             VALUES ($1, $2, false, $3)`,
            [kode, idMenu, nullableString(null)]
          );
          updatedCount++;
        } else if (!oldMenuId || oldMenuId.toUpperCase() !== idMenu.toUpperCase()) {
          await client.query(
            `UPDATE public.voucher SET id_menu = $1 WHERE kode_voucher = $2`,
            [idMenu, oldKode]
          );
          updatedCount++;
        }
      }
      return updatedCount;
    });
  }

  public async tukarPoinKeVoucher(
    idPelanggan: string,
    idMenu: string
  ): Promise<{ voucher: VoucherDTO; member: MemberDTO }> {
    await this.ensureOwnerColumn();
    return withTransaction(async (client) => {
      const memRes = await client.query<{
        id_pelanggan: string;
        nama: string;
        no_meja: number | null;
        poin: number | null;
        akumulasi_poin: number | null;
      }>(
        `SELECT id_pelanggan, nama, no_meja, poin, akumulasi_poin
         FROM public.pelanggan
         WHERE UPPER(id_pelanggan) = UPPER($1)
         FOR UPDATE`,
        [idPelanggan.trim()]
      );
      const memRow = memRes.rows[0];
      if (!memRow) {
        throw new Error('Sesi member tidak ditemukan, Silakan login ulang');
      }

      const menuRes = await client.query<{
        id: string;
        nama: string;
        harga: number;
        deskripsi: string | null;
        status_tersedia: boolean | null;
        kategori: string | null;
        daftar_menu: string | null;
      }>(
        `SELECT m.id, m.nama, m.harga, m.deskripsi, m.status_tersedia, ms.kategori, mp.daftar_menu
         FROM public.menu m
         LEFT JOIN public.menu_satuan ms ON m.id = ms.id_menu
         LEFT JOIN public.menu_paket mp ON m.id = mp.id_menu
         WHERE m.id = $1`,
        [idMenu.trim()]
      );
      const menuRow = menuRes.rows[0];
      if (!menuRow) {
        throw new Error('Menu yang dipilih tidak ditemukan.');
      }
      if (!menuRow.status_tersedia) {
        throw new Error(`Menu ${menuRow.nama} sedang tidak tersedia.`);
      }

      const poinDimiliki = Number(memRow.poin ?? 0);
      const poinDitukar = Math.round(Number(menuRow.harga ?? 0));
      if (poinDimiliki < poinDitukar) {
        throw new Error(
          `Poin aktif Anda (${poinDimiliki.toLocaleString(
            'id-ID'
          )} Poin) belum mencukupi untuk menukar ${
            menuRow.nama
          } (${poinDitukar.toLocaleString('id-ID')} Poin)`
        );
      }

      const sisaPoin = poinDimiliki - poinDitukar;
      await client.query(
        `UPDATE public.pelanggan SET poin = $1 WHERE id_pelanggan = $2`,
        [sisaPoin, memRow.id_pelanggan]
      );

      let kodeVoucher = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const rand4 = 1000 + Math.floor(Math.random() * 9000);
        const candidate = `VCR-${menuRow.id}-${rand4}`.toUpperCase();
        const exists = await client.query(
          `SELECT 1 FROM public.voucher WHERE UPPER(kode_voucher) = UPPER($1)`,
          [candidate]
        );
        if (exists.rows.length === 0) {
          kodeVoucher = candidate;
          break;
        }
      }
      if (!kodeVoucher) {
        kodeVoucher = `VCR-${menuRow.id}-${Date.now().toString().slice(-4)}`.toUpperCase();
      }

      await client.query(
        `INSERT INTO public.voucher (kode_voucher, id_menu, is_used, id_pelanggan)
         VALUES ($1, $2, false, $3)`,
        [kodeVoucher, menuRow.id, memRow.id_pelanggan.trim()]
      );

      const isPaket =
        menuRow.id.toUpperCase().startsWith('P') || menuRow.daftar_menu != null;
      const menuDto: MenuDTO = {
        id: menuRow.id,
        nama: menuRow.nama,
        harga: Math.round(Number(menuRow.harga ?? 0)),
        deskripsi: menuRow.deskripsi ?? '',
        statusTersedia: Boolean(menuRow.status_tersedia ?? false),
        tipe: isPaket ? 'Paket' : 'Satuan',
        kategori: isPaket ? '' : (menuRow.kategori ?? ''),
        daftarMenu: isPaket ? (menuRow.daftar_menu ?? '') : '',
      };

      const memberDto = mapPelangganRow({
        ...memRow,
        poin: sisaPoin,
      });

      const voucherDto: VoucherDTO = {
        kodeVoucher,
        idMenu: menuRow.id,
        menu: menuDto,
        isUsed: false,
        idPelanggan: memRow.id_pelanggan.trim(),
        namaPelanggan: memRow.nama,
      };

      return { voucher: voucherDto, member: memberDto };
    });
  }

  public async deleteVoucher(kodeVoucher: string): Promise<void> {
    await query(`DELETE FROM public.voucher WHERE kode_voucher = $1`, [
      kodeVoucher,
    ]);
  }
}
