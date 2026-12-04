import { SheetRowData } from '@/types';
import { fetchAllSheetRows, fetchRecentSheetRows } from '@/lib/sheets';
import { getCachedHistoryRows } from '@/lib/client-api';

export type CachedSheetRow = SheetRowData & {
  imageUrl?: string;
  subCategory?: string;
  isPredictedPeriod?: boolean;
};

export interface LiveSheetsSnapshot {
  coffeeRows: CachedSheetRow[];
  noodleRows: CachedSheetRow[];
  updatedAt: number;
  source: 'memory' | 'localStorage' | 'live' | 'bundled';
}

const STORAGE_KEY = 'promo_track_live_sheets_v1';
const FRESH_TTL_MS = 2 * 60 * 1000; // 2 นาที (สลับหน้าไปมาโหลดทันที 0ms ไม่ต้องยิงซ้ำ)
const MAX_STORAGE_AGE_MS = 24 * 60 * 60 * 1000; // เก็บแคชในเบราว์เซอร์ได้ 24 ชม.

let memorySnapshot: LiveSheetsSnapshot | null = null;
let inFlightFetch: Promise<LiveSheetsSnapshot> | null = null;
let listAllUnsupported = false;

if (typeof window !== 'undefined') {
  window.addEventListener('sheets-cache-invalidated', () => {
    memorySnapshot = null;
  });
}

function readLocalStorageSnapshot(): LiveSheetsSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.coffeeRows) ||
      !Array.isArray(parsed.noodleRows) ||
      typeof parsed.updatedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.updatedAt > MAX_STORAGE_AGE_MS) {
      return null;
    }
    return {
      coffeeRows: parsed.coffeeRows,
      noodleRows: parsed.noodleRows,
      updatedAt: parsed.updatedAt,
      source: 'localStorage',
    };
  } catch {
    return null;
  }
}

function writeLocalStorageSnapshot(snapshot: LiveSheetsSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        coffeeRows: snapshot.coffeeRows,
        noodleRows: snapshot.noodleRows,
        updatedAt: snapshot.updatedAt,
      })
    );
  } catch {
    // quota exceeded or private browsing — memory cache still works
  }
}

/**
 * อ่านข้อมูลล่าสุดที่มีอยู่ในเครื่องทันที (< 5ms) โดยไล่ลำดับ:
 * RAM (0ms) -> localStorage (ข้อมูลสดรอบล่าสุด) -> bundled JSON (fallback)
 */
export function getInstantSheetsSnapshot(): LiveSheetsSnapshot {
  if (memorySnapshot) {
    return { ...memorySnapshot, source: 'memory' };
  }

  const stored = readLocalStorageSnapshot();
  if (stored && (stored.coffeeRows.length > 0 || stored.noodleRows.length > 0)) {
    memorySnapshot = stored;
    return stored;
  }

  return {
    coffeeRows: getCachedHistoryRows('PRT', 2000) as unknown as CachedSheetRow[],
    noodleRows: getCachedHistoryRows('NOODLE', 2000) as unknown as CachedSheetRow[],
    updatedAt: 0,
    source: 'bundled',
  };
}

/**
 * ล้างแคชทั้งหมด (ใช้หลังบันทึกข้อมูลใหม่หรือรีเซ็ต)
 */
export function invalidateSheetsCache(): void {
  memorySnapshot = null;
  inFlightFetch = null;
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * สำหรับ unit test รีเซ็ตสถานะภายในโมดูล
 */
export function _resetSheetCacheForTests(): void {
  memorySnapshot = null;
  inFlightFetch = null;
  listAllUnsupported = false;
}

async function fetchLiveFromGas(limit: number, forceRefresh: boolean): Promise<LiveSheetsSnapshot> {
  // 1. พยายามใช้ action: 'listAll' (1 HTTP request ดึงครบ 2 ชีต เร็วกว่า 2-4 เท่า)
  if (!listAllUnsupported) {
    try {
      const resAll = await fetchAllSheetRows(limit, forceRefresh);
      if (
        resAll &&
        resAll.ok &&
        Array.isArray(resAll.coffeeRows) &&
        Array.isArray(resAll.noodleRows)
      ) {
        return {
          coffeeRows: resAll.coffeeRows as CachedSheetRow[],
          noodleRows: resAll.noodleRows as CachedSheetRow[],
          updatedAt: Date.now(),
          source: 'live',
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // ถ้า Apps Script ยังเป็นเวอร์ชันเดิมที่ยังไม่รองรับ listAll ให้จำไว้แล้วสลับไปใช้ list ทันที
      if (msg.includes('ไม่รู้จัก action') || msg.includes('listAll')) {
        listAllUnsupported = true;
      } else {
        // กรณี network error อื่นๆ ลอง fallback เป็น list แยกเช่นกัน
        console.warn('listAll fallback to parallel list:', msg);
      }
    }
  }

  // 2. Fallback: ดึงแยก 2 ชีตพร้อมกัน (เข้ากันได้กับ Apps Script เวอร์ชันเดิม 100%)
  const [resPrt, resNoodle] = await Promise.all([
    fetchRecentSheetRows(limit, 'PRT', forceRefresh),
    fetchRecentSheetRows(limit, 'NOODLE', forceRefresh),
  ]);

  return {
    coffeeRows: (resPrt && Array.isArray(resPrt.rows) ? resPrt.rows : []) as CachedSheetRow[],
    noodleRows: (resNoodle && Array.isArray(resNoodle.rows) ? resNoodle.rows : []) as CachedSheetRow[],
    updatedAt: Date.now(),
    source: 'live',
  };
}

/**
 * ดึงข้อมูลสดจาก Google Sheets พร้อมระบบ:
 * - แชร์แคชระหว่างหน้า /dashboard และ /search (TTL 2 นาที)
 * - รวมคำขอซ้ำซ้อน (Request Deduplication) ไม่ยิงซ้ำ
 * - บันทึกลง localStorage อัตโนมัติเพื่อให้เปิดครั้งถัดไปขึ้นทันที
 */
export async function loadSheetsLive(options?: {
  force?: boolean;
  limit?: number;
}): Promise<LiveSheetsSnapshot> {
  const force = Boolean(options?.force);
  const limit = options?.limit ?? 2000;

  if (!force) {
    const existing = memorySnapshot || readLocalStorageSnapshot();
    if (existing && Date.now() - existing.updatedAt < FRESH_TTL_MS) {
      memorySnapshot = existing;
      return existing;
    }
  }

  if (inFlightFetch && !force) {
    return inFlightFetch;
  }

  const promise = fetchLiveFromGas(limit, force)
    .then((snapshot) => {
      memorySnapshot = snapshot;
      writeLocalStorageSnapshot(snapshot);
      return snapshot;
    })
    .finally(() => {
      if (inFlightFetch === promise) {
        inFlightFetch = null;
      }
    });

  inFlightFetch = promise;
  return promise;
}

/**
 * อุ่นแคชล่วงหน้าแบบเงียบๆ (ไม่ throw error) เช่น ตอนเอาเมาส์ชี้เมนู Dashboard / ค้นหา
 */
export function prefetchSheetsLive(): void {
  loadSheetsLive({ force: false }).catch(() => {
    // silent background prefetch
  });
}
