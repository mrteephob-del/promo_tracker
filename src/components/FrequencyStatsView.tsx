'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Image as ImageIcon,
  Calendar,
  Tag,
  History,
  Swords,
  ChevronRight,
  Repeat,
} from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';
import {
  FrequencyAnalyticsResult,
  MONTH_NAMES_SHORT,
  RepeatedSKUItem,
} from '@/lib/calc';

interface FrequencyStatsViewProps {
  frequencyAnalytics: FrequencyAnalyticsResult;
  filteredList: any[];
  onSelectProduct: (item: any) => void;
  onCrossStoreCompare: (item: any) => void;
  onPreviewImage: (img: { url: string; title: string; store: string }) => void;
}

type DrilldownTarget =
  | { type: 'brand'; label: string; brand: string }
  | { type: 'store'; label: string; store: string }
  | { type: 'sku'; label: string; sku: RepeatedSKUItem };

function getStoreBarColor(storeName?: string): string {
  const s = (storeName || '').toLowerCase();
  if (s.includes('cj') || s.includes('ซีเจ')) return 'bg-orange-500';
  if (s.includes('bigc') || s.includes('big c') || s.includes('บิ๊กซี')) return 'bg-emerald-500';
  if (s.includes('lotus') || s.includes('โลตัส')) return 'bg-sky-500';
  if (s.includes('top') || s.includes('ท็อป')) return 'bg-rose-500';
  return 'bg-indigo-500';
}

function getStoreBadgeColor(storeName?: string): string {
  const s = (storeName || '').toLowerCase();
  if (s.includes('cj') || s.includes('ซีเจ')) return 'bg-orange-500 text-white';
  if (s.includes('bigc') || s.includes('big c') || s.includes('บิ๊กซี')) return 'bg-emerald-600 text-white';
  if (s.includes('lotus') || s.includes('โลตัส')) return 'bg-sky-600 text-white';
  if (s.includes('top') || s.includes('ท็อป')) return 'bg-rose-600 text-white';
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

export default function FrequencyStatsView({
  frequencyAnalytics,
  filteredList,
  onSelectProduct,
  onCrossStoreCompare,
  onPreviewImage,
}: FrequencyStatsViewProps) {
  const [drilldown, setDrilldown] = useState<DrilldownTarget | null>(null);
  const [showAllBrands, setShowAllBrands] = useState(false);

  useEffect(() => {
    if (!drilldown) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrilldown(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drilldown]);

  // รายการสินค้าทั้งหมดสำหรับ Brand / SKU / Store ที่คลิกเลือก
  const drilldownItems = useMemo(() => {
    if (!drilldown) return [];
    if (drilldown.type === 'brand') {
      return filteredList
        .filter((it) => (it.brand || '').trim() === drilldown.brand)
        .sort((a, b) => (b.discPercent || 0) - (a.discPercent || 0));
    }
    if (drilldown.type === 'store') {
      return filteredList
        .filter((it) => (it.store || '').trim() === drilldown.store)
        .sort((a, b) => (b.discPercent || 0) - (a.discPercent || 0));
    }
    // SKU match (ใช้เกณฑ์เดียวกับการจัดกลุ่มใน buildFrequencyAnalytics)
    const targetBrand = (drilldown.sku.brand || '').toLowerCase().trim();
    const targetName = (drilldown.sku.name || '').toLowerCase().trim();
    const targetCore = targetName
      .replace(/\(.*?\)/g, '')
      .replace(/\d+\s*(ก\.|กรัม|มล\.|ซอง|ถ้วย|แพ็ค|แพ็ก)/gi, '')
      .trim();

    return filteredList
      .filter((it) => {
        if ((it.brand || '').toLowerCase().trim() !== targetBrand) return false;
        const n = (it.itemName || '').toLowerCase().trim();
        if (n === targetName) return true;
        if (targetCore && n.includes(targetCore)) return true;
        const words = targetCore.split(/\s+/).filter((w) => w.length > 2);
        const matchCount = words.filter((w) => n.includes(w)).length;
        return words.length > 0 && matchCount >= Math.min(2, words.length);
      })
      .sort((a, b) => (b.discPercent || 0) - (a.discPercent || 0));
  }, [drilldown, filteredList]);

  const visibleBrands = showAllBrands
    ? frequencyAnalytics.brandFrequencyList
    : frequencyAnalytics.brandFrequencyList.slice(0, 12);

  const topSku = frequencyAnalytics.topRepeatedSKUs[0] || null;

  return (
    <div className="space-y-6">
      {/* TIER 1: 3 Minimalist Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Top Brand Frequency */}
        <button
          type="button"
          onClick={() =>
            frequencyAnalytics.topBrand &&
            setDrilldown({
              type: 'brand',
              label: frequencyAnalytics.topBrand.brand,
              brand: frequencyAnalytics.topBrand.brand,
            })
          }
          className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">แบรนด์จัดโปรถี่สุด</span>
            <span className="text-[11px] font-semibold text-[#0f2b5c]">ดูรายการ ↗</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight truncate">
              {frequencyAnalytics.topBrand?.brand || '-'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            เฉลี่ย <strong className="text-slate-800">{frequencyAnalytics.topBrand?.avgMonthlyFreq || 0} ครั้ง/ด.</strong> · รวม{' '}
            {frequencyAnalytics.topBrand?.totalDeals || 0} ดีล
          </div>
        </button>

        {/* Card 2: Top Store Frequency */}
        <button
          type="button"
          onClick={() =>
            frequencyAnalytics.topStore &&
            setDrilldown({
              type: 'store',
              label: frequencyAnalytics.topStore.store,
              store: frequencyAnalytics.topStore.store,
            })
          }
          className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">ห้างอัดโปรถี่สุด</span>
            <span className="text-[11px] font-semibold text-[#0f2b5c]">ดูรายการ ↗</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight truncate">
              {frequencyAnalytics.topStore?.store || '-'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            เฉลี่ย <strong className="text-slate-800">{frequencyAnalytics.topStore?.avgMonthlyFreq || 0} ดีล/ด.</strong> · รวม{' '}
            {frequencyAnalytics.topStore?.totalDeals || 0} ดีล
          </div>
        </button>

        {/* Card 3: Top Repeated SKU */}
        <button
          type="button"
          onClick={() =>
            topSku &&
            setDrilldown({
              type: 'sku',
              label: topSku.name,
              sku: topSku,
            })
          }
          className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">สินค้าจัดโปรซ้ำบ่อยสุด</span>
            <span className="text-[11px] font-semibold text-rose-600">
              {topSku ? `ซ้ำ ${topSku.totalDeals} ครั้ง` : '-'}
            </span>
          </div>
          <div className="mt-2">
            <span className="text-base sm:text-lg font-bold text-slate-900 block truncate" title={topSku?.name}>
              {topSku?.name || '-'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 truncate">
            {topSku
              ? `${topSku.brand} · พบใน ${topSku.stores.length} ห้าง (${topSku.avgMonthlyFreq} ครั้ง/ด.)`
              : 'ไม่มีข้อมูล'}
          </div>
        </button>
      </div>

      {/* TIER 2: ความถี่การจัดโปรแยกตามห้าง (Dynamic Store Cadence Cards) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              ความถี่การจัดโปรโมชั่นแยกตามห้าง
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              จำนวนดีลเฉลี่ยต่อเดือนและจังหวะการจัดโปรโมชั่นตลอด 12 เดือนของแต่ละห้าง (คลิกเพื่อดูรายการ)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {frequencyAnalytics.storeFrequencyList.map((st) => {
            const barColor = getStoreBarColor(st.store);
            const maxCadence = Math.max(...st.monthlyCadence, 1);

            return (
              <button
                key={st.store}
                type="button"
                onClick={() =>
                  setDrilldown({
                    type: 'store',
                    label: st.store,
                    store: st.store,
                  })
                }
                className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-left transition-all cursor-pointer flex flex-col justify-between space-y-4 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StoreLogo store={st.store} className="w-6 h-6 shrink-0" />
                    <span className="font-bold text-sm text-slate-900 truncate group-hover:text-[#0f2b5c]">
                      {st.store}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-500 shrink-0">
                    {st.totalDeals} ดีล
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-slate-900">{st.avgMonthlyFreq}</span>
                    <span className="text-xs text-slate-400">ดีล / เดือน</span>
                  </div>
                </div>

                {/* Mini 12-Month Rhythm Sparkbars */}
                <div className="space-y-1">
                  <div className="grid grid-cols-12 gap-1 items-end h-12 pt-1">
                    {st.monthlyCadence.map((cnt, idx) => {
                      const pct = cnt > 0 ? Math.max(16, (cnt / maxCadence) * 100) : 0;
                      return (
                        <div
                          key={idx}
                          className="h-full flex flex-col justify-end"
                          title={`${MONTH_NAMES_SHORT[idx + 1]}: ${cnt} ดีล`}
                        >
                          <div
                            style={{ height: cnt > 0 ? `${pct}%` : '3px' }}
                            className={`w-full rounded-sm ${
                              cnt > 0 ? barColor : 'bg-slate-100'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>ม.ค.</span>
                    <span>มิ.ย.</span>
                    <span>ธ.ค.</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">
                    พีคสุด: <strong className="text-slate-800">{st.peakMonthName}</strong> ({st.peakMonthCount})
                  </span>
                  <span className="truncate ml-2">
                    เด่น: <strong className="text-slate-700">{st.topBrand}</strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* TIER 3: อันดับความถี่จัดโปรตามแบรนด์ (พร้อมจังหวะ 12 เดือน) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-5 sm:p-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              อันดับความถี่จัดโปรโมชั่นตามแบรนด์
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              คลิกที่แถวของแบรนด์ใดก็ได้ เพื่อเปิดดูรายการโปรโมชั่นทั้งหมดของแบรนด์นั้นทันที
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            ทั้งหมด {frequencyAnalytics.brandFrequencyList.length} แบรนด์
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[720px]">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/70 text-slate-500">
                <th className="py-3 px-4 text-center font-semibold w-12">#</th>
                <th className="py-3 px-4 text-left font-semibold">แบรนด์</th>
                <th className="py-3 px-3 text-right font-semibold">รวมทั้งปี</th>
                <th className="py-3 px-3 text-right font-semibold">เฉลี่ย/เดือน</th>
                <th className="py-3 px-4 text-left font-semibold">ห้างหลัก</th>
                <th className="py-3 px-3 text-left font-semibold">เดือนพีคสุด</th>
                <th className="py-3 px-4 text-left font-semibold w-48">จังหวะ 12 เดือน (ม.ค.–ธ.ค.)</th>
                <th className="py-3 px-4 text-right font-semibold w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleBrands.map((b, idx) => {
                const maxCad = Math.max(...b.monthlyCadence, 1);
                return (
                  <tr
                    key={b.brand}
                    onClick={() =>
                      setDrilldown({
                        type: 'brand',
                        label: b.brand,
                        brand: b.brand,
                      })
                    }
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 text-center font-bold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 group-hover:text-[#0f2b5c]">
                      {b.brand}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">
                      {b.totalDeals} ดีล
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-[#0f2b5c]">
                      {b.avgMonthlyFreq} ครั้ง/ด.
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {b.topStore} <span className="text-slate-400">({b.topStoreDeals})</span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {b.peakMonthName} <span className="text-slate-400">({b.peakMonthCount})</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="grid grid-cols-12 gap-0.5 items-end h-7">
                        {b.monthlyCadence.map((cnt, mIdx) => {
                          const h = cnt > 0 ? Math.max(20, (cnt / maxCad) * 100) : 0;
                          return (
                            <div
                              key={mIdx}
                              className="h-full flex flex-col justify-end"
                              title={`${MONTH_NAMES_SHORT[mIdx + 1]}: ${cnt} ดีล`}
                            >
                              <div
                                style={{ height: cnt > 0 ? `${h}%` : '2px' }}
                                className={`w-full rounded-[2px] ${
                                  cnt > 0 ? 'bg-[#0f2b5c]/80 group-hover:bg-sky-600' : 'bg-slate-200/70'
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-[#0f2b5c]">
                        <span>ดูรายการ</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {frequencyAnalytics.brandFrequencyList.length > 12 && (
          <div className="p-3.5 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => setShowAllBrands((prev) => !prev)}
              className="text-xs font-semibold text-[#0f2b5c] hover:underline cursor-pointer"
            >
              {showAllBrands
                ? 'ย่อเหลือ 12 อันดับแรก'
                : `ดูแบรนด์ทั้งหมด (${frequencyAnalytics.brandFrequencyList.length} แบรนด์)`}
            </button>
          </div>
        )}
      </div>

      {/* TIER 4: 10 อันดับสินค้าที่จัดโปรซ้ำบ่อยที่สุด (Top 10 Repeated SKUs) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              10 อันดับสินค้าที่จัดโปรโมชั่นซ้ำบ่อยที่สุด
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              คลิกที่สินค้าใดก็ได้ เพื่อดูประวัติการจัดโปรทุกรอบและเปรียบเทียบราคาแต่ละห้าง
            </p>
          </div>
        </div>

        {frequencyAnalytics.topRepeatedSKUs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            ยังไม่มีข้อมูลสินค้าที่จัดโปรโมชั่นซ้ำ
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {frequencyAnalytics.topRepeatedSKUs.map((sku, idx) => (
              <button
                key={`${sku.brand}-${sku.name}-${idx}`}
                type="button"
                onClick={() =>
                  setDrilldown({
                    type: 'sku',
                    label: sku.name,
                    sku,
                  })
                }
                className="p-3.5 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/70 hover:border-slate-300 transition-all text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#0f2b5c] text-white'
                        : idx < 3
                        ? 'bg-sky-100 text-[#0f2b5c]'
                        : 'bg-white border border-slate-200 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  {sku.imageUrl ? (
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getGoogleDriveThumbUrl(sku.imageUrl, 'w400')}
                        alt={sku.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-300">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold text-[#0f2b5c]">{sku.brand}</span>
                      {sku.sampleProPrice && (
                        <span className="text-[11px] font-semibold text-slate-500">
                          · ฿{sku.sampleProPrice}
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#0f2b5c] truncate">
                      {sku.name}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {sku.stores.map((s) => (
                        <span
                          key={s}
                          className="text-[10px] px-1.5 py-0.2 rounded bg-white border border-slate-200/80 text-slate-600 font-medium"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  <div className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                    <Repeat className="w-3.5 h-3.5 text-[#0f2b5c]" />
                    <span>{sku.totalDeals} ครั้ง</span>
                  </div>
                  <div className="text-[11px] text-slate-400">{sku.avgMonthlyFreq} ครั้ง/ด.</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CLICK-TO-DRILLDOWN MODAL (แสดงรายการโปรโมชั่นทั้งหมดของแบรนด์ / สินค้า / ห้างที่คลิก) */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[86vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                    {drilldown.label}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0f2b5c] text-white text-xs font-bold shrink-0">
                    {drilldownItems.length} รายการ
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {drilldown.type === 'brand'
                    ? 'รายการโปรโมชั่นทั้งหมดของแบรนด์นี้ เรียงตามส่วนลดสูงสุด'
                    : drilldown.type === 'store'
                    ? 'รายการโปรโมชั่นทั้งหมดของห้างนี้ เรียงตามส่วนลดสูงสุด'
                    : 'รอบการจัดโปรโมชั่นทั้งหมดที่พบสำหรับสินค้านี้'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Items List */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-2.5 flex-1 bg-[#f8fafc]">
              {drilldownItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  ไม่พบรายการสินค้าที่ตรงกับเงื่อนไข
                </div>
              ) : (
                drilldownItems.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 transition-colors"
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
                          className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-[#0f2b5c]"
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
                        <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 text-slate-300">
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
                          <span className="text-[11px] font-semibold text-slate-500">
                            {item.brand} · แพ็ค {item.packSize || 1}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                          {item.itemName}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          {item.machanic && (
                            <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                              <Tag className="w-3 h-3 text-amber-600 shrink-0" />
                              <span className="truncate max-w-[260px]">{item.machanic}</span>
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

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 sm:pl-3 sm:border-l border-slate-100">
                      <div className="flex items-baseline gap-1.5">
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
                        <button
                          type="button"
                          onClick={() => {
                            setDrilldown(null);
                            onSelectProduct(item);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <History className="w-3 h-3 text-amber-600" />
                          <span>ประวัติ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDrilldown(null);
                            onCrossStoreCompare(item);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0f2b5c] hover:bg-blue-950 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <Swords className="w-3 h-3 text-amber-300" />
                          <span>เทียบห้าง</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
