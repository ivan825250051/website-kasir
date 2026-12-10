import { NextRequest, NextResponse } from 'next/server';
import { StrukDAO, type SimpanStrukInput } from '@/dao/StrukDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';

export class StrukController {
  private readonly strukDAO = new StrukDAO();
  private readonly undoBackupDAO = new UndoBackupDAO();

  public async getStruk(req: NextRequest): Promise<NextResponse> {
    try {
      const memberId = req.nextUrl.searchParams.get('member');
      if (memberId !== null) {
        const strukList = await this.strukDAO.getStrukByMember(memberId);
        return NextResponse.json({ strukList });
      }
      const kasirUsername = req.nextUrl.searchParams.get('kasir');
      if (kasirUsername !== null) {
        const strukList = kasirUsername.trim()
          ? await this.strukDAO.getStrukByKasir(kasirUsername)
          : [];
        return NextResponse.json({ strukList });
      }
      const strukList = await this.strukDAO.getAllStruk();
      return NextResponse.json({ strukList });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async createStruk(req: NextRequest): Promise<NextResponse> {
    try {
      const body = (await req.json()) as SimpanStrukInput;
      if (!body.items || body.items.length === 0) {
        return NextResponse.json(
          {
            error:
              'Tambahkan minimal 1 pesanan ke dalam keranjang terlebih dahulu!',
          },
          { status: 400 }
        );
      }
      if (!body.namaPelanggan || !body.namaPelanggan.trim()) {
        return NextResponse.json(
          { error: 'Silakan isi Nama Pelanggan terlebih dahulu!' },
          { status: 400 }
        );
      }

      const result = await this.strukDAO.simpanStruk(body);
      return NextResponse.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async updateStatusAmbil(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const idTransaksi = String(body.idTransaksi ?? '').trim();
      const sudahDiambil = Boolean(body.sudahDiambil);
      if (!idTransaksi) {
        return NextResponse.json(
          { error: 'ID Transaksi wajib diisi!' },
          { status: 400 }
        );
      }
      await this.strukDAO.updateSudahDiambil(idTransaksi, sudahDiambil);
      return NextResponse.json({ ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async deleteStruk(req: NextRequest): Promise<NextResponse> {
    try {
      const id = req.nextUrl.searchParams.get('id')?.trim();
      if (!id) {
        return NextResponse.json(
          { error: 'ID Transaksi wajib diisi!' },
          { status: 400 }
        );
      }
      const backup = await this.undoBackupDAO.captureBeforeDelete(
        'TRANSAKSI',
        id
      );
      await this.strukDAO.deleteStruk(id);
      return NextResponse.json({ deleted: true, backup });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }
}
