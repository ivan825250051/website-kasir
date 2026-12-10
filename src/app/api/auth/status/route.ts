import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username ?? '').trim();
    const sessionToken = body.sessionToken
      ? String(body.sessionToken).trim()
      : undefined;
    const online = body.online !== false;
    if (!username) {
      return NextResponse.json({ ok: true, active: false });
    }
    const res = await personDAO.heartbeatKasirSession(
      username,
      sessionToken,
      online
    );
    return NextResponse.json({ ok: true, ...res });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
