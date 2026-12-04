import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as sheetsApi from '../src/lib/sheets';
import {
  getInstantSheetsSnapshot,
  loadSheetsLive,
  invalidateSheetsCache,
  _resetSheetCacheForTests,
} from '../src/lib/sheet-cache';

vi.mock('../src/lib/sheets', () => ({
  fetchAllSheetRows: vi.fn(),
  fetchRecentSheetRows: vi.fn(),
}));

const sampleCoffee = [
  {
    date: '04/12/2026',
    store: 'Mini BigC',
    brand: 'เนสกาแฟ',
    itemName: 'เนสกาแฟ เบลนด์ แอนด์ บรู แพ็ก 27',
    color: 'ซองแดง',
    packSize: 27,
    promotion: 'ลดราคา',
    channel: 'หน้าร้าน',
    freqWeek: 1,
    period: '01/12/2026 - 07/12/2026',
    machanic: 'ลดเหลือ 111.-',
    retailPrice: 126,
    proPrice: 111,
  },
];

const sampleNoodle = [
  {
    date: '04/12/2026',
    store: 'CJ More',
    brand: 'มาม่า',
    itemName: 'มาม่า ต้มยำกุ้ง แพ็ก 5',
    color: 'แพ็ก 5',
    packSize: 5,
    promotion: 'ลดราคา',
    channel: 'หน้าร้าน',
    freqWeek: 1,
    period: '01/12/2026 - 07/12/2026',
    machanic: 'ลดเหลือ 28.-',
    retailPrice: 35,
    proPrice: 28,
  },
];

describe('sheet-cache (Fast SWR & listAll fallback)', () => {
  beforeEach(() => {
    _resetSheetCacheForTests();
    vi.clearAllMocks();
  });

  it('uses single-request listAll and caches in memory within TTL', async () => {
    vi.mocked(sheetsApi.fetchAllSheetRows).mockResolvedValueOnce({
      ok: true,
      coffeeRows: sampleCoffee,
      noodleRows: sampleNoodle,
      fromCache: false,
    });

    const first = await loadSheetsLive({ force: false });
    expect(first.source).toBe('live');
    expect(first.coffeeRows).toHaveLength(1);
    expect(first.noodleRows).toHaveLength(1);
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);
    expect(sheetsApi.fetchRecentSheetRows).not.toHaveBeenCalled();

    // Calling again within TTL returns cached memory snapshot immediately without another network call
    const second = await loadSheetsLive({ force: false });
    expect(second.coffeeRows).toHaveLength(1);
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);

    const instant = getInstantSheetsSnapshot();
    expect(instant.source).toBe('memory');
    expect(instant.coffeeRows[0].brand).toBe('เนสกาแฟ');
  });

  it('deduplicates concurrent in-flight requests', async () => {
    vi.mocked(sheetsApi.fetchAllSheetRows).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                ok: true,
                coffeeRows: sampleCoffee,
                noodleRows: sampleNoodle,
              }),
            20
          )
        )
    );

    const [a, b] = await Promise.all([
      loadSheetsLive({ force: false }),
      loadSheetsLive({ force: false }),
    ]);

    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);
    expect(a.coffeeRows).toEqual(b.coffeeRows);
  });

  it('automatically falls back to parallel list calls if Apps Script lacks listAll', async () => {
    vi.mocked(sheetsApi.fetchAllSheetRows).mockRejectedValueOnce(
      new Error('ไม่รู้จัก action: listAll')
    );
    vi.mocked(sheetsApi.fetchRecentSheetRows)
      .mockResolvedValueOnce({ ok: true, sheetName: 'PRT', rows: sampleCoffee })
      .mockResolvedValueOnce({ ok: true, sheetName: 'NOODLE', rows: sampleNoodle });

    const snap = await loadSheetsLive({ force: true });
    expect(snap.coffeeRows).toHaveLength(1);
    expect(snap.noodleRows).toHaveLength(1);
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);
    expect(sheetsApi.fetchRecentSheetRows).toHaveBeenCalledTimes(2);

    // Subsequent forced refresh skips unsupported listAll directly
    vi.mocked(sheetsApi.fetchRecentSheetRows)
      .mockResolvedValueOnce({ ok: true, sheetName: 'PRT', rows: sampleCoffee })
      .mockResolvedValueOnce({ ok: true, sheetName: 'NOODLE', rows: sampleNoodle });

    await loadSheetsLive({ force: true });
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);
    expect(sheetsApi.fetchRecentSheetRows).toHaveBeenCalledTimes(4);
  });

  it('invalidateSheetsCache clears memory cache and triggers fresh fetch on next load', async () => {
    vi.mocked(sheetsApi.fetchAllSheetRows)
      .mockResolvedValueOnce({ ok: true, coffeeRows: sampleCoffee, noodleRows: [] })
      .mockResolvedValueOnce({ ok: true, coffeeRows: sampleCoffee, noodleRows: sampleNoodle });

    await loadSheetsLive();
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(1);

    invalidateSheetsCache();
    const refreshed = await loadSheetsLive();
    expect(sheetsApi.fetchAllSheetRows).toHaveBeenCalledTimes(2);
    expect(refreshed.noodleRows).toHaveLength(1);
  });
});
