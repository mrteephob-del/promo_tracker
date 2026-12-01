'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Header from '@/components/Header';
import StoreLogo from '@/components/StoreLogo';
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
  Tag,
  Calendar,
  Flame,
  DollarSign,
  Layers,
  Swords,
  History,
  ZoomIn,
  Image as ImageIcon,
  LayoutGrid,
  List,
  ArrowUpDown,
  Sparkles,
  Package,
  Clock,
  SlidersHorizontal,
  TrendingDown,
  CheckCircle2,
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

function getStoreBadgeColor(store: string): string {
  const s = (store || '').toLowerCase();
  if (s.includes('cj')) return 'bg-orange-500 text-white';
  if (s.includes('bigc') || s.includes('บิ๊กซี')) return 'bg-emerald-600 text-white';
  if (s.includes('lotus') || s.includes('โลตัส')) return 'bg-sky-600 text-white';
  if (s.includes('top') || s.includes('ท็อป')) return 'bg-rose-600 text-white';
  return 'bg-slate-700 text-white';
}

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim() || !text) return <>{text}</>;
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 1)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return <>{text}</>;

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        tokens.some((t) => new RegExp(`^${t}$`, 'i').test(part)) ? (
          <mark
            key={idx}
            className="bg-amber-200/90 text-slate-950 font-black px-0.5 rounded-sm"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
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
  const resultsTopRef = useRef<HTMLDivElement>(null);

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

  // Top Brands Quick Selector (with item counts)
  const popularBrands = useMemo(() => {
    const counts: Record<string, number> = {};
    allProducts.forEach((p) => {
      const b = (p.brand || '').trim();
      if (b) counts[b] = (counts[b] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([name, count]) => ({ name, count }));
  }, [allProducts]);

  // All matches BEFORE store filter (used to display per-store result badges accurately)
  const queryMatchedBeforeStore = useMemo(() => {
    return searchProducts(allProducts, searchInput, {
      category: selectedCategory,
      store: 'all',
      sortBy,
    });
  }, [allProducts, searchInput, selectedCategory, sortBy]);

  // Store counts for current search query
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

  // Summary stats of current results
  const summary = useMemo(() => buildSearchSummary(searchResults), [searchResults]);

  const INITIAL_VISIBLE = 60;
  const visibleResults = showAllResults
    ? searchResults
    : searchResults.slice(0, INITIAL_VISIBLE);

  const handleQuickSelect = (keyword: string) => {
    setSearchInput(keyword);
    setSelectedStore('all');
    setSelectedCategory('all');
    setShowAllResults(false);
    setTimeout(() => {
      resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  };

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-800 pb-28 sm:pb-20 font-sans">
      <Header />

      <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* HERO SEARCH PANEL */}
        <section className="bg-gradient-to-br from-[#071d3a] via-[#0f2b5c] to-[#0284c7] rounded-3xl p-5 sm:p-8 text-white shadow-xl border border-sky-400/30 relative overflow-hidden">
          <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-sky-400/10 blur-3xl pointer-events-none" />
          <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-5">
            {/* Title Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-300/30 text-[11px] font-bold text-sky-200 mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>ค้นหาสินค้าและรายละเอียดโปรโมชั่นครบทุกห้าง</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                    {allProducts.length.toLocaleString()} รายการในฐานข้อมูล
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  ระบบค้นหาสินค้า (Product Search)
                </h1>
                <p className="text-xs sm:text-sm text-sky-100/90 mt-1">
                  พิมพ์ชื่อแบรนด์ เช่น <strong className="text-amber-300">&quot;มาม่า&quot;</strong>,{' '}
                  <strong className="text-amber-300">&quot;เนสกาแฟ&quot;</strong> หรือชื่อรสชาติ ระบบจะแสดงรายการสินค้าทั้งหมดพร้อมราคา ส่วนลด ห้างที่จัดโปร และรายละเอียดครบทันที
                </p>
              </div>

              <button
                type="button"
                onClick={fetchData}
                disabled={loading}
                className="self-start sm:self-center inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-sky-300/30 text-xs font-bold text-white transition-all cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-300' : 'text-sky-200'}`} />
                <span>{loading ? 'กำลังอัปเดต...' : 'อัปเดตข้อมูลล่าสุด'}</span>
              </button>
            </div>

            {/* Big Prominent Search Form */}
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="พิมพ์ชื่อแบรนด์ ชื่อสินค้า รสชาติ หรือห้าง เช่น มาม่า, เนสกาแฟ, ต้มยำกุ้ง, โจ๊ก, ซื้อ 1 แถม 1..."
                  className="w-full pl-12 pr-11 py-3.5 sm:py-4 rounded-2xl bg-white text-slate-900 placeholder-slate-400 text-sm sm:text-base font-bold shadow-lg border-2 border-transparent focus:border-amber-400 focus:outline-none transition-all"
                  autoFocus
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="ล้างคำค้นหา"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="px-6 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm sm:text-base shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 shrink-0"
              >
                <Search className="w-4 h-4 stroke-[2.5]" />
                <span>ค้นหาสินค้า</span>
              </button>
            </form>

            {/* Quick Brand Selection Pills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
                <span>⚡ กดเลือกแบรนด์ด่วน (แสดงสินค้าทั้งหมดของแบรนด์นั้นทันที):</span>
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setSelectedStore('all');
                      setSelectedCategory('all');
                    }}
                    className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
                  >
                    แสดงสินค้าทั้งหมด ({allProducts.length})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {popularBrands.map((brand) => {
                  const isActive =
                    searchInput.trim().toLowerCase() === brand.name.toLowerCase();
                  return (
                    <button
                      key={brand.name}
                      type="button"
                      onClick={() => handleQuickSelect(isActive ? '' : brand.name)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                        isActive
                          ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-200'
                          : 'bg-white/12 hover:bg-white/22 text-white border border-sky-300/25'
                      }`}
                    >
                      <span>{brand.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                          isActive
                            ? 'bg-slate-950/15 text-slate-950 font-black'
                            : 'bg-sky-950/50 text-sky-200'
                        }`}
                      >
                        {brand.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Popular Keyword Hints */}
              <div className="flex items-center flex-wrap gap-1.5 pt-0.5 text-[11px]">
                <span className="text-sky-200/80 font-semibold">คำค้นหายอดนิยม:</span>
                {['ต้มยำกุ้ง', 'หมูสับ', 'โจ๊ก', 'ข้าวต้ม', 'กาแฟ', 'ซื้อ 1 แถม 1', 'แพ็ค 10'].map(
                  (kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => handleQuickSelect(kw)}
                      className="px-2.5 py-0.5 rounded-full bg-sky-950/40 hover:bg-sky-900/70 text-sky-100 border border-sky-400/25 font-medium transition-colors cursor-pointer"
                    >
                      #{kw}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SEARCH RESULTS ANCHOR & SUMMARY CARDS */}
        <div ref={resultsTopRef} className="scroll-mt-20 space-y-4">
          {/* Active Query Banner + Export */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-10 h-10 rounded-xl bg-[#0f2b5c] text-white flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2 flex-wrap">
                  {searchInput.trim() ? (
                    <>
                      <span>ผลการค้นหาสำหรับ</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-950 border border-amber-300">
                        &quot;{searchInput.trim()}&quot;
                      </span>
                    </>
                  ) : (
                    <span>รายการสินค้าโปรโมชั่นทั้งหมดในระบบ</span>
                  )}
                  <span className="text-xs sm:text-sm font-black px-2.5 py-0.5 rounded-full bg-[#0f2b5c] text-white">
                    พบ {searchResults.length.toLocaleString()} รายการ
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  แสดงข้อมูลครบทุกรายการ ทั้งราคาโปรโมชั่น ราคาปกติ ส่วนลด ราคาต่อหน่วย ห้างที่จัดโปร กลไกโปรโมชั่น และระยะเวลา
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {searchResults.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export รายการนี้ ({searchResults.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Search Insight KPI Cards */}
          {searchResults.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* KPI 1: Count & Stores */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>จำนวนที่พบ</span>
                  <Layers className="w-4 h-4 text-[#0f2b5c]" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900">
                    {summary.total.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-400">รายการ</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">
                  พบใน <strong className="text-[#0f2b5c]">{summary.uniqueStoresCount} ห้าง</strong> · ส่วนลดเฉลี่ย{' '}
                  <strong className="text-rose-600">-{summary.avgDiscount}%</strong>
                </p>
              </div>

              {/* KPI 2: Cheapest Unit Price */}
              <button
                type="button"
                onClick={() =>
                  summary.minUnitPriceItem && setSelectedProductModal(summary.minUnitPriceItem)
                }
                className="bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-emerald-400 shadow-2xs text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
                  <span className="flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>ราคาต่อหน่วยถูกสุด</span>
                  </span>
                  {summary.minUnitPriceItem && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {summary.minUnitPriceItem.store}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-black text-emerald-600">
                    {summary.minUnitPriceItem?.unitPrice
                      ? `฿${summary.minUnitPriceItem.unitPrice.toFixed(2)}`
                      : '-'}
                  </span>
                  <span className="text-xs font-bold text-slate-400">/หน่วย</span>
                </div>
                <p className="text-[11px] text-slate-500 group-hover:text-emerald-700 mt-1 truncate font-semibold">
                  {summary.minUnitPriceItem
                    ? summary.minUnitPriceItem.itemName
                    : 'ไม่มีข้อมูลราคาต่อหน่วย'}
                </p>
              </button>

              {/* KPI 3: Deepest Discount */}
              <button
                type="button"
                onClick={() =>
                  summary.maxDiscountItem && setSelectedProductModal(summary.maxDiscountItem)
                }
                className="bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-rose-400 shadow-2xs text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs font-bold text-rose-600">
                  <span className="flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>ลดแรงที่สุด</span>
                  </span>
                  {summary.maxDiscountItem && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                      {summary.maxDiscountItem.store}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-rose-600">
                    {summary.maxDiscountItem ? `-${summary.maxDiscountItem.discPercent}%` : '-'}
                  </span>
                  {summary.maxDiscountItem && summary.maxDiscountItem.discAmount > 0 && (
                    <span className="text-xs font-bold text-slate-400">
                      (ประหยัด ฿{summary.maxDiscountItem.discAmount})
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 group-hover:text-rose-600 mt-1 truncate font-semibold">
                  {summary.maxDiscountItem
                    ? summary.maxDiscountItem.itemName
                    : 'ไม่มีข้อมูลส่วนลด'}
                </p>
              </button>

              {/* KPI 4: Price Range */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>ช่วงราคาโปรโมชั่น</span>
                  <TrendingDown className="w-4 h-4 text-amber-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-xl sm:text-2xl font-black text-slate-900">
                    {summary.minProPrice !== null && summary.maxProPrice !== null
                      ? summary.minProPrice === summary.maxProPrice
                        ? `฿${summary.minProPrice}`
                        : `฿${summary.minProPrice} - ฿${summary.maxProPrice}`
                      : '-'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">
                  ราคาเฉลี่ยต่อหน่วย:{' '}
                  <strong className="text-amber-700">
                    {summary.avgUnitPrice ? `฿${summary.avgUnitPrice.toFixed(2)}` : '-'}
                  </strong>
                </p>
              </div>
            </div>
          )}

          {/* FILTER, SORT & VIEW BAR */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Store & Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-700" />
                <span>ห้าง:</span>
              </span>

              {[
                { key: 'all', label: 'ทุกห้าง', count: queryMatchedBeforeStore.length },
                { key: 'CJ More', label: 'CJ More', count: queryStoreCounts['CJ More'] },
                { key: 'Mini BigC', label: 'Mini BigC', count: queryStoreCounts['Mini BigC'] },
                {
                  key: 'Lotus Go Fresh',
                  label: "Lotus's",
                  count: queryStoreCounts['Lotus Go Fresh'],
                },
                { key: 'Tops', label: 'Tops', count: queryStoreCounts['Tops'] },
              ].map((st) => {
                const isActive = selectedStore === st.key;
                const isEmpty = st.key !== 'all' && st.count === 0;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedStore(st.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#0f2b5c] text-white shadow-xs'
                        : isEmpty
                        ? 'bg-slate-50 text-slate-300 border border-slate-100 hover:bg-slate-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{st.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isActive
                          ? 'bg-sky-400/30 text-sky-100'
                          : isEmpty
                          ? 'bg-slate-100 text-slate-300'
                          : 'bg-white text-slate-600'
                      }`}
                    >
                      {st.count}
                    </span>
                  </button>
                );
              })}

              <span className="hidden sm:inline text-slate-300 mx-1">|</span>

              {/* Category quick toggle */}
              <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1">
                {[
                  { key: 'all', label: 'ทุกหมวด' },
                  { key: 'coffee', label: '☕ กาแฟ' },
                  { key: 'noodle', label: '🍜 บะหมี่/โจ๊ก' },
                ].map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setSelectedCategory(cat.key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      selectedCategory === cat.key
                        ? 'bg-white text-[#0f2b5c] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sort + Layout Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
                  className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="relevance">เรียง: ตรงคำค้นหามากสุด</option>
                  <option value="unitPriceAsc">ราคาต่อหน่วย: ถูก → แพง</option>
                  <option value="proPriceAsc">ราคาโปรโมชั่น: ถูก → แพง</option>
                  <option value="discountDesc">ส่วนลด % สูงสุด</option>
                  <option value="latest">วันที่บันทึกล่าสุด</option>
                </select>
              </div>

              <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setViewLayout('list')}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                    viewLayout === 'list'
                      ? 'bg-[#0f2b5c] text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="มุมมองรายการละเอียด"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewLayout('grid')}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                    viewLayout === 'grid'
                      ? 'bg-[#0f2b5c] text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="มุมมองการ์ด"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* RESULTS LIST / GRID */}
          {searchResults.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 border border-slate-200/90 text-center space-y-4 shadow-2xs">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-slate-800">
                  ไม่พบสินค้าที่ตรงกับ &quot;{searchInput}&quot;
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  ลองค้นหาด้วยชื่อแบรนด์สั้นๆ เช่น &quot;มาม่า&quot;, &quot;เนสกาแฟ&quot;, &quot;ไวไว&quot;, &quot;ยำยำ&quot; หรือล้างตัวกรองห้างและหมวดหมู่
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSelectedStore('all');
                    setSelectedCategory('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0f2b5c] hover:bg-blue-950 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  ล้างคำค้นหาและตัวกรองทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSelect('มาม่า')}
                  className="px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  ลองค้นหา &quot;มาม่า&quot;
                </button>
              </div>
            </div>
          ) : viewLayout === 'list' ? (
            /* DETAILED LIST VIEW (Default: full product info immediately visible per item) */
            <div className="space-y-3">
              {visibleResults.map((item, idx) => {
                const isCheapestInSearch =
                  summary.minUnitPriceItem &&
                  item.id === summary.minUnitPriceItem.id &&
                  searchResults.length > 1;
                const isMaxDiscInSearch =
                  summary.maxDiscountItem &&
                  item.id === summary.maxDiscountItem.id &&
                  item.discPercent > 0 &&
                  searchResults.length > 1;

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all shadow-2xs hover:shadow-md ${
                      isCheapestInSearch
                        ? 'border-emerald-300 ring-1 ring-emerald-100'
                        : 'border-slate-200/90 hover:border-sky-300'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center">
                      {/* Left: Index + Product Image */}
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 text-xs font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>

                        {item.imageUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: item.imageUrl || '',
                                title: `${item.brand} - ${item.itemName}`,
                                store: item.store,
                              })
                            }
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 relative group cursor-pointer shadow-2xs"
                            title="คลิกเพื่อขยายรูปภาพ"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getGoogleDriveThumbUrl(item.imageUrl, 'w400')}
                              alt={item.itemName}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                              <ZoomIn className="w-5 h-5" />
                            </div>
                          </button>
                        ) : (
                          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center shrink-0 text-slate-400">
                            <ImageIcon className="w-6 h-6 opacity-40" />
                            <span className="text-[10px] mt-1">ไม่มีรูป</span>
                          </div>
                        )}
                      </div>

                      {/* Center: Complete Product Metadata */}
                      <div className="flex-1 min-w-0 space-y-2">
                        {/* Badges Row */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-black shadow-2xs ${getStoreBadgeColor(
                              item.store
                            )}`}
                          >
                            <StoreLogo store={item.store} className="w-3.5 h-3.5" />
                            <span>{item.store || 'ไม่ระบุห้าง'}</span>
                          </span>

                          <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-blue-50 text-[#0f2b5c] border border-blue-200">
                            <HighlightText text={item.brand || 'ไม่ระบุแบรนด์'} query={searchInput} />
                          </span>

                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600">
                            {item.category === 'coffee' ? '☕ กาแฟซอง' : `🍜 ${item.subCategory}`}
                          </span>

                          {item.color && (
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-50 text-slate-500 border border-slate-200">
                              รูปแบบ: {item.color}
                            </span>
                          )}

                          {isCheapestInSearch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>ถูกสุดต่อหน่วยในรายการค้นหา</span>
                            </span>
                          )}

                          {isMaxDiscInSearch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white">
                              <Flame className="w-3 h-3" />
                              <span>ลดแรงสุด</span>
                            </span>
                          )}
                        </div>

                        {/* Product Name */}
                        <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug">
                          <HighlightText text={item.itemName} query={searchInput} />
                        </h3>

                        {/* Full Promotion Details Strip */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Package className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              ขนาดแพ็ค:{' '}
                              <strong className="text-slate-900">
                                {item.packSize || 1} {item.category === 'coffee' ? 'ซอง' : 'ชิ้น/ซอง'}
                              </strong>
                            </span>
                          </span>

                          {(item.machanic || item.promotion) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200/80 font-bold">
                              <Tag className="w-3 h-3 text-amber-600 shrink-0" />
                              <span>
                                <HighlightText
                                  text={item.machanic || item.promotion}
                                  query={searchInput}
                                />
                              </span>
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-sky-600" />
                            <span>
                              ช่วงโปร:{' '}
                              <strong className="text-slate-800">{item.period || '-'}</strong>
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>บันทึก: {item.date || '-'}</span>
                          </span>

                          {item.channel && (
                            <span className="text-[11px] text-slate-400">
                              ช่องทาง: {item.channel}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Price Block + Action Buttons */}
                      <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end justify-between gap-3 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 md:pl-5 shrink-0 md:min-w-[235px]">
                        {/* Price Summary */}
                        <div className="flex items-center md:flex-col md:items-end justify-between gap-2">
                          <div className="flex items-baseline gap-2 flex-wrap md:justify-end">
                            <span className="text-2xl font-black text-slate-900 tracking-tight">
                              ฿{item.proPrice || '-'}
                            </span>
                            {item.retailPrice && parseFloat(item.retailPrice) > parseFloat(item.proPrice || '0') && (
                              <span className="text-xs text-slate-400 line-through font-semibold">
                                ฿{item.retailPrice}
                              </span>
                            )}
                            {item.discPercent > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-500 text-white shadow-2xs">
                                -{item.discPercent}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs">
                            <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200/80 font-black text-amber-800">
                              ฿{item.unitPrice ? item.unitPrice.toFixed(2) : item.proPrice}/
                              {item.category === 'coffee' ? 'ซอง' : 'หน่วย'}
                            </span>
                            {item.discAmount > 0 && (
                              <span className="text-[11px] font-bold text-rose-600">
                                ประหยัด ฿{item.discAmount}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedProductModal(item)}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors cursor-pointer"
                            title="ดูประวัติราคาและรายละเอียดเชิงลึก"
                          >
                            <History className="w-3.5 h-3.5 text-amber-600" />
                            <span>ประวัติราคา</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setCrossStoreMatchItem(item)}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#0f2b5c] hover:bg-blue-950 text-white text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                            title="เทียบราคาสินค้านี้กับห้างอื่นทันที"
                          >
                            <Swords className="w-3.5 h-3.5 text-amber-300" />
                            <span>เทียบห้างอื่น</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* GRID CARD VIEW */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visibleResults.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 shadow-2xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {/* Top Image & Store Badge */}
                    <div className="relative h-44 bg-slate-100 overflow-hidden group">
                      {item.imageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({
                              url: item.imageUrl || '',
                              title: `${item.brand} - ${item.itemName}`,
                              store: item.store,
                            })
                          }
                          className="w-full h-full cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getGoogleDriveThumbUrl(item.imageUrl, 'w600')}
                            alt={item.itemName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </button>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                          <ImageIcon className="w-8 h-8 opacity-40" />
                          <span className="text-xs mt-1">ไม่มีรูปภาพ</span>
                        </div>
                      )}

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-black shadow-sm ${getStoreBadgeColor(
                            item.store
                          )}`}
                        >
                          <StoreLogo store={item.store} className="w-3.5 h-3.5" />
                          <span>{item.store}</span>
                        </span>
                      </div>

                      {item.discPercent > 0 && (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500 text-white shadow-sm">
                          ลด {item.discPercent}%
                        </span>
                      )}
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-blue-50 text-[#0f2b5c] border border-blue-200">
                          <HighlightText text={item.brand} query={searchInput} />
                        </span>
                        <span className="text-[11px] text-slate-500 font-semibold">
                          {item.subCategory}
                        </span>
                      </div>

                      <h3 className="text-sm font-black text-slate-900 line-clamp-2 leading-snug min-h-[2.5rem]">
                        <HighlightText text={item.itemName} query={searchInput} />
                      </h3>

                      <div className="flex items-baseline justify-between pt-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-slate-900">
                            ฿{item.proPrice}
                          </span>
                          {item.retailPrice && parseFloat(item.retailPrice) > parseFloat(item.proPrice || '0') && (
                            <span className="text-xs text-slate-400 line-through">
                              ฿{item.retailPrice}
                            </span>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-black text-amber-800">
                          ฿{item.unitPrice ? item.unitPrice.toFixed(2) : item.proPrice}/หน่วย
                        </span>
                      </div>

                      <div className="space-y-1 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">ขนาดแพ็ค:</span>
                          <span className="font-bold text-slate-800">{item.packSize || 1} ชิ้น/ซอง</span>
                        </div>
                        {item.machanic && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400 shrink-0">เงื่อนไข:</span>
                            <span className="font-bold text-amber-800 truncate">{item.machanic}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 shrink-0">ช่วงโปร:</span>
                          <span className="font-semibold text-slate-700 truncate">
                            {item.period || '-'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-4 pb-4 pt-1 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(item)}
                      className="flex-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-amber-600" />
                      <span>ประวัติราคา</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCrossStoreMatchItem(item)}
                      className="flex-1 py-2 px-2 rounded-xl bg-[#0f2b5c] hover:bg-blue-950 text-white text-[11px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Swords className="w-3.5 h-3.5 text-amber-300" />
                      <span>เทียบห้าง</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Load All Button if truncated */}
          {!showAllResults && searchResults.length > INITIAL_VISIBLE && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setShowAllResults(true)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white hover:bg-slate-50 border-2 border-[#0f2b5c] text-[#0f2b5c] text-sm font-black shadow-xs transition-all cursor-pointer"
              >
                <span>
                  แสดงทั้งหมดครบทุก {searchResults.length.toLocaleString()} รายการ (ซ่อนอยู่{' '}
                  {(searchResults.length - INITIAL_VISIBLE).toLocaleString()} รายการ)
                </span>
              </button>
            </div>
          )}
        </div>
      </main>

      {/* PRODUCT DETAIL & PRICE HISTORY MODAL */}
      {selectedProductModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedProductModal(null)}
        >
          <div
            className="bg-white rounded-3xl overflow-hidden max-w-2xl w-full shadow-2xl border border-slate-200 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black shadow-2xs ${getStoreBadgeColor(
                    selectedProductModal.store
                  )}`}
                >
                  <StoreLogo store={selectedProductModal.store} className="w-4 h-4" />
                  <span>{selectedProductModal.store}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-slate-100 text-slate-800">
                  {selectedProductModal.brand}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {selectedProductModal.subCategory}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductModal(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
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
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 group relative cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getGoogleDriveThumbUrl(selectedProductModal.imageUrl, 'w600')}
                      alt={selectedProductModal.itemName}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-bold gap-1">
                      <ZoomIn className="w-4 h-4" />
                      <span>ขยาย</span>
                    </div>
                  </button>
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                    <ImageIcon className="w-8 h-8 opacity-40" />
                  </div>
                )}

                <div className="flex-1 text-center sm:text-left space-y-2">
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    {selectedProductModal.itemName}
                  </h3>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    {selectedProductModal.discPercent > 0 && (
                      <span className="px-2.5 py-1 rounded-full text-xs font-black bg-rose-500 text-white">
                        ลด {selectedProductModal.discPercent}%
                      </span>
                    )}
                    {selectedProductModal.discAmount > 0 && (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        ประหยัด ฿{selectedProductModal.discAmount}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">
                    ราคาโปรโมชั่น
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-2xl font-black text-slate-900">
                      ฿{selectedProductModal.proPrice}
                    </span>
                    {selectedProductModal.retailPrice && (
                      <span className="text-xs text-slate-400 line-through">
                        ฿{selectedProductModal.retailPrice}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium block mt-1">
                    ขนาดแพ็ค: {selectedProductModal.packSize} ชิ้น/ซอง
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-50/80 to-orange-50/50 border border-amber-200/80">
                  <span className="text-[11px] font-bold text-amber-900/70 block uppercase">
                    ราคาเฉลี่ยต่อหน่วย
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-2xl font-black text-amber-700">
                      ฿
                      {selectedProductModal.unitPrice
                        ? selectedProductModal.unitPrice.toFixed(2)
                        : selectedProductModal.proPrice}
                    </span>
                    <span className="text-xs font-bold text-amber-800">
                      /{selectedProductModal.category === 'coffee' ? 'ซอง' : 'หน่วย'}
                    </span>
                  </div>
                  <span className="text-[11px] text-amber-900/80 font-medium block mt-1">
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
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0f2b5c] to-[#1a428a] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Swords className="w-4 h-4 text-amber-400" />
                  <span>ดูราคาห้างอื่นทันที (Cross-Store Radar)</span>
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
                <Store className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-white/10 shrink-0">
                  {previewImage.store}
                </span>
                <span className="text-sm font-bold truncate">{previewImage.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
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
    </div>
  );
}
