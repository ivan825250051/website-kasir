import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const COMMON_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
  Referer: 'https://translate.google.com/',
};

export async function GET(req: NextRequest) {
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
        headers: COMMON_HEADERS,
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
