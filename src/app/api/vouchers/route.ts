import { NextRequest, NextResponse } from 'next/server';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';
import { VoucherDAO, type VoucherBatchInputRow } from '@/dao/VoucherDAO';

export const dynamic = 'force-dynamic';

const voucherDAO = new VoucherDAO();
const undoBackupDAO = new UndoBackupDAO();

export async function GET(req: NextRequest) {
  try {
    const checkKode = req.nextUrl.searchParams.get('checkKode');
    if (checkKode != null) {
      const voucher = await voucherDAO.findAvailableByKode(checkKode);
      return NextResponse.json({ voucher });
    }
    const memberId = req.nextUrl.searchParams.get('member');
    if (memberId != null) {
      const vouchers = await voucherDAO.getVouchersByMember(memberId);
      return NextResponse.json({ vouchers });
    }
    const vouchers = await voucherDAO.getAllVouchers();
    return NextResponse.json({ vouchers });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const result = await voucherDAO.tukarPoinKeVoucher(idPelanggan, idMenu);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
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

    const updatedCount = await voucherDAO.saveAndUpdateVouchers(rows);
    const vouchers = await voucherDAO.getAllVouchers();
    return NextResponse.json({ updatedCount, vouchers });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const kode = req.nextUrl.searchParams.get('kode')?.trim();
    if (!kode) {
      return NextResponse.json(
        { error: 'Kode voucher wajib diisi!' },
        { status: 400 }
      );
    }
    const backup = await undoBackupDAO.captureBeforeDelete('VOUCHER', kode);
    await voucherDAO.deleteVoucher(kode);
    return NextResponse.json({ deleted: true, backup });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
