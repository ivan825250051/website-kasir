import { randomUUID } from 'crypto';
import { nullablePositiveInt, query, withTransaction } from '@/lib/db';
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

export interface KasirBatchInputRow {
  originalUsername?: string | null;
  username: string;
  password?: string;
}

export interface MemberBatchInputRow {
  originalId?: string | null;
  idPelanggan: string;
  nama: string;
  password?: string;
  noMeja: number;
  poin: number;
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
  private static heartbeatTablePromise: Promise<void> | null = null;

  public async ensureHeartbeatTable(): Promise<void> {
    if (!PersonDAO.heartbeatTablePromise) {
      PersonDAO.heartbeatTablePromise = (async () => {
        try {
          await query(`
            CREATE TABLE IF NOT EXISTS public.kasir_session_heartbeat (
              username VARCHAR(100) PRIMARY KEY,
              session_id VARCHAR(64) NOT NULL,
              is_logged_out BOOLEAN NOT NULL DEFAULT FALSE,
              unloaded_at TIMESTAMPTZ NULL,
              last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `);
        } catch (err) {
          PersonDAO.heartbeatTablePromise = null;
          throw err;
        }
      })();
    }
    return PersonDAO.heartbeatTablePromise;
  }

  public async reapStaleKasirSessions(): Promise<void> {
    await this.ensureHeartbeatTable();
    await query(`
      UPDATE public.kasir k
         SET status_login = false
       WHERE COALESCE(k.status_login, false) = true
         AND NOT EXISTS (
           SELECT 1
             FROM public.kasir_session_heartbeat h
            WHERE h.username = LOWER(TRIM(k.username))
              AND h.is_logged_out = false
              AND (h.unloaded_at IS NULL OR h.unloaded_at >= NOW() - INTERVAL '5 seconds')
              AND h.last_seen >= NOW() - INTERVAL '90 seconds'
         )
    `);
  }

  public async verifikasiLogin(
    usernameInput: string,
    passwordInput: string
  ): Promise<KasirDTO | null> {
    await this.ensureHeartbeatTable();
    return withTransaction(async (client) => {
      const cleanUser = usernameInput.trim();
      const res = await client.query<KasirRow>(
        `SELECT username, password, COALESCE(status_login, false) AS status_login, is_pengelola
         FROM public.kasir
         WHERE LOWER(username) = LOWER($1)
         FOR UPDATE`,
        [cleanUser]
      );
      const row = res.rows[0];
      if (!row) return null;
      if (!verifyPassword(passwordInput.trim(), row.password)) {
        return null;
      }

      const lowerDbUser = row.username.trim().toLowerCase();
      const hbRes = await client.query<{ session_id: string }>(
        `SELECT session_id
           FROM public.kasir_session_heartbeat
          WHERE username = LOWER($1)
            AND is_logged_out = false
            AND unloaded_at IS NULL
            AND last_seen >= NOW() - INTERVAL '90 seconds'`,
        [lowerDbUser]
      );

      if (Boolean(row.status_login) && (hbRes.rowCount ?? 0) > 0) {
        throw new Error(
          `Akun '${row.username}' sedang aktif di perangkat lain!`
        );
      }

      const sessionToken = randomUUID();
      await client.query(
        `UPDATE public.kasir SET status_login = true
         WHERE LOWER(username) = LOWER($1)`,
        [lowerDbUser]
      );
      await client.query(
        `INSERT INTO public.kasir_session_heartbeat
           (username, session_id, is_logged_out, unloaded_at, last_seen)
         VALUES ($1, $2, false, NULL, NOW())
         ON CONFLICT (username) DO UPDATE
           SET session_id = EXCLUDED.session_id,
               is_logged_out = false,
               unloaded_at = NULL,
               last_seen = NOW()`,
        [lowerDbUser, sessionToken]
      );

      return {
        username: row.username,
        statusLogin: true,
        isPengelola: Boolean(row.is_pengelola),
        role: row.is_pengelola ? 'PENGELOLA' : 'KASIR',
        sessionToken,
      };
    });
  }

  public async logoutKasirSession(
    username: string,
    sessionToken?: string,
    reason: 'logout' | 'unload' = 'logout'
  ): Promise<void> {
    if (!username || !username.trim()) return;
    await this.ensureHeartbeatTable();

    await withTransaction(async (client) => {
      const cleanUser = username.trim();
      const lowerUser = cleanUser.toLowerCase();
      const cleanToken = (sessionToken ?? '').trim();

      await client.query(
        `SELECT username FROM public.kasir WHERE LOWER(username) = $1 FOR UPDATE`,
        [lowerUser]
      );

      const hbRes = await client.query<{ session_id: string }>(
        `SELECT session_id FROM public.kasir_session_heartbeat WHERE username = $1 FOR UPDATE`,
        [lowerUser]
      );
      const hb = hbRes.rows[0];

      if (hb && cleanToken && hb.session_id !== cleanToken) {
        return;
      }

      if (reason === 'unload') {
        if (hb) {
          await client.query(
            `UPDATE public.kasir_session_heartbeat
                SET unloaded_at = NOW(), last_seen = NOW()
              WHERE username = $1`,
            [lowerUser]
          );
        }
        await client.query(
          `UPDATE public.kasir SET status_login = false WHERE LOWER(username) = $1`,
          [lowerUser]
        );
      } else {
        const finalToken = cleanToken || hb?.session_id || 'logged-out';
        await client.query(
          `INSERT INTO public.kasir_session_heartbeat
             (username, session_id, is_logged_out, unloaded_at, last_seen)
           VALUES ($1, $2, true, NOW(), NOW())
           ON CONFLICT (username) DO UPDATE
             SET session_id = EXCLUDED.session_id,
                 is_logged_out = true,
                 unloaded_at = NOW(),
                 last_seen = NOW()`,
          [lowerUser, finalToken]
        );
        await client.query(
          `UPDATE public.kasir SET status_login = false WHERE LOWER(username) = $1`,
          [lowerUser]
        );
      }
    });
  }

  public async heartbeatKasirSession(
    username: string,
    sessionToken?: string,
    online = true
  ): Promise<{ active: boolean; sessionToken?: string }> {
    if (!username || !username.trim()) return { active: false };
    if (!online) {
      await this.logoutKasirSession(username, sessionToken, 'logout');
      return { active: false };
    }

    await this.ensureHeartbeatTable();
    await this.reapStaleKasirSessions();

    return withTransaction(async (client) => {
      const cleanUser = username.trim();
      const lowerUser = cleanUser.toLowerCase();
      const cleanToken = (sessionToken ?? '').trim();

      const kasirRes = await client.query<{ username: string }>(
        `SELECT username FROM public.kasir WHERE LOWER(username) = $1 FOR UPDATE`,
        [lowerUser]
      );
      if ((kasirRes.rowCount ?? 0) === 0) {
        return { active: false };
      }

      const hbRes = await client.query<{
        session_id: string;
        is_logged_out: boolean;
      }>(
        `SELECT session_id, is_logged_out
           FROM public.kasir_session_heartbeat
          WHERE username = $1
          FOR UPDATE`,
        [lowerUser]
      );
      const hb = hbRes.rows[0];

      if (cleanToken) {
        if (hb) {
          if (hb.session_id !== cleanToken) {
            return { active: false };
          }
          if (hb.is_logged_out) {
            await client.query(
              `UPDATE public.kasir SET status_login = false WHERE LOWER(username) = $1`,
              [lowerUser]
            );
            return { active: false };
          }
          await client.query(
            `UPDATE public.kasir_session_heartbeat
                SET last_seen = NOW(), unloaded_at = NULL
              WHERE username = $1`,
            [lowerUser]
          );
          await client.query(
            `UPDATE public.kasir SET status_login = true WHERE LOWER(username) = $1`,
            [lowerUser]
          );
          return { active: true, sessionToken: cleanToken };
        }

        await client.query(
          `INSERT INTO public.kasir_session_heartbeat
             (username, session_id, is_logged_out, unloaded_at, last_seen)
           VALUES ($1, $2, false, NULL, NOW())`,
          [lowerUser, cleanToken]
        );
        await client.query(
          `UPDATE public.kasir SET status_login = true WHERE LOWER(username) = $1`,
          [lowerUser]
        );
        return { active: true, sessionToken: cleanToken };
      }

      if (hb && hb.is_logged_out) {
        return { active: false };
      }

      const token = hb ? hb.session_id : randomUUID();
      await client.query(
        `INSERT INTO public.kasir_session_heartbeat
           (username, session_id, is_logged_out, unloaded_at, last_seen)
         VALUES ($1, $2, false, NULL, NOW())
         ON CONFLICT (username) DO UPDATE
           SET session_id = EXCLUDED.session_id,
               is_logged_out = false,
               unloaded_at = NULL,
               last_seen = NOW()`,
        [lowerUser, token]
      );
      await client.query(
        `UPDATE public.kasir SET status_login = true WHERE LOWER(username) = $1`,
        [lowerUser]
      );
      return { active: true, sessionToken: token };
    });
  }

  public async verifikasiPengelola(
    usernamePengelola: string,
    passwordPengelola: string
  ): Promise<boolean> {
    const res = await query<{ password: string }>(
      `SELECT password
       FROM public.kasir
       WHERE LOWER(username) = LOWER($1) AND is_pengelola = true`,
      [usernamePengelola.trim()]
    );
    const row = res.rows[0];
    if (!row) return false;
    return verifyPassword(passwordPengelola.trim(), row.password);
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
    await this.reapStaleKasirSessions();
    const res = await query<KasirRow>(
      `SELECT username, COALESCE(status_login, false) AS status_login, is_pengelola
       FROM public.kasir
       WHERE is_pengelola = false
       ORDER BY username ASC`
    );
    return res.rows.map(mapKasirRow);
  }

  public async saveKasir(
    username: string,
    passwordPlainOrHash: string
  ): Promise<void> {
    const hashed = hashIfNeeded(passwordPlainOrHash);
    await query(
      `INSERT INTO public.kasir (username, password, status_login, is_pengelola)
       VALUES ($1, $2, false, false)`,
      [username.trim(), hashed]
    );
  }

  public async saveAndUpdateKasir(rows: KasirBatchInputRow[]): Promise<number> {
    return withTransaction(async (client) => {
      let updatedCount = 0;
      for (const row of rows) {
        const cleanUser = String(row.username ?? '').trim();
        const cleanPass = String(row.password ?? '').trim();
        const oldUser = row.originalUsername
          ? String(row.originalUsername).trim()
          : '';

        if (!oldUser) {
          const hashed = hashIfNeeded(cleanPass);
          await client.query(
            `INSERT INTO public.kasir (username, password, status_login, is_pengelola)
             VALUES ($1, $2, false, false)`,
            [cleanUser, hashed]
          );
          updatedCount++;
        } else {
          const existingRes = await client.query<{
            username: string;
            password: string;
          }>(
            `SELECT username, password FROM public.kasir WHERE username = $1 AND is_pengelola = false`,
            [oldUser]
          );
          const existing = existingRes.rows[0];
          if (!existing) continue;

          const userChanged = cleanUser !== existing.username;
          const passChanged = cleanPass.length > 0;
          if (!userChanged && !passChanged) continue;

          const finalPass = passChanged
            ? hashIfNeeded(cleanPass)
            : existing.password;
          await client.query(
            `UPDATE public.kasir
             SET username = $1, password = $2
             WHERE username = $3 AND is_pengelola = false`,
            [cleanUser, finalPass, oldUser]
          );
          updatedCount++;
        }
      }
      return updatedCount;
    });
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
    const res = await query<{ max_num: string | number }>(
      `SELECT COALESCE(MAX(CAST(
         NULLIF(regexp_replace(SUBSTRING(UPPER(TRIM(id_pelanggan)) FROM 5), '[^0-9]', '', 'g'), '')
         AS BIGINT)), 0) AS max_num
       FROM public.pelanggan
       WHERE UPPER(TRIM(id_pelanggan)) LIKE 'MBR-%'`
    );
    const maxNum = Number(res.rows[0]?.max_num ?? 0);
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

  public async saveAndUpdateMembers(
    rows: MemberBatchInputRow[]
  ): Promise<number> {
    return withTransaction(async (client) => {
      let updatedCount = 0;
      for (const row of rows) {
        const cleanId = String(row.idPelanggan ?? '').trim();
        const cleanNama = String(row.nama ?? '').trim();
        const cleanPass = String(row.password ?? '').trim();
        const newMeja = Number(row.noMeja ?? 0) > 0 ? Math.trunc(row.noMeja) : 0;
        const newPoin = Math.max(0, Math.trunc(Number(row.poin ?? 0)));
        const oldId = row.originalId ? String(row.originalId).trim() : '';

        if (!oldId) {
          const hashed = hashIfNeeded(cleanPass);
          await client.query(
            `INSERT INTO public.pelanggan (id_pelanggan, nama, password, no_meja, poin, akumulasi_poin)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              cleanId,
              cleanNama,
              hashed,
              nullablePositiveInt(newMeja),
              newPoin,
              newPoin,
            ]
          );
          updatedCount++;
        } else {
          const existingRes = await client.query<PelangganRow>(
            `SELECT id_pelanggan, nama, password, no_meja, poin, akumulasi_poin
             FROM public.pelanggan
             WHERE id_pelanggan = $1`,
            [oldId]
          );
          const existing = existingRes.rows[0];
          if (!existing) continue;

          const oldMeja = Number(existing.no_meja ?? 0);
          const oldPoin = Number(existing.poin ?? 0);
          const oldAkumulasi = Number(existing.akumulasi_poin ?? 0);

          const changed =
            cleanId !== existing.id_pelanggan ||
            cleanNama !== existing.nama ||
            cleanPass.length > 0 ||
            newMeja !== oldMeja ||
            newPoin !== oldPoin;

          if (!changed) continue;

          const finalPass =
            cleanPass.length > 0 ? hashIfNeeded(cleanPass) : existing.password;
          const selisihPoin = newPoin - oldPoin;
          const akumulasiBaru = oldAkumulasi + Math.max(0, selisihPoin);

          await client.query(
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
          updatedCount++;
        }
      }
      return updatedCount;
    });
  }

  public async deleteMember(idPelanggan: string): Promise<void> {
    await query(`DELETE FROM public.pelanggan WHERE id_pelanggan = $1`, [
      idPelanggan,
    ]);
  }
}
