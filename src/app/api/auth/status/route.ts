import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username ?? '').trim();
    const online = Boolean(body.online);
    if (username) {
      await personDAO.updateStatusLoginKasir(username, online);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
