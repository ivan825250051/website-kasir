import { NextRequest, NextResponse } from 'next/server';
import {
  PersonDAO,
  type KasirBatchInputRow,
  type MemberBatchInputRow,
} from '@/dao/PersonDAO';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';

export class PersonController {
  private readonly personDAO = new PersonDAO();
  private readonly undoBackupDAO = new UndoBackupDAO();

  public async getMembers(req: NextRequest): Promise<NextResponse> {
    try {
      const nextIdOnly = req.nextUrl.searchParams.get('nextId');
      const lookupId = req.nextUrl.searchParams.get('id');

      if (nextIdOnly === '1') {
        const nextId = await this.personDAO.generateMemberId();
        return NextResponse.json({ nextId });
      }

      if (lookupId) {
        const member = await this.personDAO.cariMember(lookupId);
        return NextResponse.json({ member });
      }

      const [members, nextId] = await Promise.all([
        this.personDAO.getAllMember(),
        this.personDAO.generateMemberId(),
      ]);
      return NextResponse.json({ members, nextId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async createMember(req: NextRequest): Promise<NextResponse> {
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

      const finalId = idPelanggan || (await this.personDAO.generateMemberId());
      await this.personDAO.saveMember({
        idPelanggan: finalId,
        nama,
        password,
        noMeja: 0,
        poin: 0,
        akumulasiPoin: 0,
      });

      const [members, nextId] = await Promise.all([
        this.personDAO.getAllMember(),
        this.personDAO.generateMemberId(),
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

  public async saveMembersBatch(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const rows = (body.rows ?? []) as MemberBatchInputRow[];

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
            {
              error: `Password pada member baru ${id} (${nama}) wajib diisi!`,
            },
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
      }

      const updatedCount = await this.personDAO.saveAndUpdateMembers(rows);
      const [members, nextId] = await Promise.all([
        this.personDAO.getAllMember(),
        this.personDAO.generateMemberId(),
      ]);
      return NextResponse.json({ updatedCount, members, nextId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async deleteMember(req: NextRequest): Promise<NextResponse> {
    try {
      const id = req.nextUrl.searchParams.get('id')?.trim();
      if (!id) {
        return NextResponse.json(
          { error: 'ID Member wajib diisi!' },
          { status: 400 }
        );
      }
      const backup = await this.undoBackupDAO.captureBeforeDelete('MEMBER', id);
      await this.personDAO.deleteMember(id);
      return NextResponse.json({ deleted: true, backup });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async getKasirList(): Promise<NextResponse> {
    try {
      const kasirList = await this.personDAO.getAllKasir();
      return NextResponse.json({ kasirList });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async saveKasirBatch(req: NextRequest): Promise<NextResponse> {
    try {
      const body = await req.json();
      const rows = (body.rows ?? []) as KasirBatchInputRow[];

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

      const updatedCount = await this.personDAO.saveAndUpdateKasir(rows);
      const kasirList = await this.personDAO.getAllKasir();
      return NextResponse.json({ updatedCount, kasirList });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async deleteKasir(req: NextRequest): Promise<NextResponse> {
    try {
      const username = req.nextUrl.searchParams.get('username')?.trim();
      if (!username) {
        return NextResponse.json(
          { error: 'Username kasir wajib diisi!' },
          { status: 400 }
        );
      }
      const backup = await this.undoBackupDAO.captureBeforeDelete(
        'KASIR',
        username
      );
      await this.personDAO.deleteKasir(username);
      return NextResponse.json({ deleted: true, backup });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }
}
