const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '*': 'nwnnwnwnn',
};

const CODE39_REVERSE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(CODE39_MAP).map(([char, pattern]) => [pattern, char])
);

export function drawCode39Barcode(
  canvas: HTMLCanvasElement,
  rawCode: string,
  menuName: string
): void {
  const cleanCode = rawCode.toUpperCase().replace(/[^0-9A-Z\-]/g, '');
  const fullCode = `*${cleanCode}*`;

  const narrowWidth = 2;
  const wideWidth = 5;
  const quietZone = 24;
  let totalBarsWidth = 0;

  for (let i = 0; i < fullCode.length; i++) {
    const pattern = CODE39_MAP[fullCode[i]] ?? CODE39_MAP['-'];
    for (let j = 0; j < pattern.length; j++) {
      totalBarsWidth += pattern[j] === 'w' ? wideWidth : narrowWidth;
    }
    if (i < fullCode.length - 1) {
      totalBarsWidth += narrowWidth;
    }
  }

  const canvasWidth = Math.max(360, totalBarsWidth + quietZone * 2);
  const canvasHeight = 165;

  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`VOUCHER MENU: ${menuName.toUpperCase()}`, canvasWidth / 2, 24);

  const startX = (canvasWidth - totalBarsWidth) / 2;
  const barTop = 36;
  const barHeight = 92;
  let currentX = startX;

  for (let i = 0; i < fullCode.length; i++) {
    const pattern = CODE39_MAP[fullCode[i]] ?? CODE39_MAP['-'];
    for (let j = 0; j < pattern.length; j++) {
      const isBar = j % 2 === 0;
      const w = pattern[j] === 'w' ? wideWidth : narrowWidth;
      if (isBar) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(currentX, barTop, w, barHeight);
      }
      currentX += w;
    }
    currentX += narrowWidth;
  }

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 15px Consolas, ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(cleanCode, canvasWidth / 2, barTop + barHeight + 22);
}

export function extractVoucherCodeFromFileName(fileName: string): string | null {
  if (!fileName) return null;
  const upper = fileName.toUpperCase();
  if (upper.startsWith('BARCODE-VCR-') && upper.endsWith('.PNG')) {
    return upper.slice('BARCODE-'.length, upper.length - 4);
  }
  return null;
}

function decodeSingleSymbol(runs: number[], index: number): string | null {
  if (index + 8 >= runs.length) return null;

  let minW = Number.MAX_SAFE_INTEGER;
  let maxW = Number.MIN_SAFE_INTEGER;
  for (let j = 0; j < 9; j++) {
    const w = runs[index + j];
    if (w < minW) minW = w;
    if (w > maxW) maxW = w;
  }

  if (minW <= 0 || maxW > minW * 8) return null;

  const mid = (minW + maxW) / 2;
  let pattern = '';
  let wideCount = 0;

  for (let j = 0; j < 9; j++) {
    if (runs[index + j] > mid) {
      pattern += 'w';
      wideCount++;
    } else {
      pattern += 'n';
    }
  }

  return wideCount === 3 ? (CODE39_REVERSE_MAP[pattern] ?? null) : null;
}

function decodeScanline(imageData: ImageData, y: number): string | null {
  const { width, data } = imageData;
  const lums = new Int32Array(width);
  const rowOffset = y * width * 4;

  for (let x = 0; x < width; x++) {
    const idx = rowOffset + x * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    lums[x] = Math.trunc((r * 299 + g * 587 + b * 114) / 1000);
  }

  const isBlack = new Uint8Array(width);
  const windowRadius = Math.max(24, Math.trunc(width / 12));

  for (let x = 0; x < width; x++) {
    const start = Math.max(0, x - windowRadius);
    const end = Math.min(width - 1, x + windowRadius);
    let minL = 255;
    let maxL = 0;
    for (let k = start; k <= end; k += 2) {
      const v = lums[k];
      if (v < minL) minL = v;
      if (v > maxL) maxL = v;
    }
    const threshold = maxL - minL > 35 ? Math.trunc((minL + maxL) / 2) : 128;
    isBlack[x] = lums[x] < threshold ? 1 : 0;
  }

  const runs: number[] = [];
  const runColors: boolean[] = [];
  let x = 0;

  while (x < width) {
    const color = isBlack[x] === 1;
    let count = 0;
    while (x < width && (isBlack[x] === 1) === color) {
      count++;
      x++;
    }
    runs.push(count);
    runColors.push(color);
  }

  if (runs.length < 29) return null;

  for (let startIdx = 0; startIdx + 29 < runs.length; startIdx++) {
    if (!runColors[startIdx]) continue;
    const firstChar = decodeSingleSymbol(runs, startIdx);
    if (firstChar !== '*') continue;

    let decoded = '';
    let cursor = startIdx + 10;
    while (cursor + 8 < runs.length) {
      const ch = decodeSingleSymbol(runs, cursor);
      if (ch == null) break;
      if (ch === '*') {
        if (decoded.startsWith('VCR-') && decoded.length >= 8) {
          return decoded;
        }
        break;
      }
      decoded += ch;
      cursor += 10;
    }
  }
  return null;
}

export function decodeVoucherCodeFromImageData(imageData: ImageData): string | null {
  if (!imageData || imageData.width <= 0 || imageData.height <= 0) return null;
  const ratios = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7];
  for (const r of ratios) {
    const y = Math.trunc(imageData.height * r);
    if (y < 0 || y >= imageData.height) continue;
    const res = decodeScanline(imageData, y);
    if (res && res.startsWith('VCR-')) {
      return res;
    }
  }
  return null;
}
