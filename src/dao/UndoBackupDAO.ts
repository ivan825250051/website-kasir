import { nullablePositiveInt, nullableString, query, withTransaction } from '@/lib/db';
import type {
  RecordBackupDTO,
  RecordBackupItemRow,
  UndoCategory,
} from '@/models/types';

export class UndoBackupDAO {
  public async captureBeforeDelete(
    category: UndoCategory,
    key: string
  ): Promise<RecordBackupDTO | null> {
    const cleanKey = key?.trim();
    if (!cleanKey) return null;

    const backup: RecordBackupDTO = {
      category,
      key: cleanKey,
      existedInDb: false,
    };

    try {
      if (category === 'MENU') {
        const res = await query<{
          nama: string;
          harga: number;
          deskripsi: string | null;
          status_tersedia: boolean;
        }>(
          `SELECT nama, harga, deskripsi, status_tersedia FROM public.menu WHERE id = $1`,
          [cleanKey]
        );
        const row = res.rows[0];
        if (row) {
          backup.existedInDb = true;
          backup.menuNama = row.nama;
          backup.menuHarga = Number(row.harga);
          backup.menuDeskripsi = row.deskripsi ?? '';
          backup.menuStatus = Boolean(row.status_tersedia);

          const sat = await query<{ kategori: string }>(
            `SELECT kategori FROM public.menu_satuan WHERE id_menu = $1`,
            [cleanKey]
          );
          if (sat.rows[0]) {
            backup.menuSatuanKategori = sat.rows[0].kategori;
          }

          const pak = await query<{ daftar_menu: string }>(
            `SELECT daftar_menu FROM public.menu_paket WHERE id_menu = $1`,
            [cleanKey]
          );
          if (pak.rows[0]) {
            backup.menuPaketDaftar = pak.rows[0].daftar_menu;
          }
        }
      } else if (category === 'MEMBER') {
        const res = await query<{
          nama: string;
          password: string;
          no_meja: number | null;
          poin: number | null;
          akumulasi_poin: number | null;
        }>(
          `SELECT nama, password, no_meja, poin, akumulasi_poin
           FROM public.pelanggan WHERE id_pelanggan = $1`,
          [cleanKey]
        );
        const row = res.rows[0];
        if (row) {
          backup.existedInDb = true;
          backup.mbrNama = row.nama;
          backup.mbrPassword = row.password;
          backup.mbrMeja = Number(row.no_meja ?? 0);
          backup.mbrPoin = Number(row.poin ?? 0);
          backup.mbrAkumulasi = Number(row.akumulasi_poin ?? 0);
        }
      } else if (category === 'KASIR') {
        const res = await query<{
          password: string;
          status_login: boolean | null;
          is_pengelola: boolean;
        }>(
          `SELECT password, status_login, is_pengelola
           FROM public.kasir WHERE username = $1`,
          [cleanKey]
        );
        const row = res.rows[0];
        if (row) {
          backup.existedInDb = true;
          backup.ksrPassword = row.password;
          backup.ksrStatusLogin = Boolean(row.status_login);
          backup.ksrIsPengelola = Boolean(row.is_pengelola);
        }
      } else if (category === 'VOUCHER') {
        const res = await query<{
          id_menu: string;
          is_used: boolean | null;
          id_pelanggan: string | null;
        }>(
          `SELECT id_menu, is_used, id_pelanggan
           FROM public.voucher WHERE kode_voucher = $1`,
          [cleanKey]
        );
        const row = res.rows[0];
        if (row) {
          backup.existedInDb = true;
          backup.vcrIdMenu = row.id_menu;
          backup.vcrIsUsed = Boolean(row.is_used);
          backup.vcrIdPelanggan = row.id_pelanggan;
        }
      } else if (category === 'TRANSAKSI') {
        const res = await query<{
          waktu_text: string | null;
          username_kasir: string;
          id_pelanggan: string | null;
          nama_pelanggan: string;
          no_meja: number;
          is_member: boolean;
          total_harga: number;
          poin_didapat: number | null;
          diambil: boolean;
        }>(
          `SELECT waktu::text AS waktu_text, username_kasir, id_pelanggan, nama_pelanggan,
                  no_meja, is_member, total_harga, poin_didapat,
                  COALESCE(sudah_diambil, false) AS diambil
           FROM public.struk WHERE id_transaksi = $1`,
          [cleanKey]
        );
        const row = res.rows[0];
        if (row) {
          backup.existedInDb = true;
          backup.strWaktu = row.waktu_text;
          backup.strKasir = row.username_kasir;
          backup.strIdPelanggan = row.id_pelanggan;
          backup.strNamaPelanggan = row.nama_pelanggan;
          backup.strNoMeja = Number(row.no_meja ?? 0);
          backup.strIsMember = Boolean(row.is_member);
          backup.strTotalHarga = Number(row.total_harga ?? 0);
          backup.strPoinDidapat = Number(row.poin_didapat ?? 0);
          backup.strSudahDiambil = Boolean(row.diambil);

          const itemRes = await query<{
            id_item: number;
            id_transaksi: string;
            id_menu: string;
            nama_menu: string;
            harga_satuan: number;
            jumlah: number;
            subtotal: number;
          }>(
            `SELECT id_item, id_transaksi, id_menu, nama_menu, harga_satuan, jumlah, subtotal
             FROM public.item_pesanan WHERE id_transaksi = $1`,
            [cleanKey]
          );
          backup.strItems = itemRes.rows.map(
            (ir): RecordBackupItemRow => ({
              idItem: Number(ir.id_item),
              idTransaksi: ir.id_transaksi,
              idMenu: ir.id_menu,
              namaMenu: ir.nama_menu,
              hargaSatuan: Number(ir.harga_satuan),
              jumlah: Number(ir.jumlah),
              subtotal: Number(ir.subtotal),
            })
          );
        }
      }
    } catch {
      // return partial/unexisted backup safely
    }

    return backup;
  }

  public async restore(backup: RecordBackupDTO | null): Promise<void> {
    if (!backup || !backup.existedInDb) return;

    await withTransaction(async (client) => {
      if (backup.category === 'MENU') {
        await client.query(
          `INSERT INTO public.menu (id, nama, harga, deskripsi, status_tersedia)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
          [
            backup.key,
            backup.menuNama ?? '',
            backup.menuHarga ?? 0,
            backup.menuDeskripsi ?? '',
            Boolean(backup.menuStatus),
          ]
        );
        if (backup.menuSatuanKategori != null) {
          await client.query(
            `INSERT INTO public.menu_satuan (id_menu, kategori)
             VALUES ($1, $2) ON CONFLICT (id_menu) DO NOTHING`,
            [backup.key, backup.menuSatuanKategori]
          );
        }
        if (backup.menuPaketDaftar != null) {
          await client.query(
            `INSERT INTO public.menu_paket (id_menu, daftar_menu)
             VALUES ($1, $2) ON CONFLICT (id_menu) DO NOTHING`,
            [backup.key, backup.menuPaketDaftar]
          );
        }
      } else if (backup.category === 'MEMBER') {
        await client.query(
          `INSERT INTO public.pelanggan (id_pelanggan, nama, password, no_meja, poin, akumulasi_poin)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id_pelanggan) DO NOTHING`,
          [
            backup.key,
            backup.mbrNama ?? '',
            backup.mbrPassword ?? '',
            nullablePositiveInt(backup.mbrMeja),
            backup.mbrPoin ?? 0,
            backup.mbrAkumulasi ?? 0,
          ]
        );
      } else if (backup.category === 'KASIR') {
        await client.query(
          `INSERT INTO public.kasir (username, password, status_login, is_pengelola)
           VALUES ($1, $2, $3, $4) ON CONFLICT (username) DO NOTHING`,
          [
            backup.key,
            backup.ksrPassword ?? '',
            Boolean(backup.ksrStatusLogin),
            Boolean(backup.ksrIsPengelola),
          ]
        );
      } else if (backup.category === 'VOUCHER') {
        await client.query(
          `INSERT INTO public.voucher (kode_voucher, id_menu, is_used, id_pelanggan)
           VALUES ($1, $2, $3, $4) ON CONFLICT (kode_voucher) DO NOTHING`,
          [
            backup.key,
            backup.vcrIdMenu ?? '',
            Boolean(backup.vcrIsUsed),
            nullableString(backup.vcrIdPelanggan),
          ]
        );
      } else if (backup.category === 'TRANSAKSI') {
        await client.query(
          `INSERT INTO public.struk
             (id_transaksi, waktu, username_kasir, id_pelanggan, nama_pelanggan,
              no_meja, is_member, total_harga, poin_didapat, sudah_diambil)
           VALUES ($1, $2::timestamp, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (id_transaksi) DO NOTHING`,
          [
            backup.key,
            backup.strWaktu ?? null,
            backup.strKasir ?? '',
            nullableString(backup.strIdPelanggan),
            backup.strNamaPelanggan ?? '',
            backup.strNoMeja ?? 0,
            Boolean(backup.strIsMember),
            backup.strTotalHarga ?? 0,
            backup.strPoinDidapat ?? 0,
            Boolean(backup.strSudahDiambil),
          ]
        );

        for (const itemRow of backup.strItems ?? []) {
          await client.query(
            `INSERT INTO public.item_pesanan
               (id_item, id_transaksi, id_menu, nama_menu, harga_satuan, jumlah, subtotal)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (id_item) DO NOTHING`,
            [
              itemRow.idItem,
              itemRow.idTransaksi,
              itemRow.idMenu,
              itemRow.namaMenu,
              itemRow.hargaSatuan,
              itemRow.jumlah,
              itemRow.subtotal,
            ]
          );
        }
      }
    });
  }

  public async delete(backup: RecordBackupDTO | null): Promise<void> {
    if (!backup || !backup.existedInDb) return;

    await withTransaction(async (client) => {
      if (backup.category === 'MENU') {
        await client.query(`DELETE FROM public.menu WHERE id = $1`, [backup.key]);
      } else if (backup.category === 'MEMBER') {
        await client.query(`DELETE FROM public.pelanggan WHERE id_pelanggan = $1`, [
          backup.key,
        ]);
      } else if (backup.category === 'KASIR') {
        await client.query(`DELETE FROM public.kasir WHERE username = $1`, [backup.key]);
      } else if (backup.category === 'VOUCHER') {
        await client.query(`DELETE FROM public.voucher WHERE kode_voucher = $1`, [
          backup.key,
        ]);
      } else if (backup.category === 'TRANSAKSI') {
        await client.query(`DELETE FROM public.item_pesanan WHERE id_transaksi = $1`, [
          backup.key,
        ]);
        await client.query(`DELETE FROM public.struk WHERE id_transaksi = $1`, [
          backup.key,
        ]);
      }
    });
  }
}
