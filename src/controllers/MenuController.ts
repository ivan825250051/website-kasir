import { NextRequest, NextResponse } from 'next/server';
import { MenuDAO } from '@/dao/MenuDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';
import type { MenuDTO } from '@/models/types';

interface MenuBatchRow {
  originalId?: string | null;
  originalNama?: string;
  originalHarga?: number;
  originalDeskripsi?: string;
  originalSpesifik?: string;
  originalStatus?: boolean;
  id: string;
  nama: string;
  harga: number;
  deskripsi: string;
  statusTersedia: boolean;
  tipe: 'Satuan' | 'Paket';
  kategori: string;
  daftarMenu: string;
}

export class MenuController {
  private readonly menuDAO = new MenuDAO();
  private readonly undoBackupDAO = new UndoBackupDAO();

  public async getAll(): Promise<NextResponse> {
    try {
      const menus = await this.menuDAO.getAllMenu();
      return NextResponse.json({ menus });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async saveBatch(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const rows = (body.rows ?? []) as MenuBatchRow[];

      const toInsert: MenuDTO[] = [];
      const toUpdate: { menu: MenuDTO; oldId: string }[] = [];

      for (const row of rows) {
        const id = String(row.id ?? '').trim();
        const nama = String(row.nama ?? '').trim();
        const harga = Math.round(Number(row.harga ?? 0));
        const deskripsi = String(row.deskripsi ?? '').trim();
        const statusTersedia = Boolean(row.statusTersedia);
        const isPaket = row.tipe === 'Paket' || id.toUpperCase().startsWith('P');

        if (!nama) {
          return NextResponse.json(
            { error: `Nama Menu pada ID ${id} wajib diisi!` },
            { status: 400 }
          );
        }
        if (!Number.isFinite(harga) || harga <= 0) {
          return NextResponse.json(
            { error: `Harga pada menu ${id} (${nama}) harus lebih dari 0!` },
            { status: 400 }
          );
        }
        if (!deskripsi) {
          return NextResponse.json(
            { error: `Deskripsi pada menu ${id} (${nama}) wajib diisi!` },
            { status: 400 }
          );
        }
        if (isPaket) {
          const tokens = String(row.daftarMenu ?? '')
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean);
          if (tokens.length === 0) {
            return NextResponse.json(
              {
                error: `Menu Paket ${id} (${nama}) wajib memiliki minimal 1 isi paket!`,
              },
              { status: 400 }
            );
          }
        } else if (!String(row.kategori ?? '').trim()) {
          return NextResponse.json(
            {
              error: `Silakan pilih '-- Pilih Kategori' untuk menu ${id} (${nama})!`,
            },
            { status: 400 }
          );
        }

        const menuObj: MenuDTO = {
          id,
          nama,
          harga,
          deskripsi,
          statusTersedia,
          tipe: isPaket ? 'Paket' : 'Satuan',
          kategori: isPaket ? '' : String(row.kategori ?? '').trim(),
          daftarMenu: isPaket ? String(row.daftarMenu ?? '').trim() : '',
        };

        const oldId = row.originalId ? String(row.originalId).trim() : '';
        if (!oldId) {
          toInsert.push(menuObj);
        } else {
          const spesifikBaru = isPaket ? menuObj.daftarMenu : menuObj.kategori;
          const origSpesifik = String(row.originalSpesifik ?? '');
          const spesifikBerubah = isPaket
            ? spesifikBaru.toLowerCase() !== origSpesifik.toLowerCase()
            : spesifikBaru !== origSpesifik;

          const changed =
            menuObj.id !== oldId ||
            menuObj.nama !== String(row.originalNama ?? '') ||
            menuObj.harga !== Math.round(Number(row.originalHarga ?? 0)) ||
            menuObj.deskripsi !== String(row.originalDeskripsi ?? '') ||
            menuObj.statusTersedia !== Boolean(row.originalStatus) ||
            spesifikBerubah;

          if (changed) {
            toUpdate.push({ menu: menuObj, oldId });
          }
        }
      }

      const updatedCount = await this.menuDAO.saveAndUpdateMenus(
        toInsert,
        toUpdate
      );
      const menus = await this.menuDAO.getAllMenu();
      return NextResponse.json({ updatedCount, menus });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async delete(req: NextRequest): Promise<NextResponse> {
    try {
      const id = req.nextUrl.searchParams.get('id')?.trim();
      if (!id) {
        return NextResponse.json(
          { error: 'ID menu wajib diisi!' },
          { status: 400 }
        );
      }
      const backup = await this.undoBackupDAO.captureBeforeDelete('MENU', id);
      await this.menuDAO.deleteMenu(id);
      return NextResponse.json({ deleted: true, backup });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('masih digunakan pada Menu Paket')) {
        return NextResponse.json({ error: message }, { status: 409 });
      }
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }
}
