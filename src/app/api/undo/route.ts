import { NextRequest, NextResponse } from 'next/server';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';
import type { RecordBackupDTO } from '@/models/types';

export const dynamic = 'force-dynamic';

const undoBackupDAO = new UndoBackupDAO();

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action: 'RESTORE' | 'DELETE';
      backup: RecordBackupDTO;
    };

    if (!body.backup) {
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'RESTORE') {
      await undoBackupDAO.restore(body.backup);
    } else if (body.action === 'DELETE') {
      await undoBackupDAO.delete(body.backup);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
