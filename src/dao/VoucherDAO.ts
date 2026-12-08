import { nullableString, query, withTransaction } from '@/lib/db';
import type { MemberDTO, MenuDTO, VoucherDTO } from '@/models/types';
import { MenuDAO } from './MenuDAO';
import { mapPelangganRow } from './PersonDAO';

let ownerColumnChecked = false;

interface VoucherJoinRow {
  kode_voucher: string;
  id_menu: string;
  is_used: boolean | null;
  id_pelanggan: string | null;
  nama: string | null;
  no_meja: number | null;
  poin: number | null;
  akumulasi_poin: number | null;
}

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

export class VoucherDAO {
  private readonly menuDAO = new MenuDAO();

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
    const allMenus = await this.menuDAO.getAllMenu();
    const menuMap = new Map<string, MenuDTO>();
    for (const m of allMenus) {
      menuMap.set(m.id.toUpperCase(), m);
    }

    const res = await query<VoucherJoinRow>(`
      SELECT v.kode_voucher, v.id_menu, v.is_used, v.id_pelanggan,
             p.nama, p.no_meja, p.poin, p.akumulasi_poin
      FROM public.voucher v
      LEFT JOIN public.pelanggan p ON UPPER(v.id_pelanggan) = UPPER(p.id_pelanggan)
      ORDER BY v.kode_voucher ASC
    `);

    const list: VoucherDTO[] = [];
    for (const row of res.rows) {
      const m = row.id_menu ? menuMap.get(row.id_menu.toUpperCase()) : undefined;
      if (m) {
        list.push({
          kodeVoucher: row.kode_voucher,
          idMenu: row.id_menu,
          menu: m,
          isUsed: Boolean(row.is_used),
          idPelanggan: row.id_pelanggan ? row.id_pelanggan.trim() : null,
          namaPelanggan: row.nama ?? null,
        });
      }
    }
    return list;
  }

  public async findAvailableByKode(kodeVoucher: string): Promise<VoucherDTO | null> {
    await this.ensureOwnerColumn();
    const res = await query<VoucherDetailRow>(
      `SELECT v.kode_voucher, v.is_used, v.id_pelanggan,
              m.id, m.nama AS menu_nama, m.harga, m.deskripsi, m.status_tersedia,
              ms.kategori, mp.daftar_menu,
              p.nama, p.no_meja, p.poin, p.akumulasi_poin
       FROM public.voucher v
       JOIN public.menu m ON UPPER(v.id_menu) = UPPER(m.id)
       LEFT JOIN public.menu_satuan ms ON m.id = ms.id_menu
       LEFT JOIN public.menu_paket mp ON m.id = mp.id_menu
       LEFT JOIN public.pelanggan p ON UPPER(v.id_pelanggan) = UPPER(p.id_pelanggan)
       WHERE UPPER(v.kode_voucher) = UPPER($1) AND v.is_used = false`,
      [kodeVoucher.trim()]
    );

    const row = res.rows[0];
    if (!row) return null;

    const isPaket = row.id.toUpperCase().startsWith('P') || row.daftar_menu != null;
    const menu: MenuDTO = {
      id: row.id,
      nama: row.menu_nama,
      harga: Math.round(Number(row.harga ?? 0)),
      deskripsi: row.deskripsi ?? '',
      statusTersedia: Boolean(row.status_tersedia ?? true),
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

  public async saveVoucher(v: {
    kodeVoucher: string;
    idMenu: string;
    isUsed?: boolean;
    idPelanggan?: string | null;
  }): Promise<void> {
    await this.ensureOwnerColumn();
    await query(
      `INSERT INTO public.voucher (kode_voucher, id_menu, is_used, id_pelanggan)
       VALUES ($1, $2, $3, $4)`,
      [
        v.kodeVoucher.trim(),
        v.idMenu.trim(),
        Boolean(v.isUsed ?? false),
        nullableString(v.idPelanggan),
      ]
    );
  }

  public async updateVoucherMenu(kodeVoucher: string, newIdMenu: string): Promise<void> {
    await query(
      `UPDATE public.voucher SET id_menu = $1 WHERE kode_voucher = $2`,
      [newIdMenu.trim(), kodeVoucher]
    );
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
          `Poin aktif Anda (${poinDimiliki.toLocaleString('id-ID')} Poin) belum mencukupi untuk menukar ${menuRow.nama} (${poinDitukar.toLocaleString('id-ID')} Poin)`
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
        statusTersedia: Boolean(menuRow.status_tersedia ?? true),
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

  public async tandaiVoucherTerpakai(kodeVoucher: string): Promise<void> {
    await query(
      `UPDATE public.voucher SET is_used = true WHERE UPPER(kode_voucher) = UPPER($1)`,
      [kodeVoucher.trim()]
    );
  }

  public async deleteVoucher(kodeVoucher: string): Promise<void> {
    await query(`DELETE FROM public.voucher WHERE kode_voucher = $1`, [kodeVoucher]);
  }
}
