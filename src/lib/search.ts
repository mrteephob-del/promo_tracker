import { PromoCategory } from '@/types';

export interface SearchableProduct {
  id: string;
  date: string;
  store: string;
  brand: string;
  itemName: string;
  color: string;
  packSize: number | string;
  promotion: string;
  channel: string;
  freqWeek: number | string;
  freqMonth: number;
  period: string;
  machanic: string;
  retailPrice: string;
  proPrice: string;
  imageUrl?: string;
  category: PromoCategory;
  subCategory: string;
  discAmount: number;
  discPercent: number;
  unitPrice: number | null;
  isPredictedPeriod?: boolean;
}

/**
 * แผนที่คำพ้องความหมาย (Thai <-> English) สำหรับแบรนด์และร้านค้า
 * ช่วยให้พิมพ์ทั้งภาษาไทยและภาษาอังกฤษ เช่น "mama" หรือ "มาม่า" ค้นหาเจอเหมือนกัน
 */
const SEARCH_SYNONYMS: Record<string, string[]> = {
  มาม่า: ['mama', 'มา ม่า'],
  mama: ['มาม่า'],
  ไวไว: ['waiwai', 'wai wai'],
  waiwai: ['ไวไว'],
  ยำยำ: ['yumyum', 'yum yum'],
  yumyum: ['ยำยำ'],
  นิสชิน: ['nissin'],
  nissin: ['นิสชิน'],
  ควิก: ['quick', 'ควิกแสบ'],
  quick: ['ควิก', 'ควิกแสบ'],
  ซัมยัง: ['samyang'],
  samyang: ['ซัมยัง'],
  คนอร์: ['knorr'],
  knorr: ['คนอร์'],
  เนสกาแฟ: ['nescafe', 'nescafé'],
  nescafe: ['เนสกาแฟ'],
  มอคโคน่า: ['moccona'],
  moccona: ['มอคโคน่า'],
  เบอร์ดี้: ['birdy'],
  birdy: ['เบอร์ดี้'],
  ซุปเปอร์: ['super'],
  super: ['ซุปเปอร์'],
  เขาช่อง: ['khaoshong'],
  khaoshong: ['เขาช่อง'],
  cj: ['cj more', 'ซีเจ'],
  ซีเจ: ['cj more', 'cj'],
  bigc: ['mini bigc', 'บิ๊กซี'],
  บิ๊กซี: ['mini bigc', 'bigc'],
  lotus: ["lotus's", 'lotus go fresh', 'โลตัส'],
  โลตัส: ['lotus', "lotus's"],
  tops: ['tops daily', 'ท็อปส์', 'ท็อป'],
  ท็อปส์: ['tops', 'top'],
  โจ๊ก: ['jok', 'congee', 'porridge'],
  ข้าวต้ม: ['boiled rice', 'rice soup'],
};

function expandTokenVariants(token: string): string[] {
  const lower = token.toLowerCase().trim();
  if (!lower) return [];
  const variants = new Set<string>([lower]);
  const direct = SEARCH_SYNONYMS[lower];
  if (direct) {
    direct.forEach((v) => variants.add(v.toLowerCase()));
  }
  return Array.from(variants);
}

/**
 * คำนวณคะแนนความเกี่ยวข้องของสินค้าต่อคำค้นหา
 * คืนค่า 0 หากไม่ตรงเงื่อนไขทั้งหมด
 */
export function scoreProductMatch(product: SearchableProduct, rawQuery: string): number {
  const cleaned = rawQuery.trim().toLowerCase();
  if (!cleaned) return 1;

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const brand = (product.brand || '').toLowerCase();
  const itemName = (product.itemName || '').toLowerCase();
  const store = (product.store || '').toLowerCase();
  const subCategory = (product.subCategory || '').toLowerCase();
  const machanic = (product.machanic || '').toLowerCase();
  const promotion = (product.promotion || '').toLowerCase();
  const color = (product.color || '').toLowerCase();
  const period = (product.period || '').toLowerCase();
  const combined = `${brand} ${itemName} ${store} ${subCategory} ${machanic} ${promotion} ${color} ${period}`;

  let totalScore = 0;

  // ทุก token ต้องมีอย่างน้อย 1 variant ที่ตรงกับข้อมูลสินค้า
  for (const token of tokens) {
    const variants = expandTokenVariants(token);
    let tokenBestScore = 0;

    for (const v of variants) {
      if (brand === v) {
        tokenBestScore = Math.max(tokenBestScore, 100);
      } else if (brand.startsWith(v)) {
        tokenBestScore = Math.max(tokenBestScore, 85);
      } else if (brand.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 70);
      } else if (itemName.startsWith(v)) {
        tokenBestScore = Math.max(tokenBestScore, 65);
      } else if (itemName.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 55);
      } else if (subCategory.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 40);
      } else if (store.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 35);
      } else if (machanic.includes(v) || promotion.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 25);
      } else if (combined.includes(v)) {
        tokenBestScore = Math.max(tokenBestScore, 15);
      }
    }

    if (tokenBestScore === 0) {
      return 0;
    }
    totalScore += tokenBestScore;
  }

  // โบนัสหากตรงกับทั้งประโยคติดกันในชื่อสินค้าหรือแบรนด์
  if (brand === cleaned) totalScore += 120;
  else if (itemName.includes(cleaned)) totalScore += 45;

  return totalScore;
}

export type ProductSortOption =
  | 'relevance'
  | 'unitPriceAsc'
  | 'proPriceAsc'
  | 'discountDesc'
  | 'latest';

function parseDateValue(dateStr?: string): number {
  if (!dateStr) return 0;
  const trimmed = dateStr.trim();
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    let y = parseInt(dmyMatch[3], 10);
    if (y < 100) y += 2000;
    if (y > 2400) y -= 543;
    return new Date(y, m - 1, d).getTime() || 0;
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * ค้นหาและจัดเรียงรายการสินค้าทั้งหมดตามคำค้นหาและตัวกรอง
 */
export function searchProducts(
  products: SearchableProduct[],
  query: string,
  options?: {
    store?: string;
    category?: string;
    sortBy?: ProductSortOption;
  }
): SearchableProduct[] {
  const storeFilter = options?.store || 'all';
  const categoryFilter = options?.category || 'all';
  const sortBy = options?.sortBy || 'relevance';

  const scored: { item: SearchableProduct; score: number }[] = [];

  for (const item of products) {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      continue;
    }

    if (storeFilter !== 'all') {
      const s = (item.store || '').toLowerCase();
      if (storeFilter === 'Lotus Go Fresh' || storeFilter === "Lotus's") {
        if (!s.includes('lotus')) continue;
      } else if (storeFilter === 'Tops' || storeFilter === 'Top') {
        if (!s.includes('top') && !s.includes('ท็อป')) continue;
      } else if (item.store !== storeFilter) {
        continue;
      }
    }

    const score = scoreProductMatch(item, query);
    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (sortBy === 'unitPriceAsc') {
      const ua = a.item.unitPrice ?? parseFloat(a.item.proPrice) ?? Number.MAX_SAFE_INTEGER;
      const ub = b.item.unitPrice ?? parseFloat(b.item.proPrice) ?? Number.MAX_SAFE_INTEGER;
      return ua - ub;
    }
    if (sortBy === 'proPriceAsc') {
      const pa = parseFloat(a.item.proPrice) || Number.MAX_SAFE_INTEGER;
      const pb = parseFloat(b.item.proPrice) || Number.MAX_SAFE_INTEGER;
      return pa - pb;
    }
    if (sortBy === 'discountDesc') {
      return (b.item.discPercent || 0) - (a.item.discPercent || 0);
    }
    if (sortBy === 'latest') {
      return parseDateValue(b.item.date) - parseDateValue(a.item.date);
    }
    // relevance (fallback to discountDesc then unitPriceAsc)
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.discPercent !== a.item.discPercent) return b.item.discPercent - a.item.discPercent;
    const ua = a.item.unitPrice ?? Number.MAX_SAFE_INTEGER;
    const ub = b.item.unitPrice ?? Number.MAX_SAFE_INTEGER;
    return ua - ub;
  });

  return scored.map((entry) => entry.item);
}

export interface SearchSummaryStats {
  total: number;
  storeCounts: Record<string, number>;
  uniqueStoresCount: number;
  minUnitPriceItem: SearchableProduct | null;
  maxDiscountItem: SearchableProduct | null;
  minProPrice: number | null;
  maxProPrice: number | null;
  avgUnitPrice: number | null;
  avgDiscount: number;
}

/**
 * สรุปสถิติสำคัญจากผลการค้นหาสินค้า
 */
export function buildSearchSummary(items: SearchableProduct[]): SearchSummaryStats {
  const storeCounts: Record<string, number> = {};
  let minUnitPriceItem: SearchableProduct | null = null;
  let maxDiscountItem: SearchableProduct | null = null;
  let minProPrice: number | null = null;
  let maxProPrice: number | null = null;
  let unitSum = 0;
  let unitCount = 0;
  let discSum = 0;
  let discCount = 0;

  for (const item of items) {
    const rawStore = (item.store || 'ไม่ระบุห้าง').trim();
    const normalizedStore = rawStore.toLowerCase().includes('lotus')
      ? 'Lotus Go Fresh'
      : rawStore.toLowerCase().includes('top') || rawStore.includes('ท็อป')
      ? 'Tops'
      : rawStore;
    storeCounts[normalizedStore] = (storeCounts[normalizedStore] || 0) + 1;

    if (item.unitPrice && item.unitPrice > 0) {
      unitSum += item.unitPrice;
      unitCount++;
      if (!minUnitPriceItem || item.unitPrice < (minUnitPriceItem.unitPrice || Infinity)) {
        minUnitPriceItem = item;
      }
    }

    if (item.discPercent > 0) {
      discSum += item.discPercent;
      discCount++;
      if (!maxDiscountItem || item.discPercent > maxDiscountItem.discPercent) {
        maxDiscountItem = item;
      }
    }

    const pro = parseFloat(item.proPrice);
    if (!Number.isNaN(pro) && pro > 0) {
      if (minProPrice === null || pro < minProPrice) minProPrice = pro;
      if (maxProPrice === null || pro > maxProPrice) maxProPrice = pro;
    }
  }

  return {
    total: items.length,
    storeCounts,
    uniqueStoresCount: Object.keys(storeCounts).length,
    minUnitPriceItem,
    maxDiscountItem,
    minProPrice,
    maxProPrice,
    avgUnitPrice: unitCount > 0 ? Math.round((unitSum / unitCount) * 100) / 100 : null,
    avgDiscount: discCount > 0 ? Math.round(discSum / discCount) : 0,
  };
}
