'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Header from '@/components/Header';
import StoreLogo from '@/components/StoreLogo';
import SearchResultCard from '@/components/SearchResultCard';
import CrossStoreMatchModal from '@/components/CrossStoreMatchModal';
import PriceHistoryCard from '@/components/PriceHistoryCard';
import { getCachedHistoryRows } from '@/lib/client-api';
import { fetchRecentSheetRows } from '@/lib/sheets';
import {
  calculateDiscount,
  calculatePricePerSachet,
  classifyNoodleSubCategory,
  formatPeriodDisplay,
  predictMissingPromoPeriods,
  calculateMonthlyFrequencies,
} from '@/lib/calc';
import {
  SearchableProduct,
  ProductSortOption,
  searchProducts,
  buildSearchSummary,
} from '@/lib/search';
import {
  Search,
  X,
  RefreshCw,
  Download,
  Store,
  Swords,
  ZoomIn,
  Image as ImageIcon,
  LayoutGrid,
  List,
  ArrowUpDown,
} from 'lucide-react';

interface SheetRow {
  date: string;
  store: string;
  brand: string;
  itemName: string;
  color: string;
  packSize: number | string;
  promotion: string;
  channel: string;
  freqWeek: number | string;
  freqMonth?: number | string;
  period: string;
  machanic: string;
  retailPrice: string;
  proPrice: string;
  imageUrl?: string;
  subCategory?: string;
  isPredictedPeriod?: boolean;
}

function getGoogleDriveThumbUrl(url?: string, size: string = 'w400'): string {
  if (!url) return '';
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=${size}`;
  }
  return url;
}

export default function ProductSearchPage() {
  const [coffeeRows, setCoffeeRows] = useState<SheetRow[]>(
    () => getCachedHistoryRows('PRT', 2000) as unknown as SheetRow[]
  );
  const [noodleRows, setNoodleRows] = useState<SheetRow[]>(
    () => getCachedHistoryRows('NOODLE', 2000) as unknown as SheetRow[]
  );
  const [loading, setLoading] = useState<boolean>(false);

  // Search & Filter states
  const [searchInput, setSearchInput] = useState<string>('');
  const [selectedStore, setSelectedStore] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ProductSortOption>('relevance');
  const [viewLayout, setViewLayout] = useState<'list' | 'grid'>('list');
  const [showAllResults, setShowAllResults] = useState<boolean>(false);

  // Modals
  const [selectedProductModal, setSelectedProductModal] = useState<SearchableProduct | null>(null);
  const [crossStoreMatchItem, setCrossStoreMatchItem] = useState<SearchableProduct | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    title: string;
    store: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Read initial ?q=... query param on mount
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('q');
        if (q) {
          setSearchInput(q);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch live data from Google Apps Script / fallback to Local API / cache
  const fetchData = async () => {
    setLoading(true);
    try {
      const [resPrt, resNoodle] = await Promise.all([
        fetchRecentSheetRows(2000, 'PRT'),
        fetchRecentSheetRows(2000, 'NOODLE'),
      ]);
      if (resPrt && Array.isArray(resPrt.rows)) {
        setCoffeeRows(resPrt.rows as unknown as SheetRow[]);
      }
      if (resNoodle && Array.isArray(resNoodle.rows)) {
        setNoodleRows(resNoodle.rows as unknown as SheetRow[]);
      }
    } catch {
      try {
        const [resPrt, resNoodle] = await Promise.all([
          fetch('/api/history?sheetName=PRT&limit=2000'),
          fetch('/api/history?sheetName=NOODLE&limit=2000'),
        ]);
        if (resPrt.ok && resNoodle.ok) {
          const dataPrt = await resPrt.json();
          const dataNoodle = await resNoodle.json();
          if (dataPrt.ok && Array.isArray(dataPrt.rows)) setCoffeeRows(dataPrt.rows);
          if (dataNoodle.ok && Array.isArray(dataNoodle.rows)) setNoodleRows(dataNoodle.rows);
          return;
        }
      } catch {
        // ignore
      }
      setCoffeeRows(getCachedHistoryRows('PRT', 2000) as unknown as SheetRow[]);
      setNoodleRows(getCachedHistoryRows('NOODLE', 2000) as unknown as SheetRow[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ESC key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewImage) setPreviewImage(null);
        else if (crossStoreMatchItem) setCrossStoreMatchItem(null);
        else if (selectedProductModal) setSelectedProductModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewImage, crossStoreMatchItem, selectedProductModal]);

  // Build unified enriched product list
  const allProducts: SearchableProduct[] = useMemo(() => {
    const list: SearchableProduct[] = [];

    const enrichedCoffee = calculateMonthlyFrequencies(predictMissingPromoPeriods(coffeeRows));
    const enrichedNoodle = calculateMonthlyFrequencies(predictMissingPromoPeriods(noodleRows));

    let cIdx = 0;
    for (const r of enrichedCoffee) {
      cIdx++;
      const retail = parseFloat(r.retailPrice) || null;
      const pro = parseFloat(r.proPrice) || null;
      const disc = calculateDiscount(retail, pro);
      const unit = calculatePricePerSachet(pro, Number(r.packSize) || 1);
      list.push({
        ...r,
        id: `coffee-${cIdx}`,
        period: formatPeriodDisplay(r.period),
        category: 'coffee',
        subCategory: 'กาแฟซอง',
        discAmount: disc.amount || 0,
        discPercent: disc.percent || 0,
        unitPrice: unit,
        freqMonth: Number(r.freqMonth) || 1,
        isPredictedPeriod: !!r.isPredictedPeriod,
      });
    }

    let nIdx = 0;
    for (const r of enrichedNoodle) {
      nIdx++;
      const retail = parseFloat(r.retailPrice) || null;
      const pro = parseFloat(r.proPrice) || null;
      const disc = calculateDiscount(retail, pro);
      const unit = calculatePricePerSachet(pro, Number(r.packSize) || 1);
      const subCat = r.subCategory || classifyNoodleSubCategory(r.brand, r.itemName, r.machanic);
      list.push({
        ...r,
        id: `noodle-${nIdx}`,
        period: formatPeriodDisplay(r.period),
        category: 'noodle',
        subCategory: subCat,
        discAmount: disc.amount || 0,
        discPercent: disc.percent || 0,
        unitPrice: unit,
        freqMonth: Number(r.freqMonth) || 1,
        isPredictedPeriod: !!r.isPredictedPeriod,
      });
    }

    return list;
  }, [coffeeRows, noodleRows]);

  // Top 10 popular brands quick-select pills
  const popularBrands = useMemo(() => {
    const counts: Record<string, number> = {};
    allProducts.forEach((p) => {
      const b = (p.brand || '').trim();
      if (b) counts[b] = (counts[b] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));
  }, [allProducts]);

  // All matches BEFORE store filter (used for accurate per-store counts)
  const queryMatchedBeforeStore = useMemo(() => {
    return searchProducts(allProducts, searchInput, {
      category: selectedCategory,
      store: 'all',
      sortBy,
    });
  }, [allProducts, searchInput, selectedCategory, sortBy]);

  // Store counts for current search query & category
  const queryStoreCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'CJ More': 0,
      'Mini BigC': 0,
      'Lotus Go Fresh': 0,
      Tops: 0,
    };
    queryMatchedBeforeStore.forEach((p) => {
      const s = (p.store || '').toLowerCase();
      if (s.includes('cj')) counts['CJ More']++;
      else if (s.includes('bigc') || s.includes('บิ๊กซี')) counts['Mini BigC']++;
      else if (s.includes('lotus') || s.includes('โลตัส')) counts['Lotus Go Fresh']++;
      else if (s.includes('top') || s.includes('ท็อป')) counts['Tops']++;
    });
    return counts;
  }, [queryMatchedBeforeStore]);

  // Active store pills (always include "ทุกห้าง", plus stores with count > 0 or currently selected)
  const storePills = useMemo(() => {
    const baseStores = [
      { key: 'CJ More', label: 'CJ More', count: queryStoreCounts['CJ More'] },
      { key: 'Mini BigC', label: 'Mini BigC', count: queryStoreCounts['Mini BigC'] },
      { key: 'Lotus Go Fresh', label: "Lotus's", count: queryStoreCounts['Lotus Go Fresh'] },
      { key: 'Tops', label: 'Tops', count: queryStoreCounts['Tops'] },
    ];
    return [
      { key: 'all', label: 'ทุกห้าง', count: queryMatchedBeforeStore.length },
      ...baseStores.filter((st) => st.count > 0 || selectedStore === st.key),
    ];
  }, [queryMatchedBeforeStore.length, queryStoreCounts, selectedStore]);

  // Final filtered & sorted results
  const searchResults = useMemo(() => {
    return searchProducts(allProducts, searchInput, {
      store: selectedStore,
      category: selectedCategory,
      sortBy,
    });
  }, [allProducts, searchInput, selectedStore, selectedCategory, sortBy]);

  // Reset pagination when search/filters change
  useEffect(() => {
    setShowAllResults(false);
  }, [searchInput, selectedStore, selectedCategory, sortBy]);

  // Summary stats of current results (used strictly for range & max discount — never averages)
  const summary = useMemo(() => buildSearchSummary(searchResults), [searchResults]);

  const INITIAL_VISIBLE = 60;
  const visibleResults = showAllResults
    ? searchResults
    : searchResults.slice(0, INITIAL_VISIBLE);

  const hasActiveFilters =
    searchInput.trim().length > 0 || selectedStore !== 'all' || selectedCategory !== 'all';

  const handleResetFilters = () => {
    setSearchInput('');
    setSelectedStore('all');
    setSelectedCategory('all');
    setShowAllResults(false);
  };

  const handleQuickSelect = (keyword: string) => {
    setSearchInput(keyword);
    setSelectedStore('all');
    setSelectedCategory('all');
    setShowAllResults(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchInputRef.current?.blur();
  };

  const handleExportCSV = () => {
    if (searchResults.length === 0) return;
    const headers = [
      'วันที่',
      'ห้าง',
      'หมวดหมู่',
      'หมวดหมู่ย่อย',
      'แบรนด์',
      'ชื่อสินค้า',
      'รูปแบบ/สี',
      'ขนาดแพ็ค',
      'โปรโมชั่น',
      'กลไกโปรโมชั่น',
      'ระยะเวลาโปรโมชั่น',
      'ราคาปกติ',
      'ราคาโปรโมชั่น',
      'ส่วนลด(บาท)',
      'ส่วนลด(%)',
      'ราคาต่อหน่วย',
      'ช่องทาง',
      'ลิงก์รูปภาพ',
    ];
    const rows = searchResults.map((r) => [
      `"${r.date || ''}"`,
      `"${r.store || ''}"`,
      `"${r.category === 'coffee' ? 'กาแฟซอง' : 'บะหมี่/โจ๊ก/ข้าวต้ม'}"`,
      `"${r.subCategory || ''}"`,
      `"${r.brand || ''}"`,
      `"${(r.itemName || '').replace(/"/g, '""')}"`,
      `"${r.color || ''}"`,
      r.packSize || '',
      `"${(r.promotion || '').replace(/"/g, '""')}"`,
      `"${(r.machanic || '').replace(/"/g, '""')}"`,
      `"${(r.period || '').replace(/"/g, '""')}"`,
      r.retailPrice || '',
      r.proPrice || '',
      r.discAmount || 0,
      r.discPercent || 0,
      r.unitPrice ?? '',
      `"${r.channel || ''}"`,
      `"${r.imageUrl || ''}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (searchInput.trim() || 'all_products').replace(/[^a-zA-Z0-9ก-๙_-]/g, '_');
    link.setAttribute('href', url);
    link.setAttribute('download', `promo_search_${safeName}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Header />

      <div className="flex-1 bg-[#f8fafc] text-slate-800 font-sans">
        <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 sm:pb-16 space-y-5">
          {/* CALM LIGHT SEARCH HEADER */}
          <section className="space-y-3.5">
            {/* Compact Top Title & Utility Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  ค้นหาสินค้า
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-white border border-slate-200/80 text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {allProducts.length.toLocaleString()} รายการ
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-600 hover:text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin text-[#0f2b5c]' : ''}`}
                  />
                  <span>{loading ? 'กำลังอัปเดต...' : 'อัปเดตข้อมูล'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={searchResults.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-600 hover:text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Clean Prominent White Search Input */}
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2 bg-white rounded-2xl p-1.5 pl-4 border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] focus-within:border-[#0f2b5c] focus-within:ring-2 focus-within:ring-[#0f2b5c]/10 transition-all"
            >
              <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="พิมพ์ชื่อแบรนด์ ชื่อสินค้า รสชาติ หรือห้าง เช่น มาม่า, เนสกาแฟ, ต้มยำกุ้ง..."
                aria-label="ค้นหาสินค้า"
                className="flex-1 min-w-0 py-2 sm:py-2.5 bg-transparent text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 font-medium focus:outline-none"
                autoFocus
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    searchInputRef.current?.focus();
                  }}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                  title="ล้างคำค้นหา"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-[#0f2b5c] hover:bg-[#163a75] active:bg-[#0a2342] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
              >
                ค้นหา
              </button>
            </form>

            {/* Single Sleek Horizontal Scrollable Popular Brand Pills */}
            {popularBrands.length > 0 && (
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                role="group"
                aria-label="เลือกแบรนด์ยอดนิยม"
              >
                {popularBrands.map((brand) => {
                  const isActive =
                    searchInput.trim().toLowerCase() === brand.name.toLowerCase();
                  return (
                    <button
                      key={brand.name}
                      type="button"
                      onClick={() => handleQuickSelect(isActive ? '' : brand.name)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                        isActive
                          ? 'bg-[#0f2b5c] text-white border-[#0f2b5c] shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/80'
                      }`}
                    >
                      <span>{brand.name}</span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          isActive ? 'text-white/75' : 'text-slate-400'
                        }`}
                      >
                        {brand.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* FILTER TOOLBAR & CONTEXTUAL 1-LINE SUMMARY */}
          <section className="space-y-2.5">
            <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Store Pills + Category Segmented Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Store Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {storePills.map((st) => {
                    const isActive = selectedStore === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setSelectedStore(st.key)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
                          isActive
                            ? 'bg-[#0f2b5c] text-white border-[#0f2b5c]'
                            : 'bg-slate-50/90 hover:bg-slate-100 text-slate-700 border-slate-200/70'
                        }`}
                      >
                        <span>{st.label}</span>
                        <span
                          className={`text-[11px] tabular-nums ${
                            isActive ? 'text-white/75' : 'text-slate-400'
                          }`}
                        >
                          {st.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden sm:block w-px h-5 bg-slate-200/80 mx-0.5" aria-hidden="true" />

                {/* Category Segmented Pills */}
                <div
                  role="tablist"
                  aria-label="กรองตามหมวดหมู่"
                  className="inline-flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/60"
                >
                  {[
                    { key: 'all', label: 'ทั้งหมด' },
                    { key: 'coffee', label: 'กาแฟ' },
                    { key: 'noodle', label: 'บะหมี่/โจ๊ก' },
                  ].map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      role="tab"
                      aria-selected={selectedCategory === cat.key}
                      onClick={() => setSelectedCategory(cat.key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        selectedCategory === cat.key
                          ? 'bg-white text-[#0f2b5c] font-semibold shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Right: Sort Select + List/Grid Toggle */}
              <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
                    aria-label="จัดเรียงผลลัพธ์"
                    className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="relevance">ตรงคำค้นหามากสุด</option>
                    <option value="proPriceAsc">ราคาโปรต่ำสุด</option>
                    <option value="discountDesc">ลดสูงสุด</option>
                    <option value="latest">ล่าสุด</option>
                  </select>
                </div>

                <div
                  role="group"
                  aria-label="รูปแบบการแสดงผล"
                  className="inline-flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/60"
                >
                  <button
                    type="button"
                    onClick={() => setViewLayout('list')}
                    aria-pressed={viewLayout === 'list'}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewLayout === 'list'
                        ? 'bg-white text-[#0f2b5c] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="มุมมองรายการ"
                    aria-label="มุมมองรายการ"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout('grid')}
                    aria-pressed={viewLayout === 'grid'}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewLayout === 'grid'
                        ? 'bg-white text-[#0f2b5c] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="มุมมองการ์ด"
                    aria-label="มุมมองการ์ด"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Subtle 1-Line Contextual Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  พบ{' '}
                  <strong className="font-semibold text-slate-800 tabular-nums">
                    {searchResults.length.toLocaleString()}
                  </strong>{' '}
                  รายการ
                </span>

                {searchResults.length > 0 &&
                  summary.minProPrice !== null &&
                  summary.maxProPrice !== null && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        ช่วงราคา{' '}
                        <span className="font-medium text-slate-700 tabular-nums">
                          {summary.minProPrice === summary.maxProPrice
                            ? `฿${summary.minProPrice}`
                            : `฿${summary.minProPrice} – ฿${summary.maxProPrice}`}
                        </span>
                      </span>
                    </>
                  )}

                {searchResults.length > 0 &&
                  summary.maxDiscountItem &&
                  summary.maxDiscountItem.discPercent > 0 && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        ลดสูงสุด{' '}
                        <span className="font-medium text-rose-600 tabular-nums">
                          -{summary.maxDiscountItem.discPercent}%
                        </span>
                      </span>
                    </>
                  )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-medium text-[#0f2b5c] hover:underline cursor-pointer"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          </section>

          {/* RESULTS LIST / GRID */}
          {searchResults.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 sm:p-12 border border-slate-200/80 text-center space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  {searchInput.trim()
                    ? `ไม่พบสินค้าที่ตรงกับ "${searchInput.trim()}"`
                    : 'ไม่พบสินค้าตามเงื่อนไขที่เลือก'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  ลองค้นหาด้วยชื่อแบรนด์สั้นๆ เช่น มาม่า, เนสกาแฟ หรือปรับตัวกรองห้างและหมวดหมู่
                </p>
              </div>
              <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 rounded-xl bg-[#0f2b5c] hover:bg-[#163a75] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    ล้างตัวกรองทั้งหมด
                  </button>
                )}
                {searchInput.trim().toLowerCase() !== 'มาม่า' && (
                  <button
                    type="button"
                    onClick={() => handleQuickSelect('มาม่า')}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer transition-colors"
                  >
                    ลองค้นหา &quot;มาม่า&quot;
                  </button>
                )}
              </div>
            </div>
          ) : viewLayout === 'list' ? (
            <div className="space-y-2.5">
              {visibleResults.map((item, idx) => (
                <SearchResultCard
                  key={item.id}
                  item={item}
                  index={idx}
                  viewMode="list"
                  query={searchInput}
                  onPreviewImage={(url, title) =>
                    setPreviewImage({ url, title, store: item.store })
                  }
                  onShowPriceHistory={(product) => setSelectedProductModal(product)}
                  onCompareCrossStore={(product) => setCrossStoreMatchItem(product)}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleResults.map((item, idx) => (
                <SearchResultCard
                  key={item.id}
                  item={item}
                  index={idx}
                  viewMode="grid"
                  query={searchInput}
                  onPreviewImage={(url, title) =>
                    setPreviewImage({ url, title, store: item.store })
                  }
                  onShowPriceHistory={(product) => setSelectedProductModal(product)}
                  onCompareCrossStore={(product) => setCrossStoreMatchItem(product)}
                />
              ))}
            </div>
          )}

          {/* Load More / Show All Button if Truncated */}
          {!showAllResults && searchResults.length > INITIAL_VISIBLE && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setShowAllResults(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-[#0f2b5c]/40 text-slate-700 hover:text-[#0f2b5c] text-xs sm:text-sm font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer"
              >
                <span>
                  แสดงเพิ่มเติม (ทั้งหมด {searchResults.length.toLocaleString()} รายการ · ซ่อนอยู่{' '}
                  {(searchResults.length - INITIAL_VISIBLE).toLocaleString()} รายการ)
                </span>
              </button>
            </div>
          )}
        </main>
      </div>

      {/* PRODUCT DETAIL & PRICE HISTORY MODAL */}
      {selectedProductModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedProductModal(null)}
        >
          <div
            className="bg-white rounded-3xl overflow-hidden max-w-2xl w-full shadow-2xl border border-slate-200/80 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <StoreLogo store={selectedProductModal.store} className="w-4 h-4 shrink-0" />
                  <span>{selectedProductModal.store}</span>
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[#0f2b5c]">
                  {selectedProductModal.brand}
                </span>
                {selectedProductModal.subCategory && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500">{selectedProductModal.subCategory}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductModal(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                {selectedProductModal.imageUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      const it = selectedProductModal;
                      setSelectedProductModal(null);
                      setPreviewImage({
                        url: it.imageUrl || '',
                        title: `${it.brand} - ${it.itemName}`,
                        store: it.store,
                      });
                    }}
                    className="w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200/80 overflow-hidden shrink-0 group relative cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getGoogleDriveThumbUrl(selectedProductModal.imageUrl, 'w600')}
                      alt={selectedProductModal.itemName}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-medium gap-1 transition-opacity">
                      <ZoomIn className="w-4 h-4" />
                      <span>ขยาย</span>
                    </div>
                  </button>
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0 text-slate-300">
                    <ImageIcon className="w-7 h-7" />
                  </div>
                )}

                <div className="flex-1 text-center sm:text-left space-y-2">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {selectedProductModal.itemName}
                  </h3>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    {selectedProductModal.discPercent > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200/80">
                        ลด {selectedProductModal.discPercent}%
                      </span>
                    )}
                    {selectedProductModal.discAmount > 0 && (
                      <span className="text-xs text-slate-500">
                        ประหยัด ฿{selectedProductModal.discAmount}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    ราคาโปรโมชั่น
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">
                      ฿{selectedProductModal.proPrice}
                    </span>
                    {selectedProductModal.retailPrice &&
                      parseFloat(selectedProductModal.retailPrice) >
                        parseFloat(selectedProductModal.proPrice || '0') && (
                        <span className="text-xs text-slate-400 line-through tabular-nums">
                          ฿{selectedProductModal.retailPrice}
                        </span>
                      )}
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-1">
                    ขนาดแพ็ค: {selectedProductModal.packSize || 1} ชิ้น/ซอง
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    ราคาต่อหน่วย
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-2xl font-bold text-[#0f2b5c] tabular-nums">
                      ฿
                      {selectedProductModal.unitPrice
                        ? selectedProductModal.unitPrice.toFixed(2)
                        : selectedProductModal.proPrice}
                    </span>
                    <span className="text-xs text-slate-500">
                      /{selectedProductModal.category === 'coffee' ? 'ซอง' : 'หน่วย'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-1 truncate">
                    ช่วงโปร: {selectedProductModal.period || '-'}
                  </span>
                </div>
              </div>

              {/* Price History Chart */}
              <PriceHistoryCard item={selectedProductModal} allItems={allProducts} />

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const it = selectedProductModal;
                    setSelectedProductModal(null);
                    setCrossStoreMatchItem(it);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#0f2b5c] hover:bg-[#163a75] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>เทียบราคาห้างอื่น</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CROSS-STORE MATCH MODAL */}
      {crossStoreMatchItem && (
        <CrossStoreMatchModal
          item={crossStoreMatchItem}
          rawList={allProducts}
          onClose={() => setCrossStoreMatchItem(null)}
          onPreviewImage={(img) => setPreviewImage(img)}
        />
      )}

      {/* IMAGE PREVIEW LIGHTBOX MODAL */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-950 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 flex items-center justify-between border-b border-slate-800 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Store className="w-4 h-4 text-sky-400 shrink-0" />
                {previewImage.store && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white/10 shrink-0">
                    {previewImage.store}
                  </span>
                )}
                <span className="text-sm font-semibold truncate">{previewImage.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                aria-label="ปิดรูปภาพ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[80vh] overflow-auto bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getGoogleDriveThumbUrl(previewImage.url, 'w1200')}
                alt={previewImage.title}
                className="max-w-full max-h-[72vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
