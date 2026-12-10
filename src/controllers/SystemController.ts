import { NextRequest, NextResponse } from 'next/server';
import { UndoBackupDAO } from '@/dao/UndoBackupDAO';
import type { RecordBackupDTO } from '@/models/types';

const TTS_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
  Referer: 'https://translate.google.com/',
};

export class SystemController {
  private readonly undoBackupDAO = new UndoBackupDAO();

  public async handleUndo(req: NextRequest): Promise<NextResponse> {
    try {
      const body = (await req.json()) as {
        action: 'RESTORE' | 'DELETE';
        backup: RecordBackupDTO;
      };

      if (!body.backup) {
        return NextResponse.json({ ok: true });
      }

      if (body.action === 'RESTORE') {
        await this.undoBackupDAO.restore(body.backup);
      } else if (body.action === 'DELETE') {
        await this.undoBackupDAO.delete(body.backup);
      }

      return NextResponse.json({ ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  public async getTtsAudio(req: NextRequest): Promise<NextResponse> {
    const text = req.nextUrl.searchParams.get('text')?.trim();
    if (!text) {
      return NextResponse.json({ error: 'Missing text' }, { status: 400 });
    }

    const encoded = encodeURIComponent(text);
    const endpoints = [
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=tw-ob&q=${encoded}`,
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=id&client=gtx&q=${encoded}`,
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=tw-ob&q=${encoded}`,
    ];

    for (let i = 0; i < endpoints.length; i++) {
      try {
        const upstream = await fetch(endpoints[i], {
          headers: TTS_HEADERS,
          signal: AbortSignal.timeout(6000),
        });
        if (upstream.ok) {
          const audioBuffer = await upstream.arrayBuffer();
          const bytes = new Uint8Array(audioBuffer);
          if (bytes.byteLength > 512 && bytes[0] !== 0x3c) {
            return new NextResponse(audioBuffer, {
              status: 200,
              headers: {
                'Content-Type': 'audio/mpeg',
                'Cache-Control': 'private, max-age=3600',
              },
            });
          }
        }
      } catch {
        // try next endpoint
      }

      if (i < endpoints.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    return NextResponse.json(
      { error: 'TTS upstream unavailable' },
      { status: 502 }
    );
  }
}
