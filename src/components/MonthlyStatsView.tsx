'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  Image as ImageIcon,
  Calendar,
  Tag,
  History,
  Swords,
  Crown,
} from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';
import { MonthlyStatsItem, extractPromoMonth } from '@/lib/calc';

interface MonthlyStatsViewProps {
  monthlyStats: MonthlyStatsItem[];
  monthlyInsights: {
    peakMonth: MonthlyStatsItem | null;
    runnerUpMonth: MonthlyStatsItem | null;
    deepestDiscMonth: MonthlyStatsItem | null;
    maxCount: number;
    totalDated: number;
    undatedCount: number;
  };
  filteredList: any[];
  selectedMonth: number | null;
  setSelectedMonth: (month: number | null) => void;
  onSelectProduct: (item: any) => void;
  onCrossStoreCompare: (item: any) => void;
  onPreviewImage: (img: { url: string; title: string; store: string }) => void;
}

type StoreKey = 'cj' | 'bigc' | 'lotus' | 'tops' | 'other';

const STORE_META: {
  key: StoreKey;
  label: string;
  barBg: string;
  dotBg: string;
  cellLight: string;
  cellMid: string;
  cellStrong: string;
}[] = [
  {
    key: 'cj',
    label: 'CJ More',
    barBg: 'bg-orange-500',
    dotBg: 'bg-orange-500',
    cellLight: 'bg-orange-50 text-orange-800',
    cellMid: 'bg-orange-200/80 text-orange-950',
    cellStrong: 'bg-orange-500 text-white',
  },
  {
    key: 'bigc',
    label: 'Mini BigC',
    barBg: 'bg-emerald-500',
    dotBg: 'bg-emerald-500',
    cellLight: 'bg-emerald-50 text-emerald-800',
    cellMid: 'bg-emerald-200/80 text-emerald-950',
    cellStrong: 'bg-emerald-600 text-white',
  },
  {
    key: 'lotus',
    label: "Lotus's Go Fresh",
    barBg: 'bg-sky-500',
    dotBg: 'bg-sky-500',
    cellLight: 'bg-sky-50 text-sky-800',
    cellMid: 'bg-sky-200/80 text-sky-950',
    cellStrong: 'bg-sky-600 text-white',
  },
  {
    key: 'tops',
    label: 'Tops',
    barBg: 'bg-rose-500',
    dotBg: 'bg-rose-500',
    cellLight: 'bg-rose-50 text-rose-800',
    cellMid: 'bg-rose-200/80 text-rose-950',
    cellStrong: 'bg-rose-500 text-white',
  },
  {
    key: 'other',
    label: 'อื่นๆ',
    barBg: 'bg-indigo-500',
    dotBg: 'bg-indigo-500',
    cellLight: 'bg-indigo-50 text-indigo-800',
    cellMid: 'bg-indigo-200/80 text-indigo-950',
    cellStrong: 'bg-indigo-600 text-white',
  },
];

function normalizeStoreKey(storeName?: string): StoreKey {
  const s = (storeName || '').toLowerCase();
  if (s.includes('cj') || s.includes('ซีเจ')) return 'cj';
  if (s.includes('bigc') || s.includes('big c') || s.includes('บิ๊กซี')) return 'bigc';
  if (s.includes('lotus') || s.includes('โลตัส')) return 'lotus';
  if (s.includes('top') || s.includes('ท็อป')) return 'tops';
  return 'other';
}

function getStoreBadgeColor(storeName?: string): string {
  const key = normalizeStoreKey(storeName);
  if (key === 'cj') return 'bg-orange-500 text-white';
  if (key === 'bigc') return 'bg-emerald-600 text-white';
  if (key === 'lotus') return 'bg-sky-600 text-white';
  if (key === 'tops') return 'bg-rose-600 text-white';
  return 'bg-indigo-600 text-white';
}

function getGoogleDriveThumbUrl(url?: string, size: string = 'w400'): string {
  if (!url) return '';
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=${size}`;
  }
  return url;
}

export default function MonthlyStatsView({
  monthlyStats,
  monthlyInsights,
  filteredList,
  selectedMonth,
  setSelectedMonth,
  onSelectProduct,
  onCrossStoreCompare,
  onPreviewImage,
}: MonthlyStatsViewProps) {
  const [monthStoreFilter, setMonthStoreFilter] = useState<'all' | StoreKey>('all');
  const [monthSortBy, setMonthSortBy] = useState<'discount' | 'unitPrice'>('discount');

  const months12 = useMemo(() => monthlyStats.slice(1, 13), [monthlyStats]);

  // คำนวณจำนวนดีลแยกตามห้างในแต่ละเดือน (1-12)
  const monthlyStoreBreakdown = useMemo(() => {
    return months12.map((m) => {
      const counts: Record<StoreKey, number> = {
        cj: 0,
        bigc: 0,
        lotus: 0,
        tops: 0,
        other: 0,
      };
      Object.entries(m.stores || {}).forEach(([storeName, cnt]) => {
        counts[normalizeStoreKey(storeName)] += cnt;
      });
      const total =
        counts.cj + counts.bigc + counts.lotus + counts.tops + counts.other || m.count;
      return { monthData: m, counts, total };
    });
  }, [months12]);

  // ข้อมูลตารางเทียบห้าง × 12 เดือน (Store × 12-Month Matrix)
  const storeMatrixRows = useMemo(() => {
    return STORE_META.map((meta) => {
      const perMonth = monthlyStoreBreakdown.map((entry) => entry.counts[meta.key]);
      const yearTotal = perMonth.reduce((sum, c) => sum + c, 0);
      const maxInStore = Math.max(...perMonth, 0);
      const peakIdx = maxInStore > 0 ? perMonth.indexOf(maxInStore) : -1;
      const peakMonthName = peakIdx >= 0 ? months12[peakIdx]?.name || '-' : '-';
      return {
        ...meta,
        perMonth,
        yearTotal,
        maxInStore,
        peakMonthName,
      };
    }).filter((row) => row.key !== 'other' || row.yearTotal > 0);
  }, [monthlyStoreBreakdown, months12]);

  const activeLegendStores = useMemo(
    () => storeMatrixRows.filter((r) => r.yearTotal > 0 || r.key !== 'other'),
    [storeMatrixRows]
  );

  // ข้อมูลและรายการสินค้าทั้งหมดของเดือนที่คลิกเลือก
  const selectedMonthInfo = useMemo(() => {
    if (!selectedMonth) return null;
    return months12.find((m) => m.month === selectedMonth) || null;
  }, [months12, selectedMonth]);

  const selectedMonthItems = useMemo(() => {
    if (!selectedMonth) return [];
    return filteredList.filter((item) => extractPromoMonth(item) === selectedMonth);
  }, [filteredList, selectedMonth]);

  const selectedMonthStoreCounts = useMemo(() => {
    const counts: Record<StoreKey, number> = {
      cj: 0,
      bigc: 0,
      lotus: 0,
      tops: 0,
      other: 0,
    };
    selectedMonthItems.forEach((it) => {
      counts[normalizeStoreKey(it.store)]++;
    });
    return counts;
  }, [selectedMonthItems]);

  const visibleMonthItems = useMemo(() => {
    const list =
      monthStoreFilter === 'all'
        ? [...selectedMonthItems]
        : selectedMonthItems.filter((it) => normalizeStoreKey(it.store) === monthStoreFilter);

    list.sort((a, b) => {
      if (monthSortBy === 'unitPrice') {
        const ua = a.unitPrice ?? parseFloat(a.proPrice) ?? Infinity;
        const ub = b.unitPrice ?? parseFloat(b.proPrice) ?? Infinity;
        return ua - ub;
      }
      return (b.discPercent || 0) - (a.discPercent || 0);
    });
    return list;
  }, [selectedMonthItems, monthStoreFilter, monthSortBy]);

  const handleSelectMonth = (monthNum: number, storeFilter: 'all' | StoreKey = 'all') => {
    if (selectedMonth === monthNum && storeFilter === 'all' && monthStoreFilter === 'all') {
      setSelectedMonth(null);
    } else {
      setSelectedMonth(monthNum);
      setMonthStoreFilter(storeFilter);
    }
  };

  return (
    <div className="space-y-6">
      {/* TIER 1: 3 Minimalist Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Peak Month */}
        <button
          type="button"
          onClick={() =>
            monthlyInsights.peakMonth && handleSelectMonth(monthlyInsights.peakMonth.month)
          }
          className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">เดือนจัดโปรเยอะสุด</span>
            <span className="text-[11px] font-semibold text-amber-700">อันดับ 1</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {monthlyInsights.peakMonth?.fullName || '-'}
            </span>
            <span className="text-sm font-bold text-[#0f2b5c]">
              {monthlyInsights.peakMonth?.count || 0} ดีล
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 truncate">
            {monthlyInsights.peakMonth?.percent || 0}% ของทั้งปี · ห้างเด่น{' '}
            <strong className="text-slate-700">{monthlyInsights.peakMonth?.topStore || '-'}</strong>
          </div>
        </button>

        {/* Runner-up Month (อันดับ 2) */}
        <button
          type="button"
          onClick={() =>
            monthlyInsights.runnerUpMonth &&
            handleSelectMonth(monthlyInsights.runnerUpMonth.month)
          }
          className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">เดือนจัดโปรรองอันดับ 2</span>
            <span className="text-[11px] font-semibold text-slate-400">อันดับ 2</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {monthlyInsights.runnerUpMonth?.fullName || '-'}
            </span>
            <span className="text-sm font-bold text-slate-600">
              {monthlyInsights.runnerUpMonth?.count || 0} ดีล
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 truncate">
            {monthlyInsights.runnerUpMonth?.percent || 0}% ของทั้งปี · ห้างเด่น{' '}
            <strong className="text-slate-700">{monthlyInsights.runnerUpMonth?.topStore || '-'}</strong>
          </div>
        </button>

        {/* Total Dated Deals */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-xs font-semibold text-slate-500">โปรโมชั่นที่ระบุช่วงเดือน</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {monthlyInsights.totalDated.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-400">ดีล / 12 เดือน</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {monthlyInsights.undatedCount > 0
              ? `ไม่ระบุช่วงเดือน ${monthlyInsights.undatedCount} ดีล (รวม ${filteredList.length})`
              : `ครอบคลุมครบทั้งหมด ${filteredList.length} ดีล`}
          </div>
        </div>
      </div>

      {/* TIER 2: 12-Month Stacked Bar Chart by Store */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              จำนวนโปรโมชั่นรายเดือน (แยกสีตามห้าง)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              คลิกที่แท่งเดือนใดก็ได้ เพื่อดูรายการสินค้าทั้งหมดและดีลเด็ดของเดือนนั้น
            </p>
          </div>

          {/* Clean Store Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
            {activeLegendStores.map((st) => (
              <span key={st.key} className="inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${st.dotBg}`} />
                <span>{st.label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* 12-Month Bars */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[600px] grid grid-cols-12 gap-2 sm:gap-3 items-end h-60 pt-6 pb-1">
            {monthlyStoreBreakdown.map(({ monthData: m, counts, total }) => {
              const isPeak = m.month === monthlyInsights.peakMonth?.month;
              const isSelected = selectedMonth === m.month;
              const heightPct =
                m.count > 0 ? Math.max(10, (m.count / (monthlyInsights.maxCount || 1)) * 100) : 0;

              const tooltipParts = STORE_META.map((st) =>
                counts[st.key] > 0 ? `${st.label}: ${counts[st.key]}` : null
              ).filter(Boolean);

              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => handleSelectMonth(m.month)}
                  className={`group flex flex-col items-center justify-end h-full p-1.5 rounded-2xl transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/80 ring-2 ring-[#0f2b5c]'
                      : 'hover:bg-slate-50'
                  }`}
                  title={`${m.fullName}: ${m.count} ดีล${tooltipParts.length > 0 ? ` (${tooltipParts.join(', ')})` : ''}`}
                >
                  {/* Deal Count Top Label */}
                  <div className="mb-1.5 flex items-center justify-center">
                    {isPeak && m.count > 0 ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#0f2b5c] text-white text-[10px] font-bold">
                        <Crown className="w-2.5 h-2.5 text-amber-300" />
                        <span>{m.count}</span>
                      </span>
                    ) : (
                      <span
                        className={`text-xs font-bold ${
                          m.count > 0 ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        {m.count}
                      </span>
                    )}
                  </div>

                  {/* Bar Track */}
                  <div className="w-full max-w-[40px] bg-slate-100 rounded-xl p-0.5 flex flex-col justify-end h-full">
                    {m.count > 0 && (
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="w-full rounded-lg overflow-hidden flex flex-col-reverse transition-all duration-500"
                      >
                        {STORE_META.map((st) => {
                          const c = counts[st.key];
                          if (c <= 0) return null;
                          const pct = (c / (total || 1)) * 100;
                          return (
                            <div
                              key={st.key}
                              style={{ height: `${pct}%` }}
                              className={`${st.barBg} w-full transition-opacity group-hover:opacity-90`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Month Name & Share */}
                  <div className="mt-2 text-center">
                    <span
                      className={`text-xs block ${
                        isSelected
                          ? 'text-[#0f2b5c] font-bold'
                          : m.count > 0
                          ? 'text-slate-700 font-semibold'
                          : 'text-slate-400 font-medium'
                      }`}
                    >
                      {m.name}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {m.count > 0 ? `${m.percent}%` : '-'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TIER 3: SELECTED MONTH DRILL-DOWN (รายการสินค้าทั้งหมดของเดือนที่คลิกเลือก) */}
      {selectedMonth && selectedMonthInfo && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#0f2b5c]/25 shadow-sm space-y-4">
          {/* Spotlight Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  รายการโปรโมชั่นเดือน{selectedMonthInfo.fullName}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#0f2b5c] text-white text-xs font-bold">
                  {selectedMonthItems.length} รายการ
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                ห้างเด่น: <strong className="text-slate-800">{selectedMonthInfo.topStore}</strong> · แบรนด์เด่น:{' '}
                <strong className="text-slate-800">{selectedMonthInfo.topBrand}</strong>
                {selectedMonthInfo.bestDeal && (
                  <>
                    {' '}
                    · ลดแรงสุด:{' '}
                    <strong className="text-rose-600">
                      {selectedMonthInfo.bestDeal.brand} (-{selectedMonthInfo.bestDeal.discPercent}%)
                    </strong>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedMonth(null)}
              className="self-start sm:self-center inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>ปิดรายละเอียดเดือนนี้</span>
            </button>
          </div>

          {/* Store Filter & Sort Bar inside Selected Month */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonthStoreFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  monthStoreFilter === 'all'
                    ? 'bg-[#0f2b5c] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                ทุกห้าง ({selectedMonthItems.length})
              </button>
              {STORE_META.map((st) => {
                const cnt = selectedMonthStoreCounts[st.key];
                if (cnt === 0) return null;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() =>
                      setMonthStoreFilter(monthStoreFilter === st.key ? 'all' : st.key)
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      monthStoreFilter === st.key
                        ? 'bg-[#0f2b5c] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${st.dotBg}`} />
                    <span>{st.label}</span>
                    <span className="opacity-75">({cnt})</span>
                  </button>
                );
              })}
            </div>

            <select
              value={monthSortBy}
              onChange={(e) => setMonthSortBy(e.target.value as 'discount' | 'unitPrice')}
              className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="discount">เรียง: ส่วนลด % สูงสุด</option>
              <option value="unitPrice">เรียง: ราคาต่อหน่วยถูกสุด</option>
            </select>
          </div>

          {/* Product List for Selected Month */}
          {visibleMonthItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              ไม่มีรายการโปรโมชั่นในเดือนนี้ตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {visibleMonthItems.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/70 hover:border-slate-300 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {item.imageUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewImage({
                            url: item.imageUrl || '',
                            title: `${item.brand} - ${item.itemName}`,
                            store: item.store,
                          })
                        }
                        className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-[#0f2b5c] transition-all"
                        title="คลิกดูภาพขยาย"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getGoogleDriveThumbUrl(item.imageUrl, 'w400')}
                          alt={item.itemName}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </button>
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-300">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${getStoreBadgeColor(
                            item.store
                          )}`}
                        >
                          <StoreLogo store={item.store} className="w-3 h-3" />
                          <span>{item.store}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/70 text-slate-800">
                          {item.brand}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {item.subCategory} · แพ็ค {item.packSize || 1}
                        </span>
                      </div>

                      <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                        {item.itemName}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        {item.machanic && (
                          <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                            <Tag className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="truncate max-w-[280px]">{item.machanic}</span>
                          </span>
                        )}
                        {item.period && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Calendar className="w-3 h-3" />
                            <span>{item.period}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Price & Actions */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 sm:pl-3 sm:border-l border-slate-200/70">
                    <div className="flex items-baseline gap-1.5 flex-wrap sm:justify-end">
                      <span className="text-lg font-bold text-slate-900">฿{item.proPrice}</span>
                      {item.retailPrice &&
                        parseFloat(item.retailPrice) > parseFloat(item.proPrice || '0') && (
                          <span className="text-xs text-slate-400 line-through">
                            ฿{item.retailPrice}
                          </span>
                        )}
                      {item.discPercent > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                          -{item.discPercent}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-emerald-700 mr-1">
                        ฿{item.unitPrice ? item.unitPrice.toFixed(2) : item.proPrice}/หน่วย
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <History className="w-3 h-3 text-amber-600" />
                        <span>ประวัติ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCrossStoreCompare(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0f2b5c] hover:bg-blue-950 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <Swords className="w-3 h-3 text-amber-300" />
                        <span>เทียบห้าง</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TIER 4: ตารางเทียบห้าง × 12 เดือน (Store × 12-Month Matrix) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-5 sm:p-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              ตารางเทียบห้าง × 12 เดือน
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              สีเข้มแสดงช่วงเดือนที่แต่ละห้างจัดโปรโมชั่นหนาแน่น · คลิกที่ตัวเลขในช่องเพื่อดูสินค้าของห้างและเดือนนั้นทันที
            </p>
          </div>
          {selectedMonth && (
            <span className="text-xs font-semibold text-[#0f2b5c]">
              กำลังดู: เดือน{selectedMonthInfo?.fullName}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[760px]">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/70 text-slate-500">
                <th className="py-3 px-4 text-left font-semibold w-44">ห้างค้าปลีก</th>
                {months12.map((m) => (
                  <th
                    key={m.month}
                    onClick={() => handleSelectMonth(m.month)}
                    className={`py-3 px-1.5 text-center font-semibold cursor-pointer transition-colors ${
                      selectedMonth === m.month
                        ? 'text-[#0f2b5c] bg-blue-50/80 font-bold'
                        : 'hover:text-slate-900'
                    }`}
                  >
                    {m.name}
                  </th>
                ))}
                <th className="py-3 px-3 text-right font-semibold">รวมทั้งปี</th>
                <th className="py-3 px-4 text-right font-semibold">เดือนพีคสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {storeMatrixRows.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/40 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-800">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.dotBg}`} />
                      <span className="truncate">{row.label}</span>
                    </div>
                  </td>
                  {row.perMonth.map((count, idx) => {
                    const monthNum = idx + 1;
                    const ratio = row.maxInStore > 0 ? count / row.maxInStore : 0;
                    const cellTone =
                      count === 0
                        ? 'text-slate-300'
                        : ratio >= 0.75
                        ? `${row.cellStrong} font-bold`
                        : ratio >= 0.35
                        ? `${row.cellMid} font-bold`
                        : `${row.cellLight} font-semibold`;

                    return (
                      <td
                        key={monthNum}
                        className={`py-2 px-1 text-center ${
                          selectedMonth === monthNum ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        {count > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleSelectMonth(monthNum, row.key)}
                            className={`w-8 h-7 rounded-lg inline-flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${cellTone}`}
                            title={`${row.label} · ${months12[idx]?.fullName}: ${count} ดีล (คลิกดูสินค้า)`}
                          >
                            {count}
                          </button>
                        ) : (
                          <span className="text-slate-200">-</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-bold text-slate-900">
                    {row.yearTotal.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-600">
                    {row.yearTotal > 0 ? `${row.peakMonthName} (${row.maxInStore})` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50/80 font-bold text-slate-900">
                <td className="py-3 px-4">รวมทุกห้าง</td>
                {months12.map((m) => (
                  <td
                    key={m.month}
                    onClick={() => m.count > 0 && handleSelectMonth(m.month)}
                    className={`py-3 px-1.5 text-center ${
                      m.count > 0 ? 'cursor-pointer hover:text-[#0f2b5c]' : 'text-slate-300 font-normal'
                    } ${selectedMonth === m.month ? 'text-[#0f2b5c] bg-blue-50/80' : ''}`}
                  >
                    {m.count > 0 ? m.count : '-'}
                  </td>
                ))}
                <td className="py-3 px-3 text-right">{monthlyInsights.totalDated.toLocaleString()}</td>
                <td className="py-3 px-4 text-right text-[#0f2b5c]">
                  {monthlyInsights.peakMonth?.name || '-'} ({monthlyInsights.peakMonth?.count || 0})
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
