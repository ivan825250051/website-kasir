import { nullablePositiveInt, nullableString, query, withTransaction } from '@/utils/db';
import {
  ItemPesanan,
  Kasir,
  MenuSatuan,
  Pelanggan,
  Struk,
} from '@/models/domain';
import type { ItemPesananDTO, MemberDTO, StrukDTO } from '@/models/types';
import { mapPelangganRow } from './PersonDAO';

let sudahDiambilColumnChecked = false;

interface StrukDbRow {
  id_transaksi: string;
  waktu_str: string | null;
  username_kasir: string;
  id_pelanggan: string | null;
  nama_pelanggan: string;
  no_meja: number;
  is_member: boolean;
  total_harga: number;
  poin_didapat: number | null;
  sudah_diambil: boolean | null;
}

interface ItemPesananDbRow {
  id_transaksi: string;
  id_menu: string;
  nama_menu: string;
  harga_satuan: number;
  jumlah: number;
  subtotal: number;
}

export interface SimpanStrukInput {
  idTransaksi?: string;
  usernameKasir: string;
  isMember: boolean;
  idPelanggan?: string | null;
  namaPelanggan: string;
  noMeja: number;
  items: {
    idMenu: string;
    namaMenu: string;
    hargaSatuan: number;
    jumlah: number;
    isVoucher?: boolean;
  }[];
  claimedVoucherCodes?: string[];
}

const BASE_STRUK_SELECT = `
  SELECT id_transaksi,
         to_char(waktu, 'YYYY-MM-DD HH24:MI:SS') AS waktu_str,
         username_kasir, id_pelanggan, nama_pelanggan,
         no_meja, is_member, total_harga, poin_didapat,
         COALESCE(sudah_diambil, false) AS sudah_diambil
  FROM public.struk
`;

export class StrukDAO {
  public async ensureSudahDiambilColumn(): Promise<void> {
    if (sudahDiambilColumnChecked) return;
    sudahDiambilColumnChecked = true;
    try {
      await query(
        `ALTER TABLE public.struk ADD COLUMN IF NOT EXISTS sudah_diambil boolean DEFAULT false`
      );
    } catch {
      // ignore if permissions restrict ALTER
    }
  }

  public async simpanStruk(
    input: SimpanStrukInput
  ): Promise<{ struk: StrukDTO; updatedMember: MemberDTO | null }> {
    await this.ensureSudahDiambilColumn();

    const rawId = input.idTransaksi ? String(input.idTransaksi).trim() : '';
    const idTransaksi = /^TRX-\d+$/.test(rawId) ? rawId : `TRX-${Date.now()}`;

    const kasir = new Kasir(input.usernameKasir || 'kasir');
    const cleanIdPel =
      input.isMember &&
      input.idPelanggan &&
      input.idPelanggan.trim() !== '' &&
      input.idPelanggan.trim() !== '-'
        ? input.idPelanggan.trim()
        : '-';
    const pelanggan = new Pelanggan(
      cleanIdPel,
      input.namaPelanggan.trim(),
      '',
      Math.max(0, Math.trunc(input.noMeja)),
      0,
      0
    );

    const itemModels = input.items.map((entry) => {
      const harga = entry.isVoucher ? 0 : Number(entry.hargaSatuan);
      const nama = entry.isVoucher
        ? entry.namaMenu.endsWith('(Voucher)')
          ? entry.namaMenu
          : `${entry.namaMenu} (Voucher)`
        : entry.namaMenu;
      const menu = new MenuSatuan(
        entry.idMenu,
        nama,
        harga,
        '',
        entry.isVoucher ? 'Voucher' : '',
        true
      );
      return new ItemPesanan(menu, Math.max(1, Math.trunc(entry.jumlah)));
    });

    const strukModel = new Struk(
      kasir,
      pelanggan,
      itemModels,
      undefined,
      idTransaksi
    );

    const totalHarga = strukModel.getTotalHarga();
    const poinDidapat = strukModel.getPoinDidapat();
    const isMember = strukModel.isPelangganMember();

    const uniqueVouchers = Array.from(
      new Set(
        (input.claimedVoucherCodes ?? [])
          .map((k) => (k ? k.trim().toUpperCase() : ''))
          .filter(Boolean)
      )
    );

    const updatedMember = await withTransaction(async (client) => {
      for (const kode of uniqueVouchers) {
        const vRes = await client.query(
          `UPDATE public.voucher SET is_used = true
           WHERE UPPER(kode_voucher) = UPPER($1) AND COALESCE(is_used, false) = false`,
          [kode]
        );
        if ((vRes.rowCount ?? 0) === 0) {
          throw new Error(
            `Voucher ${kode} sudah digunakan atau tidak valid!`
          );
        }
      }

      const insertStrukRes = await client.query<{ waktu_str: string }>(
        `INSERT INTO public.struk
           (id_transaksi, waktu, username_kasir, id_pelanggan, nama_pelanggan, no_meja, is_member, total_harga, poin_didapat)
         VALUES ($1, CURRENT_TIMESTAMP, $2, $3, $4, $5, $6, $7, $8)
         RETURNING to_char(waktu, 'YYYY-MM-DD HH24:MI:SS') AS waktu_str`,
        [
          idTransaksi,
          kasir.getUsername(),
          nullableString(isMember ? cleanIdPel : null),
          pelanggan.getNama(),
          Math.max(0, Math.trunc(pelanggan.getNoMeja())),
          isMember,
          totalHarga,
          poinDidapat,
        ]
      );

      const dbWaktu = insertStrukRes.rows[0]?.waktu_str;
      if (dbWaktu) {
        (strukModel as unknown as { waktu: string }).waktu = dbWaktu;
      }

      for (const item of itemModels) {
        await client.query(
          `INSERT INTO public.item_pesanan
             (id_transaksi, id_menu, nama_menu, harga_satuan, jumlah, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            idTransaksi,
            item.getMenu().getId(),
            item.getNamaMenu(),
            item.getHargaSatuan(),
            item.getJumlah(),
            item.getSubtotal(),
          ]
        );
      }

      if (isMember) {
        const updMemRes = await client.query<{
          id_pelanggan: string;
          nama: string;
          no_meja: number | null;
          poin: number | null;
          akumulasi_poin: number | null;
        }>(
          `UPDATE public.pelanggan
           SET no_meja = $1,
               poin = COALESCE(poin, 0) + $2,
               akumulasi_poin = COALESCE(akumulasi_poin, 0) + $2
           WHERE UPPER(id_pelanggan) = UPPER($3)
           RETURNING id_pelanggan, nama, no_meja, poin, akumulasi_poin`,
          [nullablePositiveInt(pelanggan.getNoMeja()), poinDidapat, cleanIdPel]
        );
        if (updMemRes.rows[0]) {
          return mapPelangganRow(updMemRes.rows[0]);
        }
      }

      return null;
    });

    strukModel.terapkanPoinKePelanggan();

    const dto = strukModel.toDTO();
    return { struk: dto, updatedMember };
  }

  private async mapStrukRows(
    strukRows: StrukDbRow[],
    itemRows: ItemPesananDbRow[]
  ): Promise<StrukDTO[]> {
    const itemsByTrx = new Map<string, ItemPesanan[]>();
    for (const row of itemRows) {
      const m = new MenuSatuan(
        row.id_menu,
        row.nama_menu,
        Number(row.harga_satuan ?? 0),
        '',
        '',
        true
      );
      const item = new ItemPesanan(m, Number(row.jumlah ?? 0));
      const existing = itemsByTrx.get(row.id_transaksi) ?? [];
      existing.push(item);
      itemsByTrx.set(row.id_transaksi, existing);
    }

    return strukRows.map((row) => {
      const idPelValid =
        row.id_pelanggan &&
        row.id_pelanggan.trim() !== '' &&
        row.id_pelanggan.trim() !== '-'
          ? row.id_pelanggan.trim()
          : '-';

      const kasir = new Kasir(row.username_kasir);
      const pelanggan = new Pelanggan(
        idPelValid,
        row.nama_pelanggan,
        '',
        Number(row.no_meja ?? 0),
        0,
        0
      );
      const items = itemsByTrx.get(row.id_transaksi) ?? [];
      const struk = new Struk(kasir, pelanggan, items, {
        idTransaksi: row.id_transaksi,
        waktu: row.waktu_str ?? '-',
        totalHarga: Number(row.total_harga ?? 0),
        poinDidapat: Number(row.poin_didapat ?? 0),
        sudahDiambil: Boolean(row.sudah_diambil),
      });

      const dto = struk.toDTO();
      dto.daftarPesanan = items.map((it): ItemPesananDTO => it.toDTO());
      return dto;
    });
  }

  public async getAllStruk(): Promise<StrukDTO[]> {
    await this.ensureSudahDiambilColumn();
    const [itemsRes, strukRes] = await Promise.all([
      query<ItemPesananDbRow>(
        `SELECT id_transaksi, id_menu, nama_menu, harga_satuan, jumlah, subtotal
         FROM public.item_pesanan
         ORDER BY id_item ASC`
      ),
      query<StrukDbRow>(`${BASE_STRUK_SELECT} ORDER BY waktu DESC`),
    ]);
    return this.mapStrukRows(strukRes.rows, itemsRes.rows);
  }

  public async getStrukByMember(idPelanggan: string): Promise<StrukDTO[]> {
    if (!idPelanggan || !idPelanggan.trim()) {
      return [];
    }
    await this.ensureSudahDiambilColumn();
    const cleanId = idPelanggan.trim();
    const [itemsRes, strukRes] = await Promise.all([
      query<ItemPesananDbRow>(
        `SELECT i.id_transaksi, i.id_menu, i.nama_menu, i.harga_satuan, i.jumlah, i.subtotal
         FROM public.item_pesanan i
         JOIN public.struk s ON i.id_transaksi = s.id_transaksi
         WHERE UPPER(TRIM(COALESCE(s.id_pelanggan, ''))) = UPPER($1)
         ORDER BY i.id_item ASC`,
        [cleanId]
      ),
      query<StrukDbRow>(
        `${BASE_STRUK_SELECT}
         WHERE UPPER(TRIM(COALESCE(id_pelanggan, ''))) = UPPER($1)
         ORDER BY waktu DESC`,
        [cleanId]
      ),
    ]);
    return this.mapStrukRows(strukRes.rows, itemsRes.rows);
  }

  public async getStrukByKasir(usernameKasir: string): Promise<StrukDTO[]> {
    if (!usernameKasir || !usernameKasir.trim()) {
      return [];
    }
    await this.ensureSudahDiambilColumn();
    const cleanUser = usernameKasir.trim();
    const [itemsRes, strukRes] = await Promise.all([
      query<ItemPesananDbRow>(
        `SELECT i.id_transaksi, i.id_menu, i.nama_menu, i.harga_satuan, i.jumlah, i.subtotal
         FROM public.item_pesanan i
         JOIN public.struk s ON i.id_transaksi = s.id_transaksi
         WHERE LOWER(TRIM(COALESCE(s.username_kasir, ''))) = LOWER($1)
         ORDER BY i.id_item ASC`,
        [cleanUser]
      ),
      query<StrukDbRow>(
        `${BASE_STRUK_SELECT}
         WHERE LOWER(TRIM(COALESCE(username_kasir, ''))) = LOWER($1)
         ORDER BY waktu DESC`,
        [cleanUser]
      ),
    ]);
    return this.mapStrukRows(strukRes.rows, itemsRes.rows);
  }

  public async updateSudahDiambil(
    idTransaksi: string,
    sudahDiambil: boolean
  ): Promise<void> {
    await query(
      `UPDATE public.struk SET sudah_diambil = $1 WHERE id_transaksi = $2`,
      [sudahDiambil, idTransaksi]
    );
  }

  public async deleteStruk(idTransaksi: string): Promise<void> {
    await withTransaction(async (client) => {
      await client.query(
        `DELETE FROM public.item_pesanan WHERE id_transaksi = $1`,
        [idTransaksi]
      );
      await client.query(`DELETE FROM public.struk WHERE id_transaksi = $1`, [
        idTransaksi,
      ]);
    });
  }
}
