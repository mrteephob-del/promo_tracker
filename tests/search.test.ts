import { describe, it, expect } from 'vitest';
import {
  searchProducts,
  scoreProductMatch,
  buildSearchSummary,
  SearchableProduct,
} from '@/lib/search';

const MOCK_PRODUCTS: SearchableProduct[] = [
  {
    id: 'noodle-1',
    date: '01/11/2569',
    store: 'CJ More',
    brand: 'มาม่า',
    itemName: 'มาม่า บะหมี่กึ่งสำเร็จรูป รสต้มยำกุ้ง 55 ก. แพ็ค 10',
    color: 'ซอง',
    packSize: 10,
    promotion: 'ลดราคา',
    channel: 'หน้าร้าน',
    freqWeek: 1,
    freqMonth: 3,
    period: '1 พ.ย. - 30 พ.ย. 69',
    machanic: 'ลดราคาป้ายเหลือง',
    retailPrice: '70',
    proPrice: '59',
    category: 'noodle',
    subCategory: 'บะหมี่กึ่งสำเร็จรูป',
    discAmount: 11,
    discPercent: 16,
    unitPrice: 5.9,
  },
  {
    id: 'noodle-2',
    date: '05/11/2569',
    store: 'Mini BigC',
    brand: 'มาม่า',
    itemName: 'มาม่า โอเค ออเรียนทัลคิตเชน รสฮอตโคเรียน 85 ก.',
    color: 'ซอง',
    packSize: 4,
    promotion: 'ซื้อคู่ถูกกว่า',
    channel: 'หน้าร้าน',
    freqWeek: 2,
    freqMonth: 4,
    period: '5 พ.ย. - 25 พ.ย. 69',
    machanic: 'ซื้อ 2 แพ็ค ลดเพิ่ม',
    retailPrice: '60',
    proPrice: '48',
    category: 'noodle',
    subCategory: 'บะหมี่กึ่งสำเร็จรูป',
    discAmount: 12,
    discPercent: 20,
    unitPrice: 12.0,
  },
  {
    id: 'noodle-3',
    date: '03/11/2569',
    store: "Lotus's Go Fresh",
    brand: 'ไวไว',
    itemName: 'ไวไว บะหมี่กึ่งสำเร็จรูป รสปรุงสำเร็จ 60 ก. แพ็ค 10',
    color: 'ซอง',
    packSize: 10,
    promotion: 'ลดราคา',
    channel: 'หน้าร้าน',
    freqWeek: 1,
    freqMonth: 2,
    period: '1 พ.ย. - 20 พ.ย. 69',
    machanic: 'ลดแรง',
    retailPrice: '65',
    proPrice: '55',
    category: 'noodle',
    subCategory: 'บะหมี่กึ่งสำเร็จรูป',
    discAmount: 10,
    discPercent: 15,
    unitPrice: 5.5,
  },
  {
    id: 'coffee-1',
    date: '10/11/2569',
    store: 'Tops daily',
    brand: 'เนสกาแฟ',
    itemName: 'เนสกาแฟ เบลนด์ แอนด์ บรู ริช อโรมา 27 ซอง',
    color: 'แดง',
    packSize: 27,
    promotion: 'ลดราคา',
    channel: 'หน้าร้าน',
    freqWeek: 1,
    freqMonth: 5,
    period: '10 พ.ย. - 30 พ.ย. 69',
    machanic: 'ลดพิเศษสมาชิก',
    retailPrice: '139',
    proPrice: '109',
    category: 'coffee',
    subCategory: 'กาแฟซอง',
    discAmount: 30,
    discPercent: 22,
    unitPrice: 4.04,
  },
];

describe('Product Search Engine', () => {
  it('returns all products matching Thai brand name like มาม่า', () => {
    const results = searchProducts(MOCK_PRODUCTS, 'มาม่า');
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.brand === 'มาม่า')).toBe(true);
  });

  it('supports English synonym search (mama -> มาม่า, nescafe -> เนสกาแฟ)', () => {
    const mamaRes = searchProducts(MOCK_PRODUCTS, 'mama');
    expect(mamaRes).toHaveLength(2);
    expect(mamaRes[0].brand).toBe('มาม่า');

    const coffeeRes = searchProducts(MOCK_PRODUCTS, 'nescafe');
    expect(coffeeRes).toHaveLength(1);
    expect(coffeeRes[0].brand).toBe('เนสกาแฟ');
  });

  it('supports multi-token search across brand, flavor, and store', () => {
    const results = searchProducts(MOCK_PRODUCTS, 'มาม่า ต้มยำกุ้ง');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('noodle-1');

    const storeMatch = searchProducts(MOCK_PRODUCTS, 'มาม่า bigc');
    expect(storeMatch).toHaveLength(1);
    expect(storeMatch[0].id).toBe('noodle-2');
  });

  it('filters by store and category and sorts correctly', () => {
    const sortedByUnit = searchProducts(MOCK_PRODUCTS, 'มาม่า', {
      sortBy: 'unitPriceAsc',
    });
    expect(sortedByUnit[0].id).toBe('noodle-1');
    expect(sortedByUnit[1].id).toBe('noodle-2');

    const sortedByDiscount = searchProducts(MOCK_PRODUCTS, 'มาม่า', {
      sortBy: 'discountDesc',
    });
    expect(sortedByDiscount[0].id).toBe('noodle-2');

    const lotusOnly = searchProducts(MOCK_PRODUCTS, '', {
      store: 'Lotus Go Fresh',
    });
    expect(lotusOnly).toHaveLength(1);
    expect(lotusOnly[0].brand).toBe('ไวไว');
  });

  it('computes accurate search summary stats', () => {
    const mamaResults = searchProducts(MOCK_PRODUCTS, 'มาม่า');
    const summary = buildSearchSummary(mamaResults);

    expect(summary.total).toBe(2);
    expect(summary.uniqueStoresCount).toBe(2);
    expect(summary.minUnitPriceItem?.id).toBe('noodle-1');
    expect(summary.maxDiscountItem?.id).toBe('noodle-2');
    expect(summary.minProPrice).toBe(48);
    expect(summary.maxProPrice).toBe(59);
    expect(summary.avgDiscount).toBe(18);
  });

  it('scores exact brand matches higher than partial matches', () => {
    const exactScore = scoreProductMatch(MOCK_PRODUCTS[0], 'มาม่า');
    const partialScore = scoreProductMatch(MOCK_PRODUCTS[0], 'ต้มยำกุ้ง');
    expect(exactScore).toBeGreaterThan(partialScore);
  });
});
