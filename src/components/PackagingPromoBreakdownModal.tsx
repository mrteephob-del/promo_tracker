'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Tag, Calendar, ChevronRight, Crown, Layers } from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';
import {
  PackagingFormat,
  buildPackagingDiscountComparison,
  buildPackagingTierBreakdown,
} from '@/lib/calc';

interface PackagingPromoBreakdownModalProps {
  brandName: string;
  items: any[];
  initialFormat: PackagingFormat;
  initialTierKey?: string | null;
  onClose: () => void;
  onSelectProduct: (item: any) => void;
}

const FORMAT_TABS: { format: PackagingFormat; label: string; icon: string }[] = [
  { format: 'ซอง', label: 'แบบซอง', icon: '🛍️' },
  { format: 'แพ็ก', label: 'แบบแพ็ก', icon: '📦' },
  { format: 'ถ้วย', label: 'แบบถ้วย', icon: '🥤' },
  { format: 'ชาม', label: 'แบบชาม', icon: '🍜' },
];

function getStoreAccent(store: string): string {
  const s = (store || '').toLowerCase();
  if (s.includes('cj')) return 'border-orange-200/80 bg-orange-50/30';
  if (s.includes('bigc') || s.includes('บิ๊กซี')) return 'border-emerald-200/80 bg-emerald-50/30';
  if (s.includes('lotus') || s.includes('โลตัส')) return 'border-sky-200/80 bg-sky-50/30';
  if (s.includes('top') || s.includes('ท็อป')) return 'border-rose-200/80 bg-rose-50/30';
  return 'border-slate-200 bg-slate-50/40';
}

export default function PackagingPromoBreakdownModal({
  brandName,
  items,
  initialFormat,
  initialTierKey = null,
  onClose,
  onSelectProduct,
}: PackagingPromoBreakdownModalProps) {
  const [activeFormat, setActiveFormat] = useState<PackagingFormat>(initialFormat);
  const [selectedTierKey, setSelectedTierKey] = useState<string>(initialTierKey || 'all');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const formatCounts = useMemo(() => {
    const stats = buildPackagingDiscountComparison(items);
    const map: Record<PackagingFormat, number> = { ซอง: 0, แพ็ก: 0, ถ้วย: 0, ชาม: 0 };
    stats.forEach((s) => {
      map[s.format] = s.count;
    });
    return map;
  }, [items]);

  const tiers = useMemo(
    () => buildPackagingTierBreakdown(items, activeFormat),
    [items, activeFormat]
  );

  const visibleTiers = useMemo(() => {
    if (selectedTierKey === 'all') return tiers;
    return tiers.filter((t) => t.tierKey === selectedTierKey);
  }, [tiers, selectedTierKey]);

  const handleSwitchFormat = (fmt: PackagingFormat) => {
    setActiveFormat(fmt);
    setSelectedTierKey('all');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              เจาะลึกโปรโมชั่นแต่ละห้าง · {brandName}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeFormat === 'แพ็ก'
                ? 'แยกตามขนาดแพ็ก (แพ็ก 3, 4, 5, 6, 10 ฯลฯ) เพื่อดูว่าแต่ละห้างจัดโปรโมชั่นอะไรบ้าง'
                : `แยกตามระดับราคาปกติของ${FORMAT_TABS.find((t) => t.format === activeFormat)?.label || activeFormat} เพื่อดูว่าแต่ละห้างเล่นโปรอะไรบ้าง`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            title="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Format Tabs + Sub-Tier Pills */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 border-b border-slate-100 space-y-3 shrink-0">
          {/* Format Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {FORMAT_TABS.map((tab) => {
              const count = formatCounts[tab.format] || 0;
              const isActive = activeFormat === tab.format;
              return (
                <button
                  key={tab.format}
                  type="button"
                  onClick={() => handleSwitchFormat(tab.format)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0f2b5c] text-white shadow-xs'
                      : count > 0
                      ? 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                      : 'bg-slate-100/70 text-slate-400 border border-slate-200/50'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Price Tier / Pack Size Filter Chips */}
          {tiers.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto pr-1">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">
                {activeFormat === 'แพ็ก' ? 'ขนาดแพ็ก:' : 'ระดับราคา:'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedTierKey('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedTierKey === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                ทั้งหมด ({tiers.length})
              </button>
              {tiers.map((tier) => (
                <button
                  key={tier.tierKey}
                  type="button"
                  onClick={() =>
                    setSelectedTierKey(selectedTierKey === tier.tierKey ? 'all' : tier.tierKey)
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedTierKey === tier.tierKey
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  <span>{tier.tierLabel}</span>
                  <span
                    className={`text-[10px] ${
                      selectedTierKey === tier.tierKey ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ({tier.totalDeals})
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-[#f8fafc]">
          {visibleTiers.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200/80 text-center space-y-2">
              <Layers className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                ยังไม่มีรายการโปรโมชั่น{FORMAT_TABS.find((t) => t.format === activeFormat)?.label}สำหรับ {brandName}
              </div>
              <p className="text-xs text-slate-400">
                ลองเลือกดูรูปแบบอื่นจากแท็บด้านบน
              </p>
            </div>
          ) : (
            visibleTiers.map((tier) => (
              <div
                key={tier.tierKey}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
              >
                {/* Tier Group Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-3 py-1 rounded-xl bg-[#0f2b5c] text-white text-xs sm:text-sm font-bold">
                      {tier.tierLabel}
                    </span>
                    {activeFormat === 'แพ็ก' && brandName !== 'ทุกแบรนด์' && tier.avgRetailPrice !== null && (
                      <span className="text-xs text-slate-500 font-medium">
                        ราคาปกติ ~฿{tier.avgRetailPrice}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {tier.totalDeals} ดีล · พบใน {tier.stores.length} ห้าง
                    </span>
                  </div>

                  {tier.bestStore && tier.minProPrice !== null && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-xs font-semibold text-emerald-800 self-start sm:self-auto">
                      <Crown className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        ถูกสุด: <strong>{tier.bestStore}</strong> (฿{tier.minProPrice})
                      </span>
                    </div>
                  )}
                </div>

                {/* Store-by-Store Breakdown Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {tier.stores.map((st, sIdx) => {
                    const isCheapestStore =
                      tier.stores.length > 1 &&
                      tier.minProPrice !== null &&
                      st.minProPrice === tier.minProPrice;

                    return (
                      <div
                        key={st.store + sIdx}
                        className={`rounded-2xl p-4 border space-y-3 ${
                          isCheapestStore
                            ? 'border-emerald-300 bg-emerald-50/25'
                            : getStoreAccent(st.store)
                        }`}
                      >
                        {/* Store Top Row */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <StoreLogo store={st.store} className="w-5 h-5 shrink-0" />
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {st.store}
                            </span>
                            {isCheapestStore && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shrink-0">
                                ถูกสุด
                              </span>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-slate-900">
                              {st.minProPrice !== null
                                ? st.maxProPrice !== null && st.maxProPrice !== st.minProPrice
                                  ? `฿${st.minProPrice} - ฿${st.maxProPrice}`
                                  : `฿${st.minProPrice}`
                                : '-'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {st.maxDiscPercent > 0 && (
                                <span className="text-rose-600 font-semibold mr-1.5">
                                  ลดสูงสุด -{st.maxDiscPercent}%
                                </span>
                              )}
                              <span>({st.dealCount} ดีล)</span>
                            </div>
                          </div>
                        </div>

                        {/* Distinct Promos Played by This Store */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-400">
                            โปรโมชั่นที่ห้างนี้เล่น:
                          </div>
                          {st.promos.map((promo, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => onSelectProduct(promo.sampleItem)}
                              className="w-full p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/70 hover:border-slate-300 transition-colors text-left flex items-start justify-between gap-2 cursor-pointer group"
                              title="คลิกดูรายละเอียดสินค้า รูปป้าย และประวัติราคา"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-xs font-semibold text-slate-800 group-hover:text-[#0f2b5c] flex items-start gap-1.5 leading-snug">
                                  <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                  <span>
                                    {brandName === 'ทุกแบรนด์' && promo.sampleItem?.brand && (
                                      <span className="inline-block px-1.5 py-0.2 mr-1.5 rounded bg-slate-100 text-[#0f2b5c] text-[10px] font-bold align-middle">
                                        {promo.sampleItem.brand}
                                      </span>
                                    )}
                                    {promo.text}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 pl-5">
                                  {promo.proPrice !== null && (
                                    <span>
                                      โปร <strong className="text-slate-900">฿{promo.proPrice}</strong>
                                      {promo.retailPrice !== null && promo.retailPrice > promo.proPrice && (
                                        <span className="line-through text-slate-400 ml-1">
                                          ฿{promo.retailPrice}
                                        </span>
                                      )}
                                    </span>
                                  )}
                                  {promo.discPercent > 0 && (
                                    <span className="text-rose-600 font-semibold">
                                      -{promo.discPercent}%
                                    </span>
                                  )}
                                  {promo.period && (
                                    <span className="inline-flex items-center gap-1 text-slate-400">
                                      <Calendar className="w-3 h-3" />
                                      <span>{promo.period}</span>
                                    </span>
                                  )}
                                  {promo.repeatCount > 1 && (
                                    <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold text-[10px]">
                                      ×{promo.repeatCount} รอบ
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0f2b5c] shrink-0 mt-0.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
