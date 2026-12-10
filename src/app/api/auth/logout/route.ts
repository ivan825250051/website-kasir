import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    let username = '';
    let sessionToken: string | undefined;
    let reason: 'logout' | 'unload' = 'logout';

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          username?: string;
          sessionToken?: string;
          reason?: string;
        };
        username = String(parsed.username ?? '').trim();
        sessionToken = parsed.sessionToken
          ? String(parsed.sessionToken).trim()
          : undefined;
        reason = parsed.reason === 'unload' ? 'unload' : 'logout';
      } catch {
        username = raw.trim();
      }
    }

    if (username) {
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await personDAO.logoutKasirSession(username, sessionToken, reason);
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 150));
          }
        }
      }
      if (lastError) {
        throw lastError;
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
