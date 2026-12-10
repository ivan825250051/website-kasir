import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';
import { isMobilePhoneFromHeaders } from '@/lib/device';

export const dynamic = 'force-dynamic';

const personDAO = new PersonDAO();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = String(body.mode ?? '').toUpperCase();
    const identifier = String(body.identifier ?? '').trim();
    const password = String(body.password ?? '').trim();

    if (mode !== 'MEMBER' && mode !== 'KASIR') {
      return NextResponse.json(
        { error: 'Mode login tidak valid!' },
        { status: 400 }
      );
    }

    if (mode === 'KASIR') {
      const isMobile = isMobilePhoneFromHeaders(
        req.headers.get('user-agent'),
        req.headers.get('sec-ch-ua-mobile')
      );
      if (isMobile) {
        return NextResponse.json(
          { error: 'Perangkat mobile hanya mendukung Login sebagai Member.' },
          { status: 403 }
        );
      }
    }

    if (mode === 'MEMBER' && !/^MBR-\d{4}$/i.test(identifier)) {
      return NextResponse.json(
        { error: 'Masukkan 4 angka ID Member setelah MBR- (contoh: MBR-0001)!' },
        { status: 400 }
      );
    }

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'ID/Username dan Password wajib diisi!' },
        { status: 400 }
      );
    }

    if (mode === 'MEMBER') {
      const member = await personDAO.verifikasiLoginMember(identifier, password);
      if (!member) {
        return NextResponse.json(
          { error: 'ID Member atau Password salah!' },
          { status: 401 }
        );
      }
      return NextResponse.json({
        role: 'MEMBER',
        member,
        kasir: null,
      });
    }

    const kasir = await personDAO.verifikasiLogin(identifier, password);
    if (!kasir || !kasir.statusLogin) {
      return NextResponse.json(
        { error: 'Username atau Password salah!' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      role: kasir.role,
      member: null,
      kasir,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('sedang aktif di perangkat lain')) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    return NextResponse.json(
      { error: `Database Error: ${message}` },
      { status: 500 }
    );
  }
}
