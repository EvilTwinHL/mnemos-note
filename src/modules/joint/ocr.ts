// Зчитування ваги зі знімка екрана ваг (перенесено з WTrack). Нічого нікуди не надсилається: розпізнавання
// (Tesseract, WebAssembly) працює на самому пристрої, а його файли віддає наш же сайт із папки ocr/.
// parseScaleText навмисно окрема чиста функція: крихка частина (зіпсований текст → числа) має перевірки.

export type MetricKey = 'weight' | 'bmi' | 'bodyFatPct' | 'bodyFatKg'

const LIMITS: Record<MetricKey, { min: number; max: number; decimals: number }> = {
  weight: { min: 20, max: 350, decimals: 2 },
  bmi: { min: 8, max: 80, decimals: 1 },
  bodyFatPct: { min: 2, max: 75, decimals: 1 },
  bodyFatKg: { min: 0.5, max: 200, decimals: 1 },
}
const isPlausible = (key: MetricKey, v: number): boolean => Number.isFinite(v) && v >= LIMITS[key].min && v <= LIMITS[key].max
const roundMetric = (key: MetricKey, v: number): number => Number(v.toFixed(LIMITS[key].decimals))

export interface ScanResult {
  values: Partial<Record<MetricKey, number>>;
  /** Local-time instant read off the screenshot, as an ISO string. */
  measuredAt: string | null;
  /** Values that disagree with each other and should be checked by eye. */
  suspect: MetricKey[];
  rawText: string;
  /** Mean OCR confidence, 0–100. */
  confidence: number;
}

// --- text normalisation ----------------------------------------------------

const TURKISH_FOLD: Record<string, string> = {
  ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g",
  ç: "c", Ç: "c", ö: "o", Ö: "o", ü: "u", Ü: "u",
};

/** Lowercases and strips diacritics so "Ağırlık" and "Agirlik" compare equal. */
export function fold(text: string): string {
  return text
    .replace(/[ıİşŞğĞçÇöÖüÜ]/g, (ch) => TURKISH_FOLD[ch] ?? ch)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Edit distance, used to forgive a letter or two that OCR got wrong. */
function distance(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = temp;
    }
  }
  return row[b.length];
}

/** Digits OCR puts inside words in place of letters. */
const DIGIT_AS_LETTER: Record<string, string> = { "0": "o", "1": "i", "5": "s", "6": "g", "8": "b", "9": "g" };

/**
 * The words of a row. A word that mixes letters and digits ("Ya9", "Agir1ik")
 * is also offered with the digits read as letters; a bare number is left alone.
 */
function wordsOf(folded: string): string[] {
  const out: string[] = [];
  for (const token of folded.split(/[^a-z0-9Ѐ-ӿ]+/)) {
    if (!token) continue;
    if (/[a-zЀ-ӿ]/.test(token)) {
      out.push(token.replace(/[0-9]/g, ""));
      if (/[0-9]/.test(token)) out.push(token.replace(/[0156 89]/g, (d) => DIGIT_AS_LETTER[d] ?? d));
    }
  }
  return out.filter(Boolean);
}

/** Does any word match `target`, allowing `slack` wrong letters? */
function hasWord(words: string[], target: string, slack: number): boolean {
  return words.some((w) => Math.abs(w.length - target.length) <= slack && distance(w, target) <= slack);
}

// --- what a row is about ---------------------------------------------------

/** Rows about other things. Skipped, so they cannot be mistaken for the four. */
const OTHER_ROWS = [
  "viseral", "visseral", "visceral", "вісцерал",
  "deri alti", "subcut", "підшкір",
  "muscle", "iskelet", "skelet", "скелет", "мязи", "мʼязи", "мязов", "мʼязов",
  "kemik", "bone", "кіст",
  "protein", "білок",
  "bazal", "metabolik", "metabolic", "метабол",
  "puan", "score", "оцінк",
  "vucut suyu", "su orani", "water", "вода",
  "yagsiz", "lean", "знежир",
];

/**
 * Rows that carry a number but are not a measurement: comparisons with the
 * previous weigh-in, 30-day records, range scales and the like.
 */
const NOISE = [
  "son olcume gore", "gore (", "gunluk", "en iyi", "ortalama", "hedef",
  "since last", "best in", "average", "goal", "target", "range",
  "від попереднього", "найкраще", "середнє", "ціль",
];

type Row = "weight" | "bmi" | "bodyFatPct" | "bodyFatKg" | null;

/**
 * Decides which of the four measurements a row is. A fat row is told apart by
 * its unit: "(%)" is the percentage, "(kg)" or a "weight/mass" word is the mass.
 */
function classify(folded: string): Row {
  if (NOISE.some((x) => folded.includes(x)) || OTHER_ROWS.some((x) => folded.includes(x))) return null;

  const words = wordsOf(folded);
  const pct = folded.includes("%");
  const kg = /(^|[^a-z])(kg|кг)([^a-z]|$)/.test(folded) || /\((kg|кг)/.test(folded);
  const mass =
    hasWord(words, "agirligi", 3) ||
    hasWord(words, "agirlik", 2) ||
    hasWord(words, "weight", 1) ||
    hasWord(words, "mass", 1) ||
    hasWord(words, "kutle", 1) ||
    hasWord(words, "маса", 1) ||
    hasWord(words, "вага", 1);

  if (hasWord(words, "bmi", 1) || hasWord(words, "vki", 1) || hasWord(words, "імт", 1) || hasWord(words, "imt", 1)) {
    return "bmi";
  }

  if (hasWord(words, "yag", 1) || hasWord(words, "fat", 1) || hasWord(words, "жир", 1)) {
    if (pct && !kg) return "bodyFatPct";
    if (kg || mass) return "bodyFatKg";
    return "bodyFatPct";
  }

  if (hasWord(words, "agirlik", 2) || hasWord(words, "weight", 1) || hasWord(words, "вага", 1) || hasWord(words, "вес", 1)) {
    return "weight";
  }
  return null;
}

// --- number parsing --------------------------------------------------------

/** Pulls every number out of a line, handling 67.45, 67,45 and 1.234,5. */
function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const match of text.matchAll(/\d[\d.,]*/g)) {
    const raw = match[0].replace(/[.,]$/, "");
    if (!raw) continue;
    const lastDot = raw.lastIndexOf(".");
    const lastComma = raw.lastIndexOf(",");
    let normalized: string;
    if (lastDot === -1 && lastComma === -1) normalized = raw;
    else if (lastComma > lastDot) normalized = raw.replace(/\./g, "").replace(",", ".");
    else normalized = raw.replace(/,/g, "");
    const value = Number(normalized);
    if (Number.isFinite(value)) out.push(value);
  }
  return out;
}

/**
 * A dropped decimal point turns 67.45 into 6745. When a value is impossible for
 * its metric, try shifting the point back before giving up.
 */
function repair(key: MetricKey, value: number): number | null {
  if (isPlausible(key, value)) return roundMetric(key, value);
  for (const divisor of [10, 100]) {
    const scaled = value / divisor;
    if (isPlausible(key, scaled)) return roundMetric(key, scaled);
  }
  return null;
}

// --- date parsing ----------------------------------------------------------

/**
 * Finds the weigh-in timestamp. Scale apps print it as dd/MM/yyyy HH:mm
 * (Turkish, Ukrainian) or yyyy-MM-dd HH:mm; a bare clock in the status bar has
 * no date next to it and is ignored.
 */
export function parseTimestamp(text: string, now = new Date()): string | null {
  const dmy = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\D{1,4}(\d{1,2})[:.](\d{2}))?/);
  if (dmy) {
    const [, d, m, y, hh, mm] = dmy;
    const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0));
    if (isSaneDate(date, now)) return date.toISOString();
  }

  const ymd = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})(?:\D{1,4}(\d{1,2})[:.](\d{2}))?/);
  if (ymd) {
    const [, y, m, d, hh, mm] = ymd;
    const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0));
    if (isSaneDate(date, now)) return date.toISOString();
  }
  return null;
}

function isSaneDate(date: Date, now: Date): boolean {
  if (Number.isNaN(date.getTime())) return false;
  // Allow a little slack ahead of "now" for clock and time-zone differences.
  return date.getFullYear() >= 2000 && date.getTime() <= now.getTime() + 2 * 86_400_000;
}

// --- the parser ------------------------------------------------------------

/** Turns raw OCR text from a scale screenshot into the four measurements. */
export function parseScaleText(text: string, now = new Date()): Omit<ScanResult, "confidence"> {
  const values: Partial<Record<MetricKey, number>> = {};
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  for (const line of lines) {
    const folded = fold(line);
    const row = classify(folded);
    if (!row || values[row] !== undefined) continue;

    // Layout is "Label …… Value": the measurement is the last number on the
    // row, which also skips digits inside the label such as "Yağ(%)".
    for (const candidate of [...numbersIn(folded)].reverse()) {
      const fixed = repair(row, candidate);
      if (fixed !== null) {
        values[row] = fixed;
        break;
      }
    }
  }

  // The headline weight is rendered far larger than the table and is often the
  // only place it survives OCR. It is a row of nothing but a number.
  const headline = lines
    .map((line) => /^\W*(\d{2,3}[.,]\d{1,2})\W*(?:kg|kq)?\W*$/i.exec(line)?.[1])
    .find((raw) => raw !== undefined);
  if (headline) {
    const fixed = repair("weight", Number(headline.replace(",", ".")));
    if (fixed !== null && values.weight === undefined) values.weight = fixed;
  }

  return { values, measuredAt: parseTimestamp(text, now), suspect: [], rawText: text };
}

/**
 * Fills in what a screenshot did not carry. Percentage and mass are two views
 * of the same quantity, so either can stand in for the other; BMI needs a height.
 * Anything actually read from the screenshot is never overwritten.
 */
export function deriveMissing(
  values: Partial<Record<MetricKey, number>>,
  heightCm: number | null,
): Partial<Record<MetricKey, number>> {
  const out = { ...values };
  const w = out.weight;

  if (w) {
    if (out.bodyFatKg === undefined && out.bodyFatPct !== undefined) {
      out.bodyFatKg = roundMetric("bodyFatKg", (w * out.bodyFatPct) / 100);
    }
    if (out.bodyFatPct === undefined && out.bodyFatKg !== undefined) {
      out.bodyFatPct = roundMetric("bodyFatPct", (out.bodyFatKg / w) * 100);
    }
    if (out.bmi === undefined && heightCm) {
      const m = heightCm / 100;
      out.bmi = roundMetric("bmi", w / (m * m));
    }
  }

  for (const key of Object.keys(out) as MetricKey[]) {
    if (!isPlausible(key, out[key] as number)) delete out[key];
  }
  return out;
}

/**
 * The four numbers are not independent: fat mass is weight times fat %, and BMI
 * follows from weight and height. When what was read disagrees, one of them is
 * a misread, and the form should say so instead of saving it quietly.
 */
export function findSuspect(values: Partial<Record<MetricKey, number>>, heightCm: number | null): MetricKey[] {
  const suspect = new Set<MetricKey>();
  const { weight, bmi, bodyFatPct, bodyFatKg } = values;

  if (weight && bodyFatPct !== undefined && bodyFatKg !== undefined) {
    // The scale rounds both figures, so a few hundred grams of slack is normal.
    if (Math.abs((weight * bodyFatPct) / 100 - bodyFatKg) > 0.35) {
      suspect.add("bodyFatPct");
      suspect.add("bodyFatKg");
    }
  }
  if (weight && bmi !== undefined && heightCm) {
    const m = heightCm / 100;
    if (Math.abs(weight / (m * m) - bmi) > 0.3) {
      suspect.add("weight");
      suspect.add("bmi");
    }
  }
  return [...suspect];
}

// --- image pre-processing --------------------------------------------------

/**
 * Tesseract reads phone screenshots best at a consistent size with flattened
 * colour, so the image is scaled to a working width and converted to a
 * contrast-stretched greyscale before recognition.
 */
async function preprocess(file: Blob, targetWidth = 1400): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(2.5, Math.max(1, targetWidth / bitmap.width));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return file;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const grey = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Push mid-greys apart so anti-aliased glyph edges resolve into strokes.
    const boosted = grey < 110 ? grey * 0.55 : grey > 165 ? 255 : (grey - 110) * (255 / 55);
    const clamped = Math.max(0, Math.min(255, boosted));
    data[i] = data[i + 1] = data[i + 2] = clamped;
  }
  ctx.putImageData(image, 0, 0);

  return new Promise<Blob>((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? file), "image/png");
  });
}

/** Файли розпізнавання поруч зі сторінкою (їх кладе туди збірка): жодних сторонніх адрес */
const base = (): string => new URL('./ocr/', document.baseURI).href

export async function scanScreenshot(file: Blob, opts: { heightCm?: number | null; onProgress?: (ratio: number) => void } = {}): Promise<ScanResult> {
  const { createWorker } = await import('tesseract.js')
  const prepared = await preprocess(file)
  const dir = base()
  // 1 = лише нейромережевий рушій (LSTM): менші файли
  const worker = await createWorker('eng', 1, {
    workerPath: `${dir}worker.min.js`,
    corePath: dir.replace(/\/$/, ''),
    langPath: dir.replace(/\/$/, ''),
    gzip: false,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') opts.onProgress?.(0.5 + m.progress * 0.5)
      else if (m.status.startsWith('loading') || m.status.startsWith('initializ')) opts.onProgress?.(m.progress * 0.5)
    },
  })
  try {
    const { data } = await worker.recognize(prepared)
    const parsed = parseScaleText(data.text)
    const heightCm = opts.heightCm ?? null
    // Перевіряється прочитане, до того як щось дораховане
    const suspect = findSuspect(parsed.values, heightCm)
    return { ...parsed, values: deriveMissing(parsed.values, heightCm), suspect, confidence: data.confidence ?? 0 }
  } finally {
    await worker.terminate()
  }
}
