import { NextRequest, NextResponse } from 'next/server';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';
import { VoucherDAO, type VoucherBatchInputRow } from '@/dao/VoucherDAO';

export class VoucherController {
  private readonly voucherDAO = new VoucherDAO();
  private readonly undoBackupDAO = new UndoBackupDAO();

  public async getVouchers(req: NextRequest): Promise<NextResponse> {
    try {
      const checkKode = req.nextUrl.searchParams.get('checkKode');
      if (checkKode != null) {
        const voucher = await this.voucherDAO.findAvailableByKode(checkKode);
        return NextResponse.json({ voucher });
      }
      const memberId = req.nextUrl.searchParams.get('member');
      if (memberId != null) {
        const vouchers = await this.voucherDAO.getVouchersByMember(memberId);
        return NextResponse.json({ vouchers });
      }
      const vouchers = await this.voucherDAO.getAllVouchers();
      return NextResponse.json({ vouchers });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async tukarPoin(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const idPelanggan = String(body.idPelanggan ?? '').trim();
      const idMenu = String(body.idMenu ?? '').trim();

      if (!idPelanggan) {
        return NextResponse.json(
          { error: 'Sesi member tidak ditemukan, Silakan login ulang' },
          { status: 401 }
        );
      }
      if (!idMenu) {
        return NextResponse.json(
          { error: 'Silakan pilih menu yang ingin ditukar terlebih dahulu!' },
          { status: 400 }
        );
      }

      const result = await this.voucherDAO.tukarPoinKeVoucher(
        idPelanggan,
        idMenu
      );
      return NextResponse.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  public async saveBatch(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const rows = (body.rows ?? []) as VoucherBatchInputRow[];

      for (const row of rows) {
        const kode = String(row.kodeVoucher ?? '').trim();
        const idMenu = String(row.idMenu ?? '').trim();
        if (!idMenu) {
          return NextResponse.json(
            {
              error: `Silakan pilih '-- Pilih Menu Hadiah --' pada voucher ${kode}!`,
            },
            { status: 400 }
          );
        }
      }

      const updatedCount = await this.voucherDAO.saveAndUpdateVouchers(rows);
      const vouchers = await this.voucherDAO.getAllVouchers();
      return NextResponse.json({ updatedCount, vouchers });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async deleteVoucher(req: NextRequest): Promise<NextResponse> {
    try {
      const kode = req.nextUrl.searchParams.get('kode')?.trim();
      if (!kode) {
        return NextResponse.json(
          { error: 'Kode voucher wajib diisi!' },
          { status: 400 }
        );
      }
      const backup = await this.undoBackupDAO.captureBeforeDelete(
        'VOUCHER',
        kode
      );
      await this.voucherDAO.deleteVoucher(kode);
      return NextResponse.json({ deleted: true, backup });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }
}
