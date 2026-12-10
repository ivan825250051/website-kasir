import { NextRequest, NextResponse } from 'next/server';
import { PersonDAO } from '@/dao/PersonDAO';
import { isMobilePhoneFromHeaders } from '@/utils/device';

export class AuthController {
  private readonly personDAO = new PersonDAO();

  public async login(req: NextRequest): Promise<NextResponse> {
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
        const member = await this.personDAO.verifikasiLoginMember(
          identifier,
          password
        );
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

      const kasir = await this.personDAO.verifikasiLogin(identifier, password);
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

  public async logout(req: NextRequest): Promise<NextResponse> {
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
            await this.personDAO.logoutKasirSession(
              username,
              sessionToken,
              reason
            );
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

  public async register(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const mode = String(body.mode ?? '').toUpperCase();
      const identifier = String(body.identifier ?? '').trim();
      const password = String(body.password ?? '').trim();
      const confirmPassword = String(body.confirmPassword ?? '').trim();

      if (mode !== 'MEMBER' && mode !== 'KASIR') {
        return NextResponse.json(
          { error: 'Mode registrasi tidak valid!' },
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

      if (mode === 'MEMBER') {
        const namaMember = String(body.namaMember ?? '').trim();

        if (!/^MBR-\d{4}$/i.test(identifier)) {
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
        if (!namaMember || !confirmPassword) {
          return NextResponse.json(
            { error: 'Nama Member dan Konfirmasi Password wajib diisi!' },
            { status: 400 }
          );
        }
        if (password !== confirmPassword) {
          return NextResponse.json(
            { error: 'Konfirmasi password member tidak cocok!' },
            { status: 400 }
          );
        }

        try {
          await this.personDAO.saveMember({
            idPelanggan: identifier.toUpperCase(),
            nama: namaMember,
            password,
            noMeja: 0,
            poin: 0,
            akumulasiPoin: 0,
          });
          return NextResponse.json({
            success: true,
            id: identifier.toUpperCase(),
            message: `Member berhasil terdaftar dengan ID: ${identifier.toUpperCase()}! Silakan Sign In`,
          });
        } catch (dbErr) {
          const pgCode = (dbErr as { code?: string })?.code;
          if (pgCode === '23505') {
            return NextResponse.json(
              { error: 'Gagal daftar: ID Member sudah terdaftar!' },
              { status: 409 }
            );
          }
          throw dbErr;
        }
      }

      // KASIR registration requires Pengelola authorization
      const pengelolaUser = String(body.pengelolaUser ?? '').trim();
      const pengelolaPass = String(body.pengelolaPass ?? '').trim();

      if (!identifier || !password) {
        return NextResponse.json(
          { error: 'ID/Username dan Password wajib diisi!' },
          { status: 400 }
        );
      }
      if (!confirmPassword || !pengelolaUser || !pengelolaPass) {
        return NextResponse.json(
          { error: 'Semua kolom termasuk otorisasi Pengelola wajib diisi!' },
          { status: 400 }
        );
      }
      if (password !== confirmPassword) {
        return NextResponse.json(
          { error: 'Konfirmasi password kasir tidak cocok!' },
          { status: 400 }
        );
      }

      const authorized = await this.personDAO.verifikasiPengelola(
        pengelolaUser,
        pengelolaPass
      );
      if (!authorized) {
        return NextResponse.json(
          { error: 'Otorisasi ditolak: Username atau Password Pengelola salah!' },
          { status: 401 }
        );
      }

      try {
        await this.personDAO.saveKasir(identifier, password);
        return NextResponse.json({
          success: true,
          username: identifier,
          message: 'Kasir berhasil didaftarkan! Silakan Sign In',
        });
      } catch (dbErr) {
        const pgCode = (dbErr as { code?: string })?.code;
        if (pgCode === '23505') {
          return NextResponse.json(
            { error: 'Gagal daftar: Username kasir sudah terdaftar!' },
            { status: 409 }
          );
        }
        throw dbErr;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        { error: `Database Error: ${message}` },
        { status: 500 }
      );
    }
  }

  public async status(req: NextRequest): Promise<NextResponse> {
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
      const res = await this.personDAO.heartbeatKasirSession(
        username,
        sessionToken,
        online
      );
      return NextResponse.json({ ok: true, ...res });
    } catch {
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }
}
