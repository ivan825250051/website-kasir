import { nullablePositiveInt, query } from '@/lib/db';
import { hashIfNeeded, verifyPassword } from '@/lib/password';
import type { KasirDTO, MemberDTO } from '@/models/types';

interface KasirRow {
  username: string;
  password?: string;
  status_login: boolean | null;
  is_pengelola: boolean;
}

interface PelangganRow {
  id_pelanggan: string;
  nama: string;
  password?: string;
  no_meja: number | null;
  poin: number | null;
  akumulasi_poin: number | null;
}

export function mapKasirRow(row: KasirRow): KasirDTO {
  const isPengelola = Boolean(row.is_pengelola);
  return {
    username: row.username,
    statusLogin: Boolean(row.status_login),
    isPengelola,
    role: isPengelola ? 'PENGELOLA' : 'KASIR',
  };
}

export function mapPelangganRow(row: PelangganRow): MemberDTO {
  return {
    idPelanggan: row.id_pelanggan,
    nama: row.nama,
    noMeja: Number(row.no_meja ?? 0),
    poin: Number(row.poin ?? 0),
    akumulasiPoin: Number(row.akumulasi_poin ?? 0),
  };
}

export class PersonDAO {
  public async verifikasiLogin(
    usernameInput: string,
    passwordInput: string
  ): Promise<KasirDTO | null> {
    const res = await query<KasirRow>(
      `SELECT username, password, status_login, is_pengelola
       FROM public.kasir
       WHERE LOWER(username) = LOWER($1)`,
      [usernameInput.trim()]
    );
    const row = res.rows[0];
    if (!row) return null;
    if (!verifyPassword(passwordInput.trim(), row.password)) {
      return null;
    }
    await this.updateStatusLoginKasir(row.username, true);
    return {
      username: row.username,
      statusLogin: true,
      isPengelola: Boolean(row.is_pengelola),
      role: row.is_pengelola ? 'PENGELOLA' : 'KASIR',
    };
  }

  public async verifikasiPengelola(
    usernamePengelola: string,
    passwordPengelola: string
  ): Promise<boolean> {
    const res = await query<KasirRow>(
      `SELECT username, password, is_pengelola
       FROM public.kasir
       WHERE LOWER(username) = LOWER($1) AND is_pengelola = true`,
      [usernamePengelola.trim()]
    );
    const row = res.rows[0];
    if (!row) return false;
    if (verifyPassword(passwordPengelola.trim(), row.password)) {
      await this.updateStatusLoginKasir(row.username, true);
      return true;
    }
    return false;
  }

  public async verifikasiLoginMember(
    idMemberInput: string,
    passwordInput: string
  ): Promise<MemberDTO | null> {
    const res = await query<PelangganRow>(
      `SELECT id_pelanggan, nama, password, no_meja, poin, akumulasi_poin
       FROM public.pelanggan
       WHERE UPPER(id_pelanggan) = UPPER($1)`,
      [idMemberInput.trim()]
    );
    const row = res.rows[0];
    if (!row) return null;
    if (!verifyPassword(passwordInput.trim(), row.password)) {
      return null;
    }
    return mapPelangganRow(row);
  }

  public async updateStatusLoginKasir(
    username: string,
    status: boolean
  ): Promise<void> {
    if (!username || !username.trim()) return;
    await query(
      `UPDATE public.kasir SET status_login = $1 WHERE LOWER(username) = LOWER($2)`,
      [status, username.trim()]
    );
  }

  public async getAllKasir(): Promise<KasirDTO[]> {
    const res = await query<KasirRow>(
      `SELECT username, status_login, is_pengelola
       FROM public.kasir
       WHERE is_pengelola = false
       ORDER BY username ASC`
    );
    return res.rows.map(mapKasirRow);
  }

  public async saveKasir(username: string, passwordPlainOrHash: string): Promise<void> {
    const hashed = hashIfNeeded(passwordPlainOrHash);
    await query(
      `INSERT INTO public.kasir (username, password, status_login, is_pengelola)
       VALUES ($1, $2, false, false)`,
      [username.trim(), hashed]
    );
  }

  public async updateKasir(
    username: string,
    newPasswordOrEmpty: string,
    oldUsername: string
  ): Promise<boolean> {
    const existingRes = await query<{ username: string; password: string }>(
      `SELECT username, password FROM public.kasir WHERE username = $1 AND is_pengelola = false`,
      [oldUsername]
    );
    const existing = existingRes.rows[0];
    if (!existing) return false;

    const cleanUser = username.trim();
    const cleanPass = newPasswordOrEmpty.trim();
    const userChanged = cleanUser !== existing.username;
    const passChanged = cleanPass.length > 0;

    if (!userChanged && !passChanged) {
      return false;
    }

    const finalPass = passChanged ? hashIfNeeded(cleanPass) : existing.password;
    await query(
      `UPDATE public.kasir
       SET username = $1, password = $2
       WHERE username = $3 AND is_pengelola = false`,
      [cleanUser, finalPass, oldUsername]
    );
    return true;
  }

  public async deleteKasir(username: string): Promise<void> {
    await query(
      `DELETE FROM public.kasir WHERE username = $1 AND is_pengelola = false`,
      [username]
    );
  }

  public async getAllMember(): Promise<MemberDTO[]> {
    const res = await query<PelangganRow>(
      `SELECT id_pelanggan, nama, no_meja, poin, akumulasi_poin
       FROM public.pelanggan
       ORDER BY id_pelanggan ASC`
    );
    return res.rows.map(mapPelangganRow);
  }

  public async cariMember(idMemberCari: string): Promise<MemberDTO | null> {
    const res = await query<PelangganRow>(
      `SELECT id_pelanggan, nama, no_meja, poin, akumulasi_poin
       FROM public.pelanggan
       WHERE UPPER(id_pelanggan) = UPPER($1)`,
      [idMemberCari.trim()]
    );
    const row = res.rows[0];
    return row ? mapPelangganRow(row) : null;
  }

  public async generateMemberId(): Promise<string> {
    const res = await query<{ id_pelanggan: string }>(
      `SELECT id_pelanggan FROM public.pelanggan`
    );
    let maxNum = 0;
    for (const row of res.rows) {
      const mid = row.id_pelanggan?.trim().toUpperCase() ?? '';
      if (mid.startsWith('MBR-')) {
        const digits = mid.slice(4).replace(/[^0-9]/g, '');
        if (digits) {
          const n = Number.parseInt(digits, 10);
          if (Number.isFinite(n) && n > maxNum) {
            maxNum = n;
          }
        }
      }
    }
    return `MBR-${String(maxNum + 1).padStart(4, '0')}`;
  }

  public async saveMember(member: {
    idPelanggan: string;
    nama: string;
    password: string;
    noMeja?: number;
    poin?: number;
    akumulasiPoin?: number;
  }): Promise<void> {
    const hashed = hashIfNeeded(member.password);
    const poin = Math.max(0, Math.trunc(member.poin ?? 0));
    const akumulasi = Math.max(poin, Math.trunc(member.akumulasiPoin ?? poin));
    await query(
      `INSERT INTO public.pelanggan (id_pelanggan, nama, password, no_meja, poin, akumulasi_poin)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        member.idPelanggan.trim(),
        member.nama.trim(),
        hashed,
        nullablePositiveInt(member.noMeja),
        poin,
        akumulasi,
      ]
    );
  }

  public async updateMember(
    member: {
      idPelanggan: string;
      nama: string;
      password?: string;
      noMeja: number;
      poin: number;
    },
    oldId: string
  ): Promise<boolean> {
    const existingRes = await query<PelangganRow>(
      `SELECT id_pelanggan, nama, password, no_meja, poin, akumulasi_poin
       FROM public.pelanggan
       WHERE id_pelanggan = $1`,
      [oldId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return false;

    const cleanId = member.idPelanggan.trim();
    const cleanNama = member.nama.trim();
    const cleanPass = (member.password ?? '').trim();
    const newMeja = member.noMeja > 0 ? Math.trunc(member.noMeja) : 0;
    const oldMeja = Number(existing.no_meja ?? 0);
    const newPoin = Math.max(0, Math.trunc(member.poin));
    const oldPoin = Number(existing.poin ?? 0);
    const oldAkumulasi = Number(existing.akumulasi_poin ?? 0);

    const changed =
      cleanId !== existing.id_pelanggan ||
      cleanNama !== existing.nama ||
      cleanPass.length > 0 ||
      newMeja !== oldMeja ||
      newPoin !== oldPoin;

    if (!changed) {
      return false;
    }

    const finalPass = cleanPass.length > 0 ? hashIfNeeded(cleanPass) : existing.password;
    const selisihPoin = newPoin - oldPoin;
    const akumulasiBaru = oldAkumulasi + Math.max(0, selisihPoin);

    await query(
      `UPDATE public.pelanggan
       SET id_pelanggan = $1, nama = $2, password = $3, no_meja = $4, poin = $5, akumulasi_poin = $6
       WHERE id_pelanggan = $7`,
      [
        cleanId,
        cleanNama,
        finalPass,
        nullablePositiveInt(newMeja),
        newPoin,
        akumulasiBaru,
        oldId,
      ]
    );
    return true;
  }

  public async deleteMember(idPelanggan: string): Promise<void> {
    await query(`DELETE FROM public.pelanggan WHERE id_pelanggan = $1`, [idPelanggan]);
  }
}
