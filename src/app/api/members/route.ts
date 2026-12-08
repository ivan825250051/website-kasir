import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();
const undoBackupDAO = new UndoBackupDAO();

export async function GET(req: NextRequest) {
  try {
    const nextIdOnly = req.nextUrl.searchParams.get('nextId');
    const lookupId = req.nextUrl.searchParams.get('id');

    if (nextIdOnly === '1') {
      const nextId = await personDAO.generateMemberId();
      return NextResponse.json({ nextId });
    }

    if (lookupId) {
      const member = await personDAO.cariMember(lookupId);
      return NextResponse.json({ member });
    }

    const [members, nextId] = await Promise.all([
      personDAO.getAllMember(),
      personDAO.generateMemberId(),
    ]);
    return NextResponse.json({ members, nextId });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const idPelanggan = String(body.idPelanggan ?? '').trim();
    const nama = String(body.nama ?? '').trim();
    const password = String(body.password ?? '').trim();
    const confirmPassword = String(body.confirmPassword ?? '').trim();

    if (!nama || !password || !confirmPassword) {
      return NextResponse.json(
        {
          error:
            'Nama Pelanggan, Password, dan Konfirmasi Password wajib diisi!',
        },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: 'Password dan Konfirmasi Password tidak cocok!' },
        { status: 400 }
      );
    }

    const finalId = idPelanggan || (await personDAO.generateMemberId());
    await personDAO.saveMember({
      idPelanggan: finalId,
      nama,
      password,
      noMeja: 0,
      poin: 0,
      akumulasiPoin: 0,
    });

    const [members, nextId] = await Promise.all([
      personDAO.getAllMember(),
      personDAO.generateMemberId(),
    ]);
    return NextResponse.json({
      success: true,
      idPelanggan: finalId,
      members,
      nextId,
    });
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === '23505') {
      return NextResponse.json(
        { error: 'ID Member sudah terdaftar!' },
        { status: 409 }
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface MemberBatchRow {
  originalId?: string | null;
  idPelanggan: string;
  nama: string;
  password?: string;
  noMeja: number;
  poin: number;
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const rows = (body.rows ?? []) as MemberBatchRow[];

    let updatedCount = 0;
    for (const row of rows) {
      const id = String(row.idPelanggan ?? '').trim();
      const nama = String(row.nama ?? '').trim();
      const pass = String(row.password ?? '').trim();
      const meja = Number(row.noMeja ?? 0);
      const poin = Number(row.poin ?? 0);
      const oldId = row.originalId ? String(row.originalId).trim() : '';
      const isNew = !oldId;

      if (!nama) {
        return NextResponse.json(
          { error: `Nama Member pada ID ${id} wajib diisi!` },
          { status: 400 }
        );
      }
      if (isNew && !pass) {
        return NextResponse.json(
          { error: `Password pada member baru ${id} (${nama}) wajib diisi!` },
          { status: 400 }
        );
      }
      if (!Number.isInteger(meja) || (meja !== 0 && (meja < 1 || meja > 99))) {
        return NextResponse.json(
          {
            error: `No Meja pada member ${id} (${nama}) harus antara 1 sampai 99 (atau kosongkan untuk Takeaway)!`,
          },
          { status: 400 }
        );
      }
      if (!Number.isInteger(poin) || poin < 0) {
        return NextResponse.json(
          {
            error: `Poin Aktif pada member ${id} (${nama}) tidak boleh bernilai negatif!`,
          },
          { status: 400 }
        );
      }

      if (isNew) {
        await personDAO.saveMember({
          idPelanggan: id,
          nama,
          password: pass,
          noMeja: meja,
          poin,
          akumulasiPoin: poin,
        });
        updatedCount++;
      } else {
        const changed = await personDAO.updateMember(
          {
            idPelanggan: id,
            nama,
            password: pass,
            noMeja: meja,
            poin,
          },
          oldId
        );
        if (changed) {
          updatedCount++;
        }
      }
    }

    const [members, nextId] = await Promise.all([
      personDAO.getAllMember(),
      personDAO.generateMemberId(),
    ]);
    return NextResponse.json({ updatedCount, members, nextId });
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
        { error: 'ID Member wajib diisi!' },
        { status: 400 }
      );
    }
    const backup = await undoBackupDAO.captureBeforeDelete('MEMBER', id);
    await personDAO.deleteMember(id);
    return NextResponse.json({ deleted: true, backup });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
