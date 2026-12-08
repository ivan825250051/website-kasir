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
        await personDAO.saveMember({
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

    const authorized = await personDAO.verifikasiPengelola(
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
      await personDAO.saveKasir(identifier, password);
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
