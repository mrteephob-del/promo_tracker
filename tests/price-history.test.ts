import { describe, it, expect } from 'vitest';
import {
  parsePromoTimestamp,
  buildBrandPriceHistory,
  computeSeriesStats,
  getPointMetricValue,
  PriceHistoryPoint,
} from '../src/lib/price-history';

describe('parsePromoTimestamp', () => {
  it('parses standard CE dd/mm/yyyy date ranges to UTC start timestamp and Thai short label', () => {
    const res = parsePromoTimestamp('06/11/2026 - 08/11/2026');
    expect(res.timestamp).toBe(Date.UTC(2026, 10, 6));
    expect(res.shortLabel).toBe('06 พ.ย. 69');
  });

  it('normalizes 4-digit Buddhist Era years (>= 2400) identically to CE years', () => {
    const ce = parsePromoTimestamp('06/11/2026 - 08/11/2026');
    const be = parsePromoTimestamp('06/11/2569 - 08/11/2569');
    expect(be.timestamp).toBe(ce.timestamp);
    expect(be.shortLabel).toBe('06 พ.ย. 69');
  });

  it('orders dates chronologically instead of alphabetically (fixes 01/02 < 15/01 bug)', () => {
    const jan = parsePromoTimestamp('15/01/2026 - 28/01/2026');
    const feb = parsePromoTimestamp('01/02/2026 - 14/02/2026');
    const nov = parsePromoTimestamp('06/11/2025 - 12/11/2025');

    expect(nov.timestamp).toBeLessThan(jan.timestamp);
    expect(jan.timestamp).toBeLessThan(feb.timestamp);
  });

  it('parses Thai same-month ranges with 2-digit BE year and full month names', () => {
    const shortMonth = parsePromoTimestamp('19-25 ก.พ. 69');
    expect(shortMonth.timestamp).toBe(Date.UTC(2026, 1, 19));
    expect(shortMonth.shortLabel).toBe('19 ก.พ. 69');

    const fullMonth = parsePromoTimestamp('19 - 25 กุมภาพันธ์ 2569');
    expect(fullMonth.timestamp).toBe(Date.UTC(2026, 1, 19));
    expect(fullMonth.shortLabel).toBe('19 ก.พ. 69');
  });

  it('parses Thai cross-month ranges and infers start year from end date', () => {
    const res = parsePromoTimestamp('26 มี.ค. - 1 เม.ย. 69');
    expect(res.timestamp).toBe(Date.UTC(2026, 2, 26));
    expect(res.shortLabel).toBe('26 มี.ค. 69');
  });

  it('handles year rollover across Dec -> Jan for both Thai and numeric ranges', () => {
    const thaiRollover = parsePromoTimestamp('26 ธ.ค. - 5 ม.ค. 69');
    expect(thaiRollover.timestamp).toBe(Date.UTC(2025, 11, 26));
    expect(thaiRollover.shortLabel).toBe('26 ธ.ค. 68');

    const thaiExplicit = parsePromoTimestamp('26 ธ.ค. 68 - 5 ม.ค. 69');
    expect(thaiExplicit.timestamp).toBe(Date.UTC(2025, 11, 26));

    const numericRollover = parsePromoTimestamp('26/12 - 05/01/2026');
    expect(numericRollover.timestamp).toBe(Date.UTC(2025, 11, 26));
    expect(numericRollover.shortLabel).toBe('26 ธ.ค. 68');
  });

  it('parses short day/month patterns like "ถึง 30/09" with and without fallbackDate', () => {
    const withFallback = parsePromoTimestamp('ถึง 30/09', '15/09/2026');
    expect(withFallback.timestamp).toBe(Date.UTC(2026, 8, 30));
    expect(withFallback.shortLabel).toBe('30 ก.ย. 69');

    const withoutFallback = parsePromoTimestamp('ถึง 30/09');
    expect(withoutFallback.timestamp).toBeGreaterThan(0);
    expect(withoutFallback.shortLabel).toBe('30 ก.ย.');
  });

  it('falls back to fallbackDate when period is continuous, predicted, or missing', () => {
    const continuous = parsePromoTimestamp('โปรโมชั่นต่อเนื่อง', '15/01/2026');
    expect(continuous.timestamp).toBe(Date.UTC(2026, 0, 15));
    expect(continuous.shortLabel).toBe('15 ม.ค. 69');

    const predicted = parsePromoTimestamp('รอบโปรโมชั่น 14 วัน (คาดการณ์)', '05/03/2569');
    expect(predicted.timestamp).toBe(Date.UTC(2026, 2, 5));
    expect(predicted.shortLabel).toBe('05 มี.ค. 69');

    const nullRange = parsePromoTimestamp('null - null', '20/04/2026');
    expect(nullRange.timestamp).toBe(Date.UTC(2026, 3, 20));
  });

  it('handles null-prefixed end dates, Thai digits, and ISO YYYY-MM-DD dates', () => {
    const nullStart = parsePromoTimestamp('null - 30/09/2026');
    expect(nullStart.timestamp).toBe(Date.UTC(2026, 8, 30));
    expect(nullStart.shortLabel).toBe('30 ก.ย. 69');

    const thaiDigits = parsePromoTimestamp('๑๙-๒๕ ก.พ. ๖๙');
    expect(thaiDigits.timestamp).toBe(Date.UTC(2026, 1, 19));
    expect(thaiDigits.shortLabel).toBe('19 ก.พ. 69');

    const isoDate = parsePromoTimestamp(undefined, '2026-03-15');
    expect(isoDate.timestamp).toBe(Date.UTC(2026, 2, 15));
    expect(isoDate.shortLabel).toBe('15 มี.ค. 69');
  });

  it('returns timestamp 0 and rejects impossible calendar dates cleanly', () => {
    expect(parsePromoTimestamp('', '')).toEqual({ timestamp: 0, shortLabel: 'ไม่ระบุ' });
    expect(parsePromoTimestamp('โปรโมชั่นต่อเนื่อง')).toEqual({ timestamp: 0, shortLabel: 'ไม่ระบุ' });
    expect(parsePromoTimestamp('31/02/2026')).toEqual({ timestamp: 0, shortLabel: 'ไม่ระบุ' });
    expect(parsePromoTimestamp('99/99/2026', '10/05/2026')).toEqual({
      timestamp: Date.UTC(2026, 4, 10),
      shortLabel: '10 พ.ค. 69',
    });
  });
});

describe('buildBrandPriceHistory', () => {
  const sampleItems = [
    // Mama packs: pack 5 across multiple chronological dates (intentionally unsorted in input)
    {
      id: 'm-pack5-feb',
      brand: 'มาม่า',
      store: 'CJ More',
      itemName: 'มาม่า ต้มยำกุ้ง แพ็ค 5',
      color: 'แพ็ค',
      packSize: 5,
      period: '01/02/2026 - 14/02/2026',
      date: '02/02/2026',
      retailPrice: '35',
      proPrice: '29',
      machanic: 'ลดเหลือ 29 บาท',
    },
    {
      id: 'm-pack5-jan',
      brand: 'มาม่า',
      store: 'Mini BigC',
      itemName: 'มาม่า ต้มยำกุ้ง แพ็ก 5 ซอง',
      color: 'แพ็ก',
      packSize: '', // missing packSize -> must extract 5 from itemName
      period: '15/01/2569 - 28/01/2569',
      date: '16/01/2026',
      retailPrice: 35,
      proPrice: 31,
      machanic: 'ลดราคาพิเศษ',
    },
    {
      id: 'm-pack5-mar',
      brand: ' มาม่า ', // whitespace around brand
      store: 'Lotus',
      itemName: 'มาม่า หมูสับ แพ็ค 5',
      color: 'แพ็ค',
      packSize: 5,
      period: '19-25 มี.ค. 69',
      date: '20/03/2026',
      retailPrice: 35,
      proPrice: 28,
      machanic: 'ลดแรง',
    },
    // Mama pack 10 (must stay in pack_10, NEVER mixed with pack_5 by default)
    {
      id: 'm-pack10-feb',
      brand: 'มาม่า',
      store: 'Lotus',
      itemName: 'มาม่า ต้มยำกุ้ง แพ็ค 10',
      color: 'แพ็ค',
      packSize: 10,
      period: '10/02/2026 - 20/02/2026',
      date: '11/02/2026',
      retailPrice: 70,
      proPrice: 57,
      machanic: 'แพ็ค 10 คุ้มกว่า',
    },
    // Mama single sachet (7฿ vs 15฿ OK)
    {
      id: 'm-sachet-7',
      brand: 'มาม่า',
      store: '7-11',
      itemName: 'มาม่า ต้มยำกุ้ง 55 กรัม',
      color: 'ซอง',
      packSize: 1,
      period: '05/01/2026 - 20/01/2026',
      date: '06/01/2026',
      retailPrice: 7,
      proPrice: 6,
      machanic: 'ซื้อ 3 แถม 1', // must NOT turn single sachet into packSize 3!
    },
    {
      id: 'm-sachet-15',
      brand: 'มาม่า',
      store: '7-11',
      itemName: 'มาม่า โอเค ออเรียนทัลคิตเชน 85 กรัม',
      color: 'ซอง',
      packSize: 1,
      period: '10/02/2026 - 24/02/2026',
      date: '12/02/2026',
      retailPrice: 15,
      proPrice: 12,
      machanic: 'ลด 3 บาท',
    },
    // Mama cup & bowl
    {
      id: 'm-cup-15',
      brand: 'มาม่า',
      store: 'Tops',
      itemName: 'มาม่า คัพ ต้มยำกุ้ง 60 กรัม',
      color: 'ถ้วย/คัพ',
      packSize: 1,
      period: '01/03/2026 - 15/03/2026',
      date: '02/03/2026',
      retailPrice: 15,
      proPrice: 13,
      machanic: 'ลดราคา',
    },
    {
      id: 'm-bowl-25',
      brand: 'มาม่า',
      store: 'CJ More',
      itemName: 'มาม่า บิ๊กโบวล์ 90 กรัม',
      color: 'ชาม',
      packSize: 1,
      period: '05/03/2026 - 18/03/2026',
      date: '06/03/2026',
      retailPrice: 25,
      proPrice: 20,
      machanic: 'ลด 5 บาท',
    },
    // Unrelated brand (must be excluded)
    {
      id: 'waiwai-1',
      brand: 'ไวไว',
      store: 'CJ More',
      itemName: 'ไวไว ปรุงสำเร็จ แพ็ค 5',
      color: 'แพ็ค',
      packSize: 5,
      period: '01/02/2026 - 14/02/2026',
      date: '02/02/2026',
      retailPrice: 35,
      proPrice: 27,
      machanic: 'ลดราคา',
    },
    // Invalid zero price record (must be skipped)
    {
      id: 'm-invalid',
      brand: 'มาม่า',
      store: 'Lotus',
      itemName: 'มาม่า ไม่มีราคา',
      color: 'ซอง',
      packSize: 1,
      period: '01/02/2026 - 14/02/2026',
      date: '02/02/2026',
      retailPrice: 7,
      proPrice: 0,
      machanic: '',
    },
  ];

  it('returns null for invalid inputs or when brand has no valid records', () => {
    expect(buildBrandPriceHistory(null, sampleItems)).toBeNull();
    expect(buildBrandPriceHistory({ brand: '' }, sampleItems)).toBeNull();
    expect(buildBrandPriceHistory({ brand: 'ไม่พบแบรนด์' }, sampleItems)).toBeNull();
    expect(buildBrandPriceHistory({ brand: 'มาม่า' }, [])).toBeNull();
  });

  it('groups strictly by all 4 packaging formats and sub-tiers with exact defaultFormat & defaultTierKey', () => {
    const clickedPack5 = sampleItems[0]; // m-pack5-feb
    const result = buildBrandPriceHistory(clickedPack5, sampleItems);

    expect(result).not.toBeNull();
    expect(result!.brand).toBe('มาม่า');
    expect(result!.totalBrandRecords).toBe(8); // excludes waiwai & invalid 0 proPrice
    expect(result!.defaultFormat).toBe('แพ็ก');
    expect(result!.defaultTierKey).toBe('pack_5');

    // All 4 packaging formats present in canonical order
    expect(result!.formats.map((f) => f.format)).toEqual(['ซอง', 'แพ็ก', 'ถ้วย', 'ชาม']);
    expect(result!.formats.map((f) => f.label)).toEqual([
      'แบบซอง',
      'แบบแพ็ก',
      'แบบถ้วย',
      'แบบชาม',
    ]);
    expect(result!.formats.map((f) => f.icon)).toEqual(['🛍️', '📦', '🥤', '🍜']);

    // Pack format has separate tiers pack_5 (3) and pack_10 (1), ordered numerically
    const packGroup = result!.formats.find((f) => f.format === 'แพ็ก')!;
    expect(packGroup.totalCount).toBe(4);
    expect(packGroup.tiers).toEqual([
      { tierKey: 'pack_5', tierLabel: 'แพ็ก 5', count: 3 },
      { tierKey: 'pack_10', tierLabel: 'แพ็ก 10', count: 1 },
    ]);

    // Sachet format separates 7฿ and 15฿ tiers cleanly, and "ซื้อ 3 แถม 1" stays ซอง (packSize = 1)
    const sachetGroup = result!.formats.find((f) => f.format === 'ซอง')!;
    expect(sachetGroup.tiers).toEqual([
      { tierKey: 'price_7', tierLabel: 'ปกติ 7 บ.', count: 1 },
      { tierKey: 'price_15', tierLabel: 'ปกติ 15 บ.', count: 1 },
    ]);
    expect(sachetGroup.points.every((p) => p.packSize === 1)).toBe(true);
  });

  it('sorts points strictly chronologically across CE, BE, and Thai date strings', () => {
    const result = buildBrandPriceHistory(sampleItems[0], sampleItems)!;
    const packGroup = result.formats.find((f) => f.format === 'แพ็ก')!;
    const pack5Points = packGroup.points.filter((p) => p.tierKey === 'pack_5');

    expect(pack5Points.map((p) => p.id)).toEqual([
      'm-pack5-jan', // 15 Jan 2026 (from BE 2569)
      'm-pack5-feb', // 01 Feb 2026
      'm-pack5-mar', // 19 Mar 2026 (from Thai "19-25 มี.ค. 69")
    ]);
    expect(pack5Points[0].timestamp).toBeLessThan(pack5Points[1].timestamp);
    expect(pack5Points[1].timestamp).toBeLessThan(pack5Points[2].timestamp);

    // Extracted packSize from itemName gives accurate unitPrice (31 / 5 = 6.2)
    expect(pack5Points[0].packSize).toBe(5);
    expect(pack5Points[0].unitPrice).toBe(6.2);
    expect(pack5Points[1].isCurrentItem).toBe(true);
    expect(pack5Points[0].isCurrentItem).toBe(false);
    expect(pack5Points[1].discount).toBe(17.1); // (35 - 29) / 35 * 100 = 17.1%
  });

  it('handles coffee multi-sachet packs (e.g. 27 ซอง vs แพ็คคู่ vs unspecified pack) and missing retailPrice', () => {
    const coffeeItems = [
      {
        id: 'nes-27',
        brand: 'เนสกาแฟ',
        store: 'CJ More',
        itemName: 'เนสกาแฟ 3in1 แดง 27 ซอง',
        color: 'แดง',
        packSize: '',
        period: '01/02/2026 - 14/02/2026',
        date: '02/02/2026',
        retailPrice: '129',
        proPrice: '109',
        machanic: 'ลดราคา',
      },
      {
        id: 'nes-twin',
        brand: 'เนสกาแฟ',
        store: 'Lotus',
        itemName: 'เนสกาแฟ กาแฟผง แพ็คคู่',
        color: 'แดง',
        packSize: '',
        period: '05/02/2026 - 18/02/2026',
        date: '06/02/2026',
        retailPrice: '150',
        proPrice: '129',
        machanic: 'แพ็คคู่สุดคุ้ม',
      },
      {
        id: 'nes-pack-other',
        brand: 'เนสกาแฟ',
        store: 'Mini BigC',
        itemName: 'เนสกาแฟ ยกแพ็ค ราคาพิเศษ',
        color: 'เขียว',
        packSize: '',
        period: '10/02/2026 - 20/02/2026',
        date: '10/02/2026',
        retailPrice: null,
        proPrice: '99',
        machanic: 'ลดพิเศษ',
      },
      {
        id: 'nes-single-no-retail',
        brand: 'เนสกาแฟ',
        store: '7-11',
        itemName: 'เนสกาแฟ ซองเดี่ยว',
        color: 'แดง',
        packSize: 1,
        period: '12/02/2026 - 25/02/2026',
        date: '12/02/2026',
        retailPrice: null,
        proPrice: '5',
        machanic: 'ราคาพิเศษ',
      },
    ];

    const data = buildBrandPriceHistory(coffeeItems[0], coffeeItems)!;
    expect(data.defaultFormat).toBe('แพ็ก');
    expect(data.defaultTierKey).toBe('pack_27');

    const packGroup = data.formats.find((f) => f.format === 'แพ็ก')!;
    expect(packGroup.tiers).toEqual([
      { tierKey: 'pack_2', tierLabel: 'แพ็ก 2', count: 1 },
      { tierKey: 'pack_27', tierLabel: 'แพ็ก 27', count: 1 },
      { tierKey: 'pack_other', tierLabel: 'แพ็ก (ไม่ระบุจำนวน)', count: 1 },
    ]);

    const nes27 = packGroup.points.find((p) => p.id === 'nes-27')!;
    expect(nes27.packSize).toBe(27);
    expect(nes27.unitPrice).toBe(4.04); // 109 / 27 = 4.037 -> 4.04

    const sachetGroup = data.formats.find((f) => f.format === 'ซอง')!;
    expect(sachetGroup.tiers).toEqual([
      { tierKey: 'price_other', tierLabel: 'ไม่ระบุราคาปกติ', count: 1 },
    ]);
  });

  it('collects distinct stores ordered by frequency descending', () => {
    const data = buildBrandPriceHistory(sampleItems[0], sampleItems)!;
    // CJ More (2), Lotus (2), 7-11 (2), Mini BigC (1), Tops (1)
    expect(data.stores).toHaveLength(5);
    expect(data.stores.slice(0, 3).sort()).toEqual(['7-11', 'CJ More', 'Lotus']);
    expect(data.stores.slice(3).sort()).toEqual(['Mini BigC', 'Tops']);
  });
});

describe('computeSeriesStats & getPointMetricValue', () => {
  const makePoint = (overrides: Partial<PriceHistoryPoint>): PriceHistoryPoint => ({
    id: 'p1',
    timestamp: Date.UTC(2026, 0, 10),
    shortDateLabel: '10 ม.ค. 69',
    period: '10/01/2026 - 20/01/2026',
    date: '10/01/2026',
    store: 'CJ More',
    brand: 'มาม่า',
    itemName: 'มาม่า แพ็ค 5',
    format: 'แพ็ก',
    tierKey: 'pack_5',
    tierLabel: 'แพ็ก 5',
    packSize: 5,
    proPrice: 30,
    retailPrice: 35,
    unitPrice: 6,
    discount: 14.3,
    machanic: 'ลดราคา',
    isCurrentItem: false,
    ...overrides,
  });

  const series: PriceHistoryPoint[] = [
    makePoint({
      id: 'p1',
      timestamp: Date.UTC(2026, 0, 5),
      store: 'CJ More',
      proPrice: 32,
      unitPrice: 6.4,
    }),
    makePoint({
      id: 'p2',
      timestamp: Date.UTC(2026, 1, 5),
      store: 'Lotus',
      proPrice: 30,
      unitPrice: 6.0,
    }),
    makePoint({
      id: 'p3',
      timestamp: Date.UTC(2026, 2, 5),
      store: 'CJ More',
      proPrice: 99, // outlier to prove median != mean
      unitPrice: 19.8,
    }),
    makePoint({
      id: 'p4',
      timestamp: Date.UTC(2026, 3, 5),
      store: 'Mini BigC',
      proPrice: 31,
      unitPrice: 6.2,
    }),
    makePoint({
      id: 'p5',
      timestamp: Date.UTC(2026, 4, 5),
      store: 'CJ More',
      proPrice: 28,
      unitPrice: 5.6,
      isCurrentItem: true,
    }),
    // Different tier that must be excluded when filtering by pack_5
    makePoint({
      id: 'p-pack10',
      timestamp: Date.UTC(2026, 4, 10),
      store: 'CJ More',
      tierKey: 'pack_10',
      tierLabel: 'แพ็ก 10',
      packSize: 10,
      proPrice: 55,
      unitPrice: 5.5,
    }),
  ];

  it('returns proPrice in promo mode and unitPrice in unit mode', () => {
    const pt = makePoint({ proPrice: 29, packSize: 5, unitPrice: 5.8 });
    expect(getPointMetricValue(pt, 'promo')).toBe(29);
    expect(getPointMetricValue(pt, 'unit')).toBe(5.8);

    const ptMissingUnit = makePoint({ proPrice: 29, packSize: 5, unitPrice: null });
    expect(getPointMetricValue(ptMissingUnit, 'unit')).toBe(5.8);
  });

  it('computes true median (not distorted mean), min/max, deltaFromPrev, and all-time low in promo mode', () => {
    const stats = computeSeriesStats(series, 'promo', 'all', 'pack_5', 'p5');

    expect(stats.points.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(stats.minPrice).toBe(28);
    expect(stats.minPoint?.id).toBe('p5');
    expect(stats.maxPrice).toBe(99);
    expect(stats.maxPoint?.id).toBe('p3');
    // Sorted prices: [28, 30, 31, 32, 99] -> true median is 31 (mean would be 44!)
    expect(stats.medianPrice).toBe(31);
    expect(stats.latestPrice).toBe(28);
    expect(stats.latestPoint?.id).toBe('p5');
    expect(stats.prevPrice).toBe(31);
    expect(stats.deltaFromPrev).toBe(-3); // 28 - 31 = -3 (cheaper!)
    expect(stats.isCurrentAllTimeLow).toBe(true);
    expect(stats.canShowUnitMode).toBe(true);
  });

  it('computes even-length median and unit-price metrics accurately', () => {
    const fourPoints = series.slice(0, 4); // unitPrices: [6.4, 6.0, 19.8, 6.2] -> sorted [6.0, 6.2, 6.4, 19.8]
    const stats = computeSeriesStats(fourPoints, 'unit', 'all', 'pack_5', 'p4');

    expect(stats.minPrice).toBe(6.0);
    expect(stats.maxPrice).toBe(19.8);
    expect(stats.medianPrice).toBe(6.3); // (6.2 + 6.4) / 2
    expect(stats.latestPrice).toBe(6.2);
    expect(stats.prevPrice).toBe(19.8);
    expect(stats.deltaFromPrev).toBe(-13.6);
    expect(stats.isCurrentAllTimeLow).toBe(false); // 6.2 > 6.0
  });

  it('filters by storeFilter cleanly and handles single-point & empty series safely', () => {
    const cjStats = computeSeriesStats(series, 'promo', 'CJ More', 'pack_5', 'p5');
    expect(cjStats.points.map((p) => p.id)).toEqual(['p1', 'p3', 'p5']);
    expect(cjStats.medianPrice).toBe(32); // [28, 32, 99]
    expect(cjStats.deltaFromPrev).toBe(-71); // 28 - 99

    const lotusStats = computeSeriesStats(series, 'promo', 'Lotus', 'pack_5', 'p2');
    expect(lotusStats.points).toHaveLength(1);
    expect(lotusStats.prevPrice).toBeNull();
    expect(lotusStats.deltaFromPrev).toBeNull();
    expect(lotusStats.isCurrentAllTimeLow).toBe(false); // single data point

    const emptyStats = computeSeriesStats(series, 'promo', 'Tops', 'pack_5');
    expect(emptyStats.points).toEqual([]);
    expect(emptyStats.minPoint).toBeNull();
    expect(emptyStats.maxPoint).toBeNull();
    expect(emptyStats.latestPoint).toBeNull();
    expect(emptyStats.medianPrice).toBe(0);
    expect(emptyStats.canShowUnitMode).toBe(false);
  });

  it('sets canShowUnitMode to false when all points have packSize === 1', () => {
    const singleItems = [
      makePoint({ id: 's1', format: 'ซอง', tierKey: 'price_7', packSize: 1, proPrice: 7, unitPrice: 7 }),
      makePoint({
        id: 's2',
        timestamp: Date.UTC(2026, 1, 10),
        format: 'ซอง',
        tierKey: 'price_7',
        packSize: 1,
        proPrice: 6,
        unitPrice: 6,
      }),
    ];
    const stats = computeSeriesStats(singleItems, 'promo', 'all', 'price_7', 's2');
    expect(stats.canShowUnitMode).toBe(false);
    expect(stats.isCurrentAllTimeLow).toBe(true);
    expect(stats.deltaFromPrev).toBe(-1);
  });
});
