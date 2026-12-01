import { resolveMedia } from './storage';
let workerPromise: Promise<any> | undefined;

// VINs never contain I, O or Q, so restricting Tesseract to this set stops 0/O and 1/I mix-ups.
const VIN_CHARSET = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const VIN_TOKEN = /^[A-HJ-NPR-Z0-9]{17}$/;
// Several image sizes and page layouts each misread different characters on stamped
// plates; a per-position vote across them recovers the VIN far more reliably than one pass.
const VIN_WIDTHS = [1500, 1200, 1800];

interface Crop { x: number; y: number; width: number; height: number }
const FULL_FRAME: Crop = { x: 0, y: 0, width: 1, height: 1 };
// Live camera shots usually have the plate in the middle with other surfaces around it; a
// centre crop keeps those surfaces from skewing contrast and shrinking the characters.
const CENTRE_BAND: Crop = { x: 0.05, y: 0.25, width: 0.9, height: 0.5 };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

/**
 * Prepares a VIN photo for Tesseract: dark text on a light background, contrast-stretched
 * and rotated level. Stamped/embossed plates are usually light characters on a dark plate,
 * so the image is inverted when the background is dark.
 */
async function preprocessVin(image: HTMLImageElement, targetWidth: number, crop: Crop = FULL_FRAME): Promise<string> {
  const sx = Math.round(image.naturalWidth * crop.x), sy = Math.round(image.naturalHeight * crop.y);
  const sw = Math.max(1, Math.round(image.naturalWidth * crop.width)), sh = Math.max(1, Math.round(image.naturalHeight * crop.height));
  const scale = Math.min(4, targetWidth / sw);
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return image.src;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);

  const frame = ctx.getImageData(0, 0, width, height);
  const px = frame.data;
  const gray = new Uint8ClampedArray(width * height);
  const histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) {
    const value = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
    gray[i] = value;
    histogram[value]++;
  }

  const percentile = (p: number) => {
    let seen = 0;
    const target = gray.length * p;
    for (let v = 0; v < 256; v++) { seen += histogram[v]; if (seen >= target) return v; }
    return 255;
  };
  const low = percentile(0.02);
  const high = Math.max(low + 1, percentile(0.98));
  // Characters are the minority of pixels, so a dark median means light text on a dark plate.
  const invert = percentile(0.5) < (low + high) / 2;

  const stretched = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) {
    let v = ((gray[i] - low) * 255) / (high - low);
    if (invert) v = 255 - v;
    stretched[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = stretched[i];
    px[i * 4 + 3] = 255;
  }
  ctx.putImageData(frame, 0, 0);

  const angle = estimateSkew(adaptiveThreshold(stretched, width, height), width, height);
  return rotateCanvas(canvas, angle).toDataURL('image/png');
}

/** Local-mean threshold (0 = ink, 255 = background); copes with glare and shadow across a plate. */
function adaptiveThreshold(gray: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const radius = Math.max(8, Math.round(Math.min(width, height) / 6));
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(gray.length);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
      const sum = integral[y1 * stride + x1] - integral[y0 * stride + x1] - integral[y1 * stride + x0] + integral[y0 * stride + x0];
      out[y * width + x] = gray[y * width + x] < (sum / ((y1 - y0) * (x1 - x0))) * 0.85 ? 0 : 255;
    }
  }
  return out;
}

/**
 * Finds the rotation (degrees, within ±12) that lines character edges up into the sharpest
 * rows: a projection-profile deskew. Edges are used rather than ink, because solid dark
 * patches have few edges and a row of characters has many.
 */
function estimateSkew(binary: Uint8ClampedArray, width: number, height: number): number {
  const points: number[] = [];
  const step = Math.max(1, Math.round(Math.sqrt((width * height) / 120000)));
  for (let y = 0; y < height; y += step) for (let x = 1; x < width; x++) if (binary[y * width + x] !== binary[y * width + x - 1]) points.push(x, y);
  if (points.length < 40) return 0;
  let bestAngle = 0, bestScore = -1;
  for (let deg = -12; deg <= 12; deg += 0.5) {
    const t = Math.tan((deg * Math.PI) / 180);
    const rows = new Map<number, number>();
    for (let i = 0; i < points.length; i += 2) {
      const row = Math.round((points[i + 1] - points[i] * t) / step);
      rows.set(row, (rows.get(row) || 0) + 1);
    }
    let score = 0;
    for (const count of rows.values()) score += count * count;
    if (score > bestScore) { bestScore = score; bestAngle = deg; }
  }
  return bestAngle;
}

/** Rotates by -angle degrees (undoing the measured skew) onto a white background. */
function rotateCanvas(source: HTMLCanvasElement, angle: number): HTMLCanvasElement {
  if (!angle) return source;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-angle * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

export interface VinCandidate { vin: string; weight: number }

// World Manufacturer Identifiers (VIN positions 1-3) for brands sold in Australia. Used only
// to settle OCR disagreements in those three characters, never to reject a VIN.
const KNOWN_WMIS = new Set([
  // Toyota / Lexus
  'JTD', 'JTE', 'JTF', 'JTG', 'JTH', 'JTJ', 'JTK', 'JTL', 'JTM', 'JTN', 'JT1', 'JT2', 'JT3', 'MR0', 'MR1', 'MR2', '6T1',
  // Hyundai / Kia / Genesis
  'KMH', 'KM8', 'KMF', 'KMJ', 'KNA', 'KNC', 'KND', 'KNE', 'KNM', 'MAL',
  // Mazda / Nissan / Mitsubishi / Subaru / Honda / Suzuki / Isuzu
  'JM0', 'JM1', 'JM6', 'JMZ', 'MM0', 'JN1', 'JN8', 'MNT', 'SJN', 'VSK', 'JA3', 'JA4', 'JMY', 'ML3', 'MMB', 'MMC',
  'JF1', 'JF2', 'JHM', 'JHL', 'MRH', 'JS2', 'JS3', 'MA3', 'TSM', 'MPA', 'JAA',
  // Ford / Holden / GM
  'WF0', '6FP', 'MPB', '1FA', '1FT', '6G1', '6G2', '6GZ', '6H8', '1GC', '1GT',
  // VW Group / BMW / Mercedes / Volvo / Stellantis / JLR / Renault
  'WVW', 'WVG', 'WV1', 'WV2', 'WV3', 'WAU', 'WUA', 'TMB', 'VSS', 'WP0', 'WP1', 'WBA', 'WBS', 'WBY', 'WMW',
  'WDB', 'WDD', 'WDC', 'WDF', 'W1K', 'W1N', 'W1V', 'W1T', 'YV1', 'YV4', 'LYV', 'VF1', 'VF3', 'VF7', 'ZFA', 'ZAR',
  '1C4', '1C6', 'SAL', 'SAJ', 'SAD',
  // Chinese brands (MG, BYD, GWM/Haval, Chery/Omoda/Jaecoo, Geely, LDV, Tesla China)
  'LSJ', 'LGX', 'LC0', 'LGW', 'LVV', 'LNN', 'LB3', 'L6T', 'LSK', 'LRW', 'LUR', '5YJ', '7SA', 'XP7',
]);

/** Per-position vote across 17-character readings, weighted by Tesseract's word confidence. */
export function voteVin(candidates: VinCandidate[]): string | undefined {
  if (!candidates.length) return undefined;
  let vin = '';
  for (let i = 0; i < 17; i++) {
    const scores = new Map<string, number>();
    for (const { vin: reading, weight } of candidates) scores.set(reading[i], (scores.get(reading[i]) || 0) + weight);
    // Ties go to the earliest candidate's character, since attempts run best-first.
    let best = candidates[0].vin[i];
    for (const [char, score] of scores) if (score > (scores.get(best) || 0)) best = char;
    vin += best;
  }
  if (!KNOWN_WMIS.has(vin.slice(0, 3))) {
    // Readings disagreed on the manufacturer code; prefer the best-supported real one.
    const wmiScores = new Map<string, number>();
    for (const { vin: reading, weight } of candidates) {
      const wmi = reading.slice(0, 3);
      if (KNOWN_WMIS.has(wmi)) wmiScores.set(wmi, (wmiScores.get(wmi) || 0) + weight);
    }
    const known = [...wmiScores].sort((a, b) => b[1] - a[1])[0];
    if (known) vin = known[0] + vin.slice(3);
  }
  return vin;
}

async function getWorker() {
  const { createWorker, OEM } = await import('tesseract.js');
  const base = `${import.meta.env.BASE_URL}ocr`;
  workerPromise ||= createWorker('eng', OEM.LSTM_ONLY, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false });
  return workerPromise;
}

async function recognizeVin(worker: any, src: string): Promise<string | undefined> {
  const { PSM } = await import('tesseract.js');
  const image = await loadImage(src);
  const candidates: VinCandidate[] = [];
  try {
    for (const [crop, width] of [FULL_FRAME, CENTRE_BAND].flatMap(c => VIN_WIDTHS.map(w => [c, w] as const))) {
      const prepared = await preprocessVin(image, width, crop);
      for (const psm of [PSM.AUTO, PSM.SINGLE_BLOCK]) {
        await worker.setParameters({ tessedit_char_whitelist: VIN_CHARSET, tessedit_pageseg_mode: psm });
        const { data } = await worker.recognize(prepared, {}, { text: true, blocks: true });
        if (!data.text?.trim()) continue;
        const words = (data.blocks || []).flatMap((b: any) => b.paragraphs || []).flatMap((p: any) => p.lines || []).flatMap((l: any) => l.words || []);
        for (const word of words) {
          const token = String(word.text || '').toUpperCase();
          if (VIN_TOKEN.test(token)) candidates.push({ vin: token, weight: Math.max(1, word.confidence || 0) });
        }
      }
    }
  } finally {
    // The worker is shared with odometer reads, so restore the defaults.
    await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: PSM.AUTO });
  }
  // A wrong VIN is worse than none: only trust the vote when several readings back it and
  // it starts with a real manufacturer code. Otherwise return nothing so the caller falls
  // back to the AI reader or manual entry instead of accepting a near-miss.
  const vin = candidates.length >= 2 ? voteVin(candidates) : undefined;
  return vin && KNOWN_WMIS.has(vin.slice(0, 3)) ? vin : undefined;
}

export async function recognizeEvidence(uri: string, ruleKey: string): Promise<string | undefined> {
  if (!/vin|odo/i.test(ruleKey)) return undefined;
  try {
    const worker = await getWorker();
    const src = resolveMedia(uri);
    if (/vin/i.test(ruleKey)) return await recognizeVin(worker, src);
    const result = await worker.recognize(src);
    return result.data.text?.trim() || undefined;
  } catch (error) { console.warn('OCR unavailable. Enter or verify the VIN/odometer manually.', error); workerPromise = undefined; return undefined; }
}
