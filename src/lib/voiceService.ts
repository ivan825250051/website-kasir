import type { StrukDTO } from '@/models/types';

export interface VoiceQueueState {
  activeId: string | null;
  queue: string[];
}

interface QueueItem {
  id: string;
  text: string;
  audioPromise: Promise<string | null>;
}

const audioUrlCache = new Map<string, Promise<string | null>>();
let pendingQueue: QueueItem[] = [];
let activeItem: QueueItem | null = null;
let processing = false;
let currentAudio: HTMLAudioElement | null = null;
let queueGeneration = 0;
const listeners = new Set<(state: VoiceQueueState) => void>();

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

export function buildAnnouncementText(struk: StrukDTO): string {
  const tigaDigit = extractLast3Digits(struk.idTransaksi);
  const namaPelanggan = extractCleanCustomerName(struk);
  return `Pesanan ${tigaDigit}, atas nama ${namaPelanggan}.`;
}

function getSnapshot(): VoiceQueueState {
  return {
    activeId: activeItem ? activeItem.id : null,
    queue: pendingQueue.map((item) => item.id),
  };
}

function notifyListeners(): void {
  const snap = getSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      // ignore listener errors
    }
  });
}

function fetchAndCacheTtsUrl(text: string): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = audioUrlCache.get(text);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}`);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size <= 512) return null;
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  })().then((url) => {
    if (!url) {
      audioUrlCache.delete(text);
    }
    return url;
  });

  audioUrlCache.set(text, promise);
  return promise;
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
    const playTone = (
      freq: number,
      startOffset: number,
      durationSec: number
    ) => {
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

function playAudioUrl(url: string, gen: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (gen !== queueGeneration) {
      resolve(false);
      return;
    }
    const audio = new Audio(url);
    audio.volume = 1.0;
    currentAudio = audio;
    const finish = (ok: boolean) => {
      if (currentAudio === audio) {
        currentAudio = null;
      }
      resolve(ok);
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.play().catch(() => finish(false));
  });
}

function playWebSpeechFallback(text: string, gen: number): Promise<void> {
  return new Promise((resolve) => {
    if (
      gen !== queueGeneration ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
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
      setTimeout(resolve, 6500);
    } catch {
      resolve();
    }
  });
}

async function processQueue(): Promise<void> {
  if (processing) return;
  processing = true;

  try {
    while (pendingQueue.length > 0) {
      const gen = queueGeneration;
      const next = pendingQueue.shift() ?? null;
      if (!next) break;
      activeItem = next;
      notifyListeners();

      const audioUrl = await next.audioPromise;
      if (gen !== queueGeneration) break;

      await playChime();
      if (gen !== queueGeneration) break;

      const playedAudio = audioUrl ? await playAudioUrl(audioUrl, gen) : false;
      if (!playedAudio && gen === queueGeneration) {
        await playWebSpeechFallback(next.text, gen);
      }

      activeItem = null;
      notifyListeners();

      if (pendingQueue.length > 0 && gen === queueGeneration) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
  } finally {
    activeItem = null;
    processing = false;
    notifyListeners();
  }
}

export function warmUpVoice(): void {
  if (typeof window === 'undefined') return;
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  } catch {
    // ignore speechSynthesis errors
  }
}

export function enqueue(id: string, text: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  if (activeItem?.id === cleanId || pendingQueue.some((i) => i.id === cleanId)) {
    notifyListeners();
    return;
  }

  const audioPromise = fetchAndCacheTtsUrl(text);
  pendingQueue.push({ id: cleanId, text, audioPromise });
  notifyListeners();
  void processQueue();
}

export function enqueueStrukCall(struk: StrukDTO): void {
  enqueue(struk.idTransaksi, buildAnnouncementText(struk));
}

export function batalkanAntrean(idTransaksi: string): void {
  const cleanId = idTransaksi.trim();
  if (!cleanId) return;
  const beforeLen = pendingQueue.length;
  pendingQueue = pendingQueue.filter((item) => item.id !== cleanId);
  if (pendingQueue.length !== beforeLen) {
    notifyListeners();
  }
}

export function clearQueue(): void {
  queueGeneration++;
  pendingQueue = [];
  activeItem = null;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  notifyListeners();
}

export function subscribeVoiceQueue(
  onChange: (state: VoiceQueueState) => void
): () => void {
  listeners.add(onChange);
  onChange(getSnapshot());
  return () => {
    listeners.delete(onChange);
  };
}

export async function playOrderCallAnnouncement(struk: StrukDTO): Promise<void> {
  enqueueStrukCall(struk);
}
