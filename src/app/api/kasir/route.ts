import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();
const undoBackupDAO = new UndoBackupDAO();

export async function GET() {
  try {
    const kasirList = await personDAO.getAllKasir();
    return NextResponse.json({ kasirList });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface KasirBatchRow {
  originalUsername?: string | null;
  username: string;
  password?: string;
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const rows = (body.rows ?? []) as KasirBatchRow[];

    const usernameSet = new Set<string>();
    for (const row of rows) {
      const user = String(row.username ?? '').trim();
      const pass = String(row.password ?? '').trim();
      const isNew = !row.originalUsername || !String(row.originalUsername).trim();

      if (!user) {
        return NextResponse.json(
          { error: 'Semua baris wajib memiliki Username Kasir!' },
          { status: 400 }
        );
      }
      if (isNew && !pass) {
        return NextResponse.json(
          { error: `Password untuk kasir baru '${user}' wajib diisi!` },
          { status: 400 }
        );
      }
      const lower = user.toLowerCase();
      if (usernameSet.has(lower)) {
        return NextResponse.json(
          { error: `Username kasir '${user}' tidak boleh kembar!` },
          { status: 400 }
        );
      }
      usernameSet.add(lower);
    }

    let updatedCount = 0;
    for (const row of rows) {
      const user = String(row.username ?? '').trim();
      const pass = String(row.password ?? '').trim();
      const oldUser = row.originalUsername
        ? String(row.originalUsername).trim()
        : '';

      if (!oldUser) {
        await personDAO.saveKasir(user, pass);
        updatedCount++;
      } else {
        const changed = await personDAO.updateKasir(user, pass, oldUser);
        if (changed) {
          updatedCount++;
        }
      }
    }

    const kasirList = await personDAO.getAllKasir();
    return NextResponse.json({ updatedCount, kasirList });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get('username')?.trim();
    if (!username) {
      return NextResponse.json(
        { error: 'Username kasir wajib diisi!' },
        { status: 400 }
      );
    }
    const backup = await undoBackupDAO.captureBeforeDelete('KASIR', username);
    await personDAO.deleteKasir(username);
    return NextResponse.json({ deleted: true, backup });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
