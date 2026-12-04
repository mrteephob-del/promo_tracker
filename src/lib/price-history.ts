import {
  PackagingFormat,
  MONTH_NAMES_SHORT,
  calculateDiscount,
  calculatePricePerSachet,
  classifyPackagingFormat,
  formatPeriodDisplay,
} from '@/lib/calc';

export type PriceMetricMode = 'promo' | 'unit';

export interface PriceHistoryPoint {
  id: string;
  timestamp: number;          // True chronological sort key (ms since epoch; 0 if unparseable)
  shortDateLabel: string;     // Crisp X-axis label e.g. "06 พ.ย." or "15 ม.ค. 69"
  period: string;             // Formatted display period
  date: string;
  store: string;
  brand: string;
  itemName: string;
  format: PackagingFormat;
  tierKey: string;            // e.g. "pack_5", "pack_27", "price_7", "price_15", "other"
  tierLabel: string;          // e.g. "แพ็ก 5", "แพ็ก 27", "ปกติ 7 บ.", "ไม่ระบุราคาปกติ"
  packSize: number;           // Extracted numeric pack size (default 1)
  proPrice: number;           // Actual promo price (฿)
  retailPrice: number | null; // Retail price if valid > 0
  unitPrice: number | null;   // Accurate per-unit price (proPrice / packSize when packSize > 1, or proPrice when 1)
  discount: number;           // discPercent
  machanic: string;
  imageUrl?: string;
  isCurrentItem: boolean;     // True if matches the opened item
}

export interface PriceHistoryTierOption {
  tierKey: string;
  tierLabel: string;
  count: number;
}

export interface PriceHistoryFormatGroup {
  format: PackagingFormat;
  label: string;              // "แบบซอง" | "แบบแพ็ก" | "แบบถ้วย" | "แบบชาม"
  icon: string;               // "🛍️" | "📦" | "🥤" | "🍜"
  totalCount: number;
  tiers: PriceHistoryTierOption[];
  points: PriceHistoryPoint[]; // All points of this format, chronologically sorted
}

export interface BrandPriceHistoryData {
  brand: string;
  totalBrandRecords: number;
  defaultFormat: PackagingFormat;
  defaultTierKey: string;     // Specific tierKey of the clicked item (never mixing pack 5 & pack 27 by default)
  formats: PriceHistoryFormatGroup[];
  stores: string[];           // Distinct stores present in this brand
}

export interface SeriesStats {
  points: PriceHistoryPoint[];
  minPrice: number;
  minPoint: PriceHistoryPoint | null;
  maxPrice: number;
  maxPoint: PriceHistoryPoint | null;
  medianPrice: number;
  latestPrice: number;
  latestPoint: PriceHistoryPoint | null;
  prevPrice: number | null;
  deltaFromPrev: number | null; // latestPrice - prevPrice (negative = cheaper!)
  isCurrentAllTimeLow: boolean;
  canShowUnitMode: boolean;     // True if any point in series has packSize > 1
}

const FORMAT_ORDER: readonly PackagingFormat[] = ['ซอง', 'แพ็ก', 'ถ้วย', 'ชาม'] as const;

const FORMAT_META: Record<PackagingFormat, { label: string; icon: string }> = {
  ซอง: { label: 'แบบซอง', icon: '🛍️' },
  แพ็ก: { label: 'แบบแพ็ก', icon: '📦' },
  ถ้วย: { label: 'แบบถ้วย', icon: '🥤' },
  ชาม: { label: 'แบบชาม', icon: '🍜' },
};

const THAI_DIGIT_MAP: Record<string, string> = {
  '๐': '0',
  '๑': '1',
  '๒': '2',
  '๓': '3',
  '๔': '4',
  '๕': '5',
  '๖': '6',
  '๗': '7',
  '๘': '8',
  '๙': '9',
};

const THAI_MONTH_MAP: Record<string, number> = {
  'มกราคม': 1,
  'ม.ค.': 1,
  'ม.ค': 1,
  'มค': 1,
  'กุมภาพันธ์': 2,
  'ก.พ.': 2,
  'ก.พ': 2,
  'กพ': 2,
  'มีนาคม': 3,
  'มี.ค.': 3,
  'มี.ค': 3,
  'มีค': 3,
  'เมษายน': 4,
  'เม.ย.': 4,
  'เม.ย': 4,
  'เมย': 4,
  'พฤษภาคม': 5,
  'พ.ค.': 5,
  'พ.ค': 5,
  'พค': 5,
  'มิถุนายน': 6,
  'มิ.ย.': 6,
  'มิ.ย': 6,
  'มิย': 6,
  'กรกฎาคม': 7,
  'ก.ค.': 7,
  'ก.ค': 7,
  'กค': 7,
  'สิงหาคม': 8,
  'ส.ค.': 8,
  'ส.ค': 8,
  'สค': 8,
  'กันยายน': 9,
  'ก.ย.': 9,
  'ก.ย': 9,
  'กย': 9,
  'ตุลาคม': 10,
  'ต.ค.': 10,
  'ต.ค': 10,
  'ตค': 10,
  'พฤศจิกายน': 11,
  'พ.ย.': 11,
  'พ.ย': 11,
  'พย': 11,
  'ธันวาคม': 12,
  'ธ.ค.': 12,
  'ธ.ค': 12,
  'ธค': 12,
};

// Longest-first alternation so full month names and dotted abbreviations match cleanly
const THAI_MONTH_PATTERN = Object.keys(THAI_MONTH_MAP)
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/\./g, '\\.'))
  .join('|');

const RE_THAI_CROSS_MONTH_RANGE = new RegExp(
  `(\\d{1,2})\\s*(${THAI_MONTH_PATTERN})(?:\\s*(?:พ\\.ศ\\.\\s*)?(\\d{2,4}))?\\s*(?:-|ถึง)\\s*(\\d{1,2})\\s*(${THAI_MONTH_PATTERN})(?:\\s*(?:พ\\.ศ\\.\\s*)?(\\d{2,4}))?`
);

const RE_THAI_SAME_MONTH_RANGE = new RegExp(
  `(\\d{1,2})\\s*(?:-|ถึง)\\s*(\\d{1,2})\\s*(${THAI_MONTH_PATTERN})(?:\\s*(?:พ\\.ศ\\.\\s*)?(\\d{2,4}))?`
);

const RE_THAI_SINGLE_DATE = new RegExp(
  `(\\d{1,2})\\s*(${THAI_MONTH_PATTERN})(?:\\s*(?:พ\\.ศ\\.\\s*)?(\\d{2,4}))?`
);

const RE_THAI_MONTH_YEAR = new RegExp(
  `(${THAI_MONTH_PATTERN})\\s*(?:พ\\.ศ\\.\\s*)?(\\d{2,4})`
);

function normalizeDateText(input: string): string {
  return input
    .replace(/[๐-๙]/g, (ch) => THAI_DIGIT_MAP[ch] ?? ch)
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize 4-digit Buddhist years (>= 2400 -> -543), 2-digit Thai BE years (50..99 -> +2500 - 543),
 * and 2-digit CE years (0..49 -> +2000) to 4-digit CE year.
 */
function normalizeYear(rawYear: number): number {
  if (rawYear >= 2400) {
    return rawYear - 543;
  }
  if (rawYear >= 1900 && rawYear <= 2200) {
    return rawYear;
  }
  if (rawYear >= 50 && rawYear <= 99) {
    return rawYear + 2500 - 543;
  }
  if (rawYear >= 0 && rawYear <= 49) {
    return 2000 + rawYear;
  }
  return rawYear;
}

function makeValidUtcTimestamp(year: number, month: number, day: number): number | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1970 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d.getTime();
}

function formatShortThaiDate(day: number, month: number, yearCE: number, includeYear: boolean): string {
  const dd = String(day).padStart(2, '0');
  const monthLabel = MONTH_NAMES_SHORT[month] || String(month);
  if (!includeYear) {
    return `${dd} ${monthLabel}`;
  }
  const beShort = String((yearCE + 543) % 100).padStart(2, '0');
  return `${dd} ${monthLabel} ${beShort}`;
}

interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
  hasExplicitYear: boolean;
}

function extractExplicitYear(raw?: string): number | null {
  if (!raw) return null;
  const text = normalizeDateText(String(raw));
  if (!text) return null;

  const dmy = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (dmy) {
    return normalizeYear(parseInt(dmy[3], 10));
  }

  const ymd = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    return normalizeYear(parseInt(ymd[1], 10));
  }

  const thaiDate = text.match(RE_THAI_SINGLE_DATE);
  if (thaiDate && thaiDate[3]) {
    return normalizeYear(parseInt(thaiDate[3], 10));
  }

  const thaiMY = text.match(RE_THAI_MONTH_YEAR);
  if (thaiMY && thaiMY[2]) {
    return normalizeYear(parseInt(thaiMY[2], 10));
  }

  return null;
}

function parseSingleTextDate(raw: string, fallbackYear: number | null): ParsedDateParts | null {
  const text = normalizeDateText(raw);
  if (!text) return null;
  const lower = text.toLowerCase();
  if (
    lower === '-' ||
    lower === 'null' ||
    lower === 'null - null' ||
    lower === 'undefined' ||
    lower === 'ไม่ระบุ' ||
    lower === 'โปรโมชั่นต่อเนื่อง'
  ) {
    return null;
  }

  const inferredYear = fallbackYear ?? new Date().getUTCFullYear();
  const inferredHasYear = fallbackYear !== null;

  // 1. Numeric DMY/DM range where end date carries the year (e.g. "06/11/2026 - 08/11/2026", "06/11/2569 - 08/11/2569", "26/12 - 05/01/2026")
  const dmyRange = text.match(
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:-|ถึง)\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/
  );
  if (dmyRange) {
    const startDay = parseInt(dmyRange[1], 10);
    const startMonth = parseInt(dmyRange[2], 10);
    const endMonth = parseInt(dmyRange[5], 10);
    const endYear = normalizeYear(parseInt(dmyRange[6], 10));
    let startYear = dmyRange[3] ? normalizeYear(parseInt(dmyRange[3], 10)) : endYear;
    if (!dmyRange[3] && startMonth > endMonth) {
      startYear = endYear - 1;
    }
    if (makeValidUtcTimestamp(startYear, startMonth, startDay) !== null) {
      return { year: startYear, month: startMonth, day: startDay, hasExplicitYear: true };
    }
  }

  // 2. Single full DMY anywhere in string (e.g. "06/11/2026", "ถึง 30/09/2569", "null - 30/09/2026")
  const singleDmy = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (singleDmy) {
    const day = parseInt(singleDmy[1], 10);
    const month = parseInt(singleDmy[2], 10);
    const year = normalizeYear(parseInt(singleDmy[3], 10));
    if (makeValidUtcTimestamp(year, month, day) !== null) {
      return { year, month, day, hasExplicitYear: true };
    }
  }

  // 3. ISO YYYY-MM-DD (handles both CE & BE years)
  const isoYmd = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoYmd) {
    const year = normalizeYear(parseInt(isoYmd[1], 10));
    const month = parseInt(isoYmd[2], 10);
    const day = parseInt(isoYmd[3], 10);
    if (makeValidUtcTimestamp(year, month, day) !== null) {
      return { year, month, day, hasExplicitYear: true };
    }
  }

  // 4. Cross-month Thai date range (e.g. "26 มี.ค. - 1 เม.ย. 69", "26 ธ.ค. - 5 ม.ค. 69", "26 ธ.ค. 68 - 5 ม.ค. 69")
  const thaiCross = text.match(RE_THAI_CROSS_MONTH_RANGE);
  if (thaiCross) {
    const startDay = parseInt(thaiCross[1], 10);
    const startMonth = THAI_MONTH_MAP[thaiCross[2]];
    const endMonth = THAI_MONTH_MAP[thaiCross[5]];
    const hasYear = Boolean(thaiCross[3] || thaiCross[6] || inferredHasYear);
    const endYear = thaiCross[6] ? normalizeYear(parseInt(thaiCross[6], 10)) : inferredYear;
    let startYear = thaiCross[3] ? normalizeYear(parseInt(thaiCross[3], 10)) : endYear;
    if (!thaiCross[3] && startMonth && endMonth && startMonth > endMonth) {
      startYear = endYear - 1;
    }
    if (startMonth && makeValidUtcTimestamp(startYear, startMonth, startDay) !== null) {
      return { year: startYear, month: startMonth, day: startDay, hasExplicitYear: hasYear };
    }
  }

  // 5. Same-month Thai date range (e.g. "19-25 ก.พ. 69", "19 - 25 กุมภาพันธ์ 2569")
  const thaiSame = text.match(RE_THAI_SAME_MONTH_RANGE);
  if (thaiSame) {
    const startDay = parseInt(thaiSame[1], 10);
    const month = THAI_MONTH_MAP[thaiSame[3]];
    const hasYear = Boolean(thaiSame[4] || inferredHasYear);
    const year = thaiSame[4] ? normalizeYear(parseInt(thaiSame[4], 10)) : inferredYear;
    if (month && makeValidUtcTimestamp(year, month, startDay) !== null) {
      return { year, month, day: startDay, hasExplicitYear: hasYear };
    }
  }

  // 6. Single Thai date (e.g. "15 ม.ค. 69", "ถึง 30 ก.ย. 69", "15 ม.ค.")
  const thaiSingle = text.match(RE_THAI_SINGLE_DATE);
  if (thaiSingle) {
    const day = parseInt(thaiSingle[1], 10);
    const month = THAI_MONTH_MAP[thaiSingle[2]];
    const hasYear = Boolean(thaiSingle[3] || inferredHasYear);
    const year = thaiSingle[3] ? normalizeYear(parseInt(thaiSingle[3], 10)) : inferredYear;
    if (month && makeValidUtcTimestamp(year, month, day) !== null) {
      return { year, month, day, hasExplicitYear: hasYear };
    }
  }

  // 7. Numeric short day/month without year (e.g. "ถึง 30/09", "06/11 - 08/11")
  const shortDm = text.match(/(\d{1,2})\/(\d{1,2})(?!\/\d)/);
  if (shortDm) {
    const day = parseInt(shortDm[1], 10);
    const month = parseInt(shortDm[2], 10);
    if (makeValidUtcTimestamp(inferredYear, month, day) !== null) {
      return { year: inferredYear, month, day, hasExplicitYear: inferredHasYear };
    }
  }

  // 8. Thai month + year without day (e.g. "ม.ค. 69", "ตลอดเดือน ก.พ. 2569")
  const thaiMY = text.match(RE_THAI_MONTH_YEAR);
  if (thaiMY) {
    const month = THAI_MONTH_MAP[thaiMY[1]];
    const year = normalizeYear(parseInt(thaiMY[2], 10));
    if (month && makeValidUtcTimestamp(year, month, 1) !== null) {
      return { year, month, day: 1, hasExplicitYear: true };
    }
  }

  return null;
}

/**
 * Parse promotion period (preferred) or fallback record date into a true UTC epoch timestamp
 * and a crisp Thai short date label for chart X-axis ticks.
 */
export function parsePromoTimestamp(
  period?: string,
  fallbackDate?: string
): { timestamp: number; shortLabel: string } {
  const fallbackYear = extractExplicitYear(fallbackDate);

  if (period) {
    const parsedPeriod = parseSingleTextDate(String(period), fallbackYear);
    if (parsedPeriod) {
      const ts = makeValidUtcTimestamp(parsedPeriod.year, parsedPeriod.month, parsedPeriod.day);
      if (ts !== null) {
        return {
          timestamp: ts,
          shortLabel: formatShortThaiDate(
            parsedPeriod.day,
            parsedPeriod.month,
            parsedPeriod.year,
            parsedPeriod.hasExplicitYear
          ),
        };
      }
    }
  }

  if (fallbackDate) {
    const parsedFallback = parseSingleTextDate(String(fallbackDate), null);
    if (parsedFallback) {
      const ts = makeValidUtcTimestamp(
        parsedFallback.year,
        parsedFallback.month,
        parsedFallback.day
      );
      if (ts !== null) {
        return {
          timestamp: ts,
          shortLabel: formatShortThaiDate(
            parsedFallback.day,
            parsedFallback.month,
            parsedFallback.year,
            parsedFallback.hasExplicitYear
          ),
        };
      }
    }
  }

  return { timestamp: 0, shortLabel: 'ไม่ระบุ' };
}

function parsePositiveNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const cleaned =
    typeof value === 'string' ? value.replace(/[฿,\s]/g, '').trim() : value;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function extractPackSizeFromText(text: string, allowSachetCount: boolean): number | null {
  if (!text) return null;

  // Explicit multi-pack patterns: แพ็ก 5, แพ็ค 10, แพ็ค/6, แพค 27, ยกแพ็ค 30, pack 10, x 5, x5
  const explicitPack = text.match(
    /(?:ยกแพ[็๊]?[คก]\s*\/?\s*|แพ[็๊]?[คก]\s*\/?\s*|\bpack\s*|\bx\s*)(\d+)/i
  );
  if (explicitPack && explicitPack[1]) {
    const n = parseInt(explicitPack[1], 10);
    if (n >= 2 && n <= 200) return n;
  }

  // Twin pack (แพ็กคู่ / แพ็คคู่)
  if (/แพ[็๊]?[คก]คู่/i.test(text)) {
    return 2;
  }

  // Multi-sachet count in product name e.g. "เนสกาแฟ 3in1 แดง 27 ซอง", "เบอร์ดี้ 30 ซอง"
  if (allowSachetCount) {
    const sachetCount = text.match(/(\d+)\s*ซอง/i);
    if (sachetCount && sachetCount[1]) {
      const n = parseInt(sachetCount[1], 10);
      if (n >= 2 && n <= 200) return n;
    }
  }

  return null;
}

function resolvePackSizeAndFormat(record: any): {
  packSize: number;
  format: PackagingFormat;
} {
  const color = String(record?.color ?? '');
  const itemName = String(record?.itemName ?? '');
  const machanic = String(record?.machanic ?? '');
  const rawPack = parsePositiveNumber(record?.packSize);

  let packSize = 1;
  if (rawPack !== null && rawPack > 1) {
    packSize = Math.round(rawPack);
  } else {
    const fromPrimary = extractPackSizeFromText(`${color} ${itemName}`, true);
    if (fromPrimary !== null) {
      packSize = fromPrimary;
    }
  }

  let format = classifyPackagingFormat(color, itemName, machanic, packSize);

  // If classified as แพ็ก (e.g. "ยกแพ็ค" in itemName) without a number in color/itemName,
  // check machanic strictly for explicit pack size (never matching "ซื้อ 3 แถม 1").
  if (format === 'แพ็ก' && packSize <= 1) {
    const fromMechanic = extractPackSizeFromText(machanic, false);
    if (fromMechanic !== null) {
      packSize = fromMechanic;
      format = 'แพ็ก';
    }
  }

  return { packSize, format };
}

function resolveTier(
  format: PackagingFormat,
  packSize: number,
  retailPrice: number | null
): { tierKey: string; tierLabel: string; sortValue: number } {
  if (format === 'แพ็ก') {
    if (packSize >= 2) {
      return {
        tierKey: `pack_${packSize}`,
        tierLabel: `แพ็ก ${packSize}`,
        sortValue: packSize,
      };
    }
    return {
      tierKey: 'pack_other',
      tierLabel: 'แพ็ก (ไม่ระบุจำนวน)',
      sortValue: Number.MAX_SAFE_INTEGER,
    };
  }

  if (retailPrice !== null && retailPrice > 0) {
    const rounded = Math.round(retailPrice);
    return {
      tierKey: `price_${rounded}`,
      tierLabel: `ปกติ ${rounded} บ.`,
      sortValue: rounded,
    };
  }

  return {
    tierKey: 'price_other',
    tierLabel: 'ไม่ระบุราคาปกติ',
    sortValue: Number.MAX_SAFE_INTEGER,
  };
}

function isSameItem(candidate: any, targetItem: any): boolean {
  if (!candidate || !targetItem) return false;
  if (targetItem.id !== undefined && targetItem.id !== null && targetItem.id !== '') {
    if (candidate.id !== undefined && candidate.id !== null && candidate.id !== '') {
      return String(candidate.id) === String(targetItem.id);
    }
  }
  if (candidate === targetItem) return true;

  return (
    String(candidate.store ?? '').trim() === String(targetItem.store ?? '').trim() &&
    String(candidate.itemName ?? '').trim() === String(targetItem.itemName ?? '').trim() &&
    String(candidate.period ?? '').trim() === String(targetItem.period ?? '').trim() &&
    String(candidate.proPrice ?? '').trim() === String(targetItem.proPrice ?? '').trim()
  );
}

/**
 * Group all promotion records of the opened item's brand by Packaging Format and apples-to-apples
 * Sub-Tier (exact pack size or retail price tier), sorted strictly chronologically.
 */
export function buildBrandPriceHistory(
  item: any,
  allItems: any[]
): BrandPriceHistoryData | null {
  if (!item || !item.brand || !Array.isArray(allItems)) {
    return null;
  }

  const displayBrand = String(item.brand).trim();
  const targetBrandKey = displayBrand.toLowerCase();
  if (!targetBrandKey) return null;

  const matched = allItems.filter(
    (r) => r && String(r.brand ?? '').trim().toLowerCase() === targetBrandKey
  );
  if (matched.length === 0) return null;

  const formatBuckets = new Map<
    PackagingFormat,
    {
      points: PriceHistoryPoint[];
      tiers: Map<string, { tierKey: string; tierLabel: string; count: number; sortValue: number }>;
    }
  >();

  const storeCounts = new Map<string, number>();

  let validCount = 0;

  matched.forEach((r, idx) => {
    const proPrice = parsePositiveNumber(r.proPrice);
    if (proPrice === null) return;

    const retailPrice = parsePositiveNumber(r.retailPrice);
    const { packSize, format } = resolvePackSizeAndFormat(r);
    const { tierKey, tierLabel, sortValue } = resolveTier(format, packSize, retailPrice);

    const rawPeriod = String(r.period ?? '').trim();
    const rawDate = String(r.date ?? '').trim();
    const { timestamp, shortLabel } = parsePromoTimestamp(rawPeriod, rawDate);
    const displayPeriod = formatPeriodDisplay(rawPeriod);

    const unitPrice = calculatePricePerSachet(proPrice, packSize);

    let discount = 0;
    const rawDisc = Number(r.discPercent);
    if (Number.isFinite(rawDisc) && rawDisc > 0) {
      discount = Number(rawDisc.toFixed(1));
    } else if (retailPrice !== null && retailPrice > proPrice) {
      discount = calculateDiscount(retailPrice, proPrice).percent ?? 0;
    }

    const store = String(r.store ?? '').trim() || 'ไม่ระบุห้าง';
    storeCounts.set(store, (storeCounts.get(store) || 0) + 1);

    const point: PriceHistoryPoint = {
      id: r.id !== undefined && r.id !== null && String(r.id).trim() !== ''
        ? String(r.id)
        : `${targetBrandKey}-${idx}`,
      timestamp,
      shortDateLabel: shortLabel,
      period: displayPeriod,
      date: rawDate,
      store,
      brand: String(r.brand ?? displayBrand).trim() || displayBrand,
      itemName: String(r.itemName ?? '').trim(),
      format,
      tierKey,
      tierLabel,
      packSize,
      proPrice: Number(proPrice.toFixed(2)),
      retailPrice: retailPrice !== null ? Number(retailPrice.toFixed(2)) : null,
      unitPrice,
      discount,
      machanic: String(r.machanic ?? r.promotion ?? '').trim(),
      imageUrl: r.imageUrl ? String(r.imageUrl) : undefined,
      isCurrentItem: isSameItem(r, item),
    };

    if (!formatBuckets.has(format)) {
      formatBuckets.set(format, { points: [], tiers: new Map() });
    }
    const bucket = formatBuckets.get(format)!;
    bucket.points.push(point);

    const existingTier = bucket.tiers.get(tierKey);
    if (existingTier) {
      existingTier.count++;
    } else {
      bucket.tiers.set(tierKey, { tierKey, tierLabel, count: 1, sortValue });
    }

    validCount++;
  });

  if (validCount === 0) return null;

  const formats: PriceHistoryFormatGroup[] = [];
  for (const fmt of FORMAT_ORDER) {
    const bucket = formatBuckets.get(fmt);
    if (!bucket || bucket.points.length === 0) continue;

    // Sort points strictly chronologically (tie-break by proPrice ascending, then id)
    bucket.points.sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      if (a.proPrice !== b.proPrice) return a.proPrice - b.proPrice;
      return a.id.localeCompare(b.id);
    });

    // Sort tiers numerically ascending (with fallback/unknown tiers last)
    const tiers: PriceHistoryTierOption[] = Array.from(bucket.tiers.values())
      .sort((a, b) => {
        if (a.sortValue !== b.sortValue) return a.sortValue - b.sortValue;
        return a.tierLabel.localeCompare(b.tierLabel);
      })
      .map(({ tierKey, tierLabel, count }) => ({ tierKey, tierLabel, count }));

    formats.push({
      format: fmt,
      label: FORMAT_META[fmt].label,
      icon: FORMAT_META[fmt].icon,
      totalCount: bucket.points.length,
      tiers,
      points: bucket.points,
    });
  }

  if (formats.length === 0) return null;

  // Determine defaultFormat and defaultTierKey directly from the clicked item
  const itemRetail = parsePositiveNumber(item.retailPrice);
  const { packSize: itemPackSize, format: itemFormat } = resolvePackSizeAndFormat(item);
  const { tierKey: itemTierKey } = resolveTier(itemFormat, itemPackSize, itemRetail);

  const matchingFormatGroup = formats.find((f) => f.format === itemFormat) ?? formats[0];
  const defaultFormat = matchingFormatGroup.format;

  const hasItemTier = matchingFormatGroup.tiers.some((t) => t.tierKey === itemTierKey);
  let defaultTierKey: string;
  if (hasItemTier) {
    defaultTierKey = itemTierKey;
  } else if (matchingFormatGroup.tiers.length > 0) {
    const topTier = [...matchingFormatGroup.tiers].sort((a, b) => b.count - a.count)[0];
    defaultTierKey = topTier.tierKey;
  } else {
    defaultTierKey = 'all';
  }

  const stores = Array.from(storeCounts.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .map(([storeName]) => storeName);

  return {
    brand: displayBrand,
    totalBrandRecords: validCount,
    defaultFormat,
    defaultTierKey,
    formats,
    stores,
  };
}

/**
 * Return the numeric metric value for a point given the active metric mode ('promo' | 'unit').
 */
export function getPointMetricValue(
  point: PriceHistoryPoint,
  metricMode: PriceMetricMode
): number {
  if (metricMode === 'unit') {
    if (point.unitPrice !== null && Number.isFinite(point.unitPrice) && point.unitPrice > 0) {
      return point.unitPrice;
    }
    if (point.packSize > 1 && point.proPrice > 0) {
      return Number((point.proPrice / point.packSize).toFixed(2));
    }
    return point.proPrice > 0 ? point.proPrice : 0;
  }
  return point.proPrice > 0 ? point.proPrice : 0;
}

/**
 * Filter a format's points by sub-tier and store, then compute apples-to-apples series statistics
 * (true min, max, median, latest, delta from previous round, all-time-low flag, unit-mode support).
 */
export function computeSeriesStats(
  points: PriceHistoryPoint[],
  metricMode: PriceMetricMode,
  storeFilter: string,
  tierKey: string,
  currentItemId?: string
): SeriesStats {
  const normalizedStore = (storeFilter || 'all').trim().toLowerCase();
  const normalizedTier = (tierKey || 'all').trim();

  const filtered = (points || [])
    .filter((p) => {
      if (normalizedTier !== 'all' && p.tierKey !== normalizedTier) return false;
      if (normalizedStore !== 'all' && p.store.trim().toLowerCase() !== normalizedStore) {
        return false;
      }
      return getPointMetricValue(p, metricMode) > 0;
    })
    .sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      if (a.proPrice !== b.proPrice) return a.proPrice - b.proPrice;
      return a.id.localeCompare(b.id);
    });

  if (filtered.length === 0) {
    return {
      points: [],
      minPrice: 0,
      minPoint: null,
      maxPrice: 0,
      maxPoint: null,
      medianPrice: 0,
      latestPrice: 0,
      latestPoint: null,
      prevPrice: null,
      deltaFromPrev: null,
      isCurrentAllTimeLow: false,
      canShowUnitMode: false,
    };
  }

  let minPrice = Infinity;
  let minPoint: PriceHistoryPoint | null = null;
  let maxPrice = -Infinity;
  let maxPoint: PriceHistoryPoint | null = null;
  const values: number[] = [];

  for (const p of filtered) {
    const val = getPointMetricValue(p, metricMode);
    values.push(val);

    // Prefer the most recent point when prices tie for min/max
    if (val < minPrice || (val === minPrice && minPoint && p.timestamp >= minPoint.timestamp)) {
      minPrice = val;
      minPoint = p;
    }
    if (val > maxPrice || (val === maxPrice && maxPoint && p.timestamp >= maxPoint.timestamp)) {
      maxPrice = val;
      maxPoint = p;
    }
  }

  const sortedValues = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sortedValues.length / 2);
  const rawMedian =
    sortedValues.length % 2 === 1
      ? sortedValues[mid]
      : (sortedValues[mid - 1] + sortedValues[mid]) / 2;
  const medianPrice = Number(rawMedian.toFixed(2));

  const latestPoint = filtered[filtered.length - 1];
  const latestPrice = Number(getPointMetricValue(latestPoint, metricMode).toFixed(2));

  let prevPrice: number | null = null;
  let deltaFromPrev: number | null = null;
  if (filtered.length >= 2) {
    const prevPoint = filtered[filtered.length - 2];
    prevPrice = Number(getPointMetricValue(prevPoint, metricMode).toFixed(2));
    deltaFromPrev = Number((latestPrice - prevPrice).toFixed(2));
  }

  const currentPoint =
    currentItemId !== undefined
      ? filtered.find((p) => p.id === currentItemId)
      : filtered.find((p) => p.isCurrentItem);
  const referencePoint = currentPoint ?? latestPoint;
  const referencePrice = getPointMetricValue(referencePoint, metricMode);
  const isCurrentAllTimeLow = filtered.length >= 2 && referencePrice <= minPrice + 0.01;

  const canShowUnitMode = filtered.some((p) => p.packSize > 1);

  return {
    points: filtered,
    minPrice: Number(minPrice.toFixed(2)),
    minPoint,
    maxPrice: Number(maxPrice.toFixed(2)),
    maxPoint,
    medianPrice,
    latestPrice,
    latestPoint,
    prevPrice,
    deltaFromPrev,
    isCurrentAllTimeLow,
    canShowUnitMode,
  };
}
