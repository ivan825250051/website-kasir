import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    let username = '';
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { username?: string };
        username = String(parsed.username ?? '').trim();
      } catch {
        username = raw.trim();
      }
    }

    if (username) {
      await personDAO.updateStatusLoginKasir(username, false);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
