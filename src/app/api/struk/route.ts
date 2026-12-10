import { NextRequest, NextResponse } from 'next/server';
import { StrukDAO, type SimpanStrukInput } from '@/dao/StrukDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';

export const dynamic = 'force-dynamic';

const strukDAO = new StrukDAO();
const undoBackupDAO = new UndoBackupDAO();

export async function GET(req: NextRequest) {
  try {
    const memberId = req.nextUrl.searchParams.get('member');
    if (memberId !== null) {
      const strukList = await strukDAO.getStrukByMember(memberId);
      return NextResponse.json({ strukList });
    }
    const kasirUsername = req.nextUrl.searchParams.get('kasir');
    if (kasirUsername !== null) {
      const strukList = kasirUsername.trim()
        ? await strukDAO.getStrukByKasir(kasirUsername)
        : [];
      return NextResponse.json({ strukList });
    }
    const strukList = await strukDAO.getAllStruk();
    return NextResponse.json({ strukList });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const result = await strukDAO.simpanStruk(body);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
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
    await strukDAO.updateSudahDiambil(idTransaksi, sudahDiambil);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json(
        { error: 'ID Transaksi wajib diisi!' },
        { status: 400 }
      );
    }
    const backup = await undoBackupDAO.captureBeforeDelete('TRANSAKSI', id);
    await strukDAO.deleteStruk(id);
    return NextResponse.json({ deleted: true, backup });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
