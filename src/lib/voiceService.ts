import type { StrukDTO } from '@/models/types';

function extractLast3Digits(idTransaksi?: string | null): string {
  if (!idTransaksi) return '000';
  const digitsOnly = idTransaksi.replace(/\D+/g, '');
  if (digitsOnly.length >= 3) {
    return digitsOnly.slice(-3);
  }
  return digitsOnly || idTransaksi;
}

function extractCleanCustomerName(struk: StrukDTO): string {
  if (struk.namaPelanggan && struk.namaPelanggan.trim()) {
    return struk.namaPelanggan.trim();
  }
  const formatted = struk.formattedPelanggan || 'Pelanggan Umum';
  const mejaIdx = formatted.indexOf(' (Meja');
  if (mejaIdx > 0) return formatted.slice(0, mejaIdx).trim();
  const takeawayIdx = formatted.indexOf(' (Takeaway)');
  if (takeawayIdx > 0) return formatted.slice(0, takeawayIdx).trim();
  return formatted.trim();
}

async function playChime(): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, durationSec: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + startOffset + durationSec
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + durationSec);
    };

    playTone(784, 0, 0.15);
    playTone(1046, 0.17, 0.22);
    await new Promise((resolve) => setTimeout(resolve, 420));
    await ctx.close().catch(() => {});
  } catch {
    // ignore AudioContext restriction errors
  }
}

async function playGoogleTtsAudio(text: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}`);
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);

    return await new Promise<boolean>((resolve) => {
      const audio = new Audio(url);
      audio.volume = 1.0;
      const cleanup = (ok: boolean) => {
        URL.revokeObjectURL(url);
        resolve(ok);
      };
      audio.onended = () => cleanup(true);
      audio.onerror = () => cleanup(false);
      audio.play().catch(() => cleanup(false));
    });
  } catch {
    return false;
  }
}

function playWebSpeechFallback(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'id-ID';
      utter.rate = 0.95;
      utter.volume = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) {
        utter.voice = idVoice;
      }

      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
      // Safety timeout in case speechSynthesis hangs
      setTimeout(resolve, 6500);
    } catch {
      resolve();
    }
  });
}

export async function playOrderCallAnnouncement(struk: StrukDTO): Promise<void> {
  const tigaDigit = extractLast3Digits(struk.idTransaksi);
  const namaPelanggan = extractCleanCustomerName(struk);
  const kalimat = `Pesanan ${tigaDigit}, atas nama ${namaPelanggan}.`;

  await playChime();
  const playedRemote = await playGoogleTtsAudio(kalimat);
  if (!playedRemote) {
    await playWebSpeechFallback(kalimat);
  }
}
