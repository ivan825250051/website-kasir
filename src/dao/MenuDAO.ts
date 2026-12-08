import { query, withTransaction } from '@/lib/db';
import type { MenuDTO } from '@/models/types';

interface MenuRow {
  id: string;
  nama: string;
  harga: number;
  deskripsi: string | null;
  status_tersedia: boolean | null;
  kategori: string | null;
  daftar_menu: string | null;
}

export function mapMenuRow(row: MenuRow): MenuDTO {
  const id = row.id ?? '';
  const isPaket = id.toUpperCase().startsWith('P') || row.daftar_menu != null;
  return {
    id,
    nama: row.nama ?? '',
    harga: Math.round(Number(row.harga ?? 0)),
    deskripsi: row.deskripsi ?? '',
    statusTersedia: Boolean(row.status_tersedia ?? true),
    tipe: isPaket ? 'Paket' : 'Satuan',
    kategori: isPaket ? '' : (row.kategori ?? ''),
    daftarMenu: isPaket ? (row.daftar_menu ?? '') : '',
  };
}

export class MenuDAO {
  public async getAllMenu(): Promise<MenuDTO[]> {
    const sql = `
      SELECT m.id, m.nama, m.harga, m.deskripsi, m.status_tersedia,
             ms.kategori, mp.daftar_menu
      FROM public.menu m
      LEFT JOIN public.menu_satuan ms ON m.id = ms.id_menu
      LEFT JOIN public.menu_paket mp ON m.id = mp.id_menu
      ORDER BY m.id ASC
    `;
    const res = await query<MenuRow>(sql);
    return res.rows.map(mapMenuRow);
  }

  public async saveMenu(menu: MenuDTO): Promise<void> {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO public.menu (id, nama, harga, deskripsi, status_tersedia)
         VALUES ($1, $2, $3, $4, $5)`,
        [menu.id, menu.nama, menu.harga, menu.deskripsi, menu.statusTersedia]
      );

      if (menu.tipe === 'Paket' || menu.id.toUpperCase().startsWith('P')) {
        await client.query(
          `INSERT INTO public.menu_paket (id_menu, daftar_menu) VALUES ($1, $2)`,
          [menu.id, menu.daftarMenu ?? '']
        );
      } else {
        await client.query(
          `INSERT INTO public.menu_satuan (id_menu, kategori) VALUES ($1, $2)`,
          [menu.id, menu.kategori ?? '']
        );
      }
    });
  }

  public async updateMenu(menu: MenuDTO, oldId: string): Promise<void> {
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE public.menu
         SET id = $1, nama = $2, harga = $3, deskripsi = $4, status_tersedia = $5
         WHERE id = $6`,
        [menu.id, menu.nama, menu.harga, menu.deskripsi, menu.statusTersedia, oldId]
      );

      const isPaket = menu.tipe === 'Paket' || menu.id.toUpperCase().startsWith('P');
      if (isPaket) {
        await client.query(`DELETE FROM public.menu_satuan WHERE id_menu = $1`, [menu.id]);
        const upd = await client.query(
          `UPDATE public.menu_paket SET daftar_menu = $1 WHERE id_menu = $2`,
          [menu.daftarMenu ?? '', menu.id]
        );
        if ((upd.rowCount ?? 0) === 0) {
          await client.query(
            `INSERT INTO public.menu_paket (id_menu, daftar_menu) VALUES ($1, $2)`,
            [menu.id, menu.daftarMenu ?? '']
          );
        }
      } else {
        await client.query(`DELETE FROM public.menu_paket WHERE id_menu = $1`, [menu.id]);
        const upd = await client.query(
          `UPDATE public.menu_satuan SET kategori = $1 WHERE id_menu = $2`,
          [menu.kategori ?? '', menu.id]
        );
        if ((upd.rowCount ?? 0) === 0) {
          await client.query(
            `INSERT INTO public.menu_satuan (id_menu, kategori) VALUES ($1, $2)`,
            [menu.id, menu.kategori ?? '']
          );
        }
      }
    });
  }

  public async deleteMenu(id: string): Promise<void> {
    await query(`DELETE FROM public.menu WHERE id = $1`, [id]);
  }
}
