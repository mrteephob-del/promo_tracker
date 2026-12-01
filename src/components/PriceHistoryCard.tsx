'use client';

import React, { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp, History, Sparkles, Flame, Scale, Calendar, Tag } from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';

interface PriceHistoryCardProps {
  item: any;
  allItems: any[];
}

export default function PriceHistoryCard({ item, allItems }: PriceHistoryCardProps) {
  const [hoveredPoint, setHoveredPoint] = useState<any | null>(null);

  const historyData = useMemo(() => {
    if (!item || !item.brand) return null;
    const brand = (item.brand || '').toLowerCase().trim();
    const itemName = (item.itemName || '').toLowerCase().trim();

    // ค้นหาสินค้าที่ตรงกันหรือใกล้เคียงกันที่สุดในแบรนด์เดียวกัน
    const related = allItems.filter((r) => {
      if ((r.brand || '').toLowerCase().trim() !== brand) return false;
      const rName = (r.itemName || '').toLowerCase().trim();
      if (rName === itemName) return true;

      const words = itemName.split(/\s+/).filter((w: string) => w.length > 2);
      const matchCount = words.filter((w: string) => rName.includes(w)).length;
      return words.length > 0 && matchCount >= Math.min(2, words.length);
    });

    if (related.length === 0) return null;

    // สกัดจุดราคาที่มีราคาต่อหน่วยที่ถูกต้อง
    const points = related
      .map((r) => {
        const uPrice = r.unitPrice || parseFloat(r.proPrice) || 0;
        return {
          id: r.id,
          store: r.store,
          period: r.period || 'ไม่ระบุงวด',
          date: r.date || r.period || '',
          proPrice: parseFloat(r.proPrice) || 0,
          unitPrice: uPrice,
          packSize: r.packSize || 1,
          itemName: r.itemName,
          imageUrl: r.imageUrl,
          discount: r.discPercent || 0,
          machanic: r.machanic,
        };
      })
      .filter((p) => p.unitPrice > 0)
      .sort((a, b) => (a.period > b.period ? 1 : -1));

    if (points.length === 0) return null;

    const prices = points.map((p) => p.unitPrice);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const avgPrice = Math.round((prices.reduce((sum, p) => sum + p, 0) / prices.length) * 100) / 100;

    const currentUnitPrice = item.unitPrice || parseFloat(item.proPrice) || 0;
    const isAllTimeLow = currentUnitPrice <= minPrice + 0.05;
    const diffFromAvg = Math.round((avgPrice - currentUnitPrice) * 100) / 100;
    const percentDiffFromAvg = avgPrice > 0 ? Math.round((diffFromAvg / avgPrice) * 1000) / 10 : 0;

    return {
      points,
      minPrice,
      maxPrice,
      avgPrice,
      currentUnitPrice,
      isAllTimeLow,
      diffFromAvg,
      percentDiffFromAvg,
      totalRecords: points.length,
    };
  }, [item, allItems]);

  if (!historyData || historyData.points.length === 0) {
    return (
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-400">
        ยังไม่มีข้อมูลประวัติโปรโมชั่นย้อนหลังของสินค้านี้
      </div>
    );
  }

  const { points, minPrice, maxPrice, avgPrice, currentUnitPrice, isAllTimeLow, diffFromAvg, percentDiffFromAvg } = historyData;

  // คำนวณพิกัดสำหรับ SVG Chart
  const svgWidth = 460;
  const svgHeight = 140;
  const paddingX = 35;
  const paddingY = 25;

  const priceRange = maxPrice - minPrice || 1;
  const getX = (idx: number) => {
    if (points.length === 1) return svgWidth / 2;
    return paddingX + (idx / (points.length - 1)) * (svgWidth - paddingX * 2);
  };
  const getY = (price: number) => {
    return svgHeight - paddingY - ((price - minPrice) / priceRange) * (svgHeight - paddingY * 2);
  };

  const avgY = getY(avgPrice);

  const polylinePoints = points.map((p, idx) => `${getX(idx)},${getY(p.unitPrice)}`).join(' ');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-2xs">
      {/* Header & Verdict */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center font-bold">
            <History className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
              <span>ประวัติและแนวโน้มราคาย้อนหลัง</span>
              <span className="text-[10px] px-2 py-0.2 rounded-full bg-slate-100 text-slate-600 font-bold">
                {points.length} รอบโปร
              </span>
            </h4>
            <span className="text-[11px] text-slate-400">
              วิเคราะห์ราคาต่อหน่วย (Unit Price) เปรียบเทียบกับสถิติย้อนหลัง
            </span>
          </div>
        </div>

        {/* Verdict Badge */}
        <div>
          {isAllTimeLow ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500 text-white shadow-2xs">
              <Flame className="w-3.5 h-3.5 text-amber-200 fill-amber-200" />
              <span>ถูกสุดเป็นประวัติการณ์! (All-Time Low)</span>
            </span>
          ) : diffFromAvg > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>ถูกกว่าราคาโปรเฉลี่ย ฿{diffFromAvg.toFixed(2)} (-{percentDiffFromAvg}%)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
              <Scale className="w-3.5 h-3.5 text-slate-500" />
              <span>ราคาโปรโมชั่นตามมาตรฐานตลาด</span>
            </span>
          )}
        </div>
      </div>

      {/* 3 KPI Stats Cards */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
          <span className="text-[10px] font-bold text-emerald-800 uppercase block">ราคาต่ำสุดที่เคยมี</span>
          <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
            <span className="text-base sm:text-lg font-black text-emerald-700">฿{minPrice.toFixed(2)}</span>
            <span className="text-[10px] text-emerald-600">/หน่วย</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-bold text-slate-500 uppercase block">ราคาเฉลี่ยปกติ</span>
          <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
            <span className="text-base sm:text-lg font-black text-slate-800">฿{avgPrice.toFixed(2)}</span>
            <span className="text-[10px] text-slate-400">/หน่วย</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
          <span className="text-[10px] font-bold text-amber-800 uppercase block">ราคารอบปัจจุบัน</span>
          <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
            <span className="text-base sm:text-lg font-black text-amber-700">฿{currentUnitPrice.toFixed(2)}</span>
            <span className="text-[10px] text-amber-600">/หน่วย</span>
          </div>
        </div>
      </div>

      {/* SVG Price Trend Line Chart */}
      <div className="relative bg-slate-50/70 rounded-2xl p-3 border border-slate-100">
        <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1 px-1">
          <span>แนวโน้มราคาเฉลี่ยต่อหน่วยตามรอบโปรโมชั่น:</span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t border-dashed border-slate-400 inline-block" />
            <span>เส้นราคาเฉลี่ย (฿{avgPrice.toFixed(2)})</span>
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg className="w-full h-36 min-w-[340px]" viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
            {/* Grid Lines */}
            <line x1={paddingX} y1={paddingY} x2={svgWidth - paddingX} y2={paddingY} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />
            <line x1={paddingX} y1={svgHeight - paddingY} x2={svgWidth - paddingX} y2={svgHeight - paddingY} stroke="#e2e8f0" strokeWidth="1" />

            {/* Average Benchmark Dashed Line */}
            <line
              x1={paddingX}
              y1={avgY}
              x2={svgWidth - paddingX}
              y2={avgY}
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <text x={svgWidth - paddingX + 2} y={avgY + 3} fill="#94a3b8" fontSize="9" fontWeight="bold">
              Avg
            </text>

            {/* Price Line */}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#0284c7"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylinePoints}
              />
            )}

            {/* Data Points */}
            {points.map((p, idx) => {
              const cx = getX(idx);
              const cy = getY(p.unitPrice);
              const isLowest = p.unitPrice === minPrice;
              const isCurrent = idx === points.length - 1;

              return (
                <g key={p.id || idx} className="cursor-pointer" onMouseEnter={() => setHoveredPoint(p)} onMouseLeave={() => setHoveredPoint(null)}>
                  {/* Outer Pulse for Lowest / Current */}
                  {(isLowest || isCurrent) && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="7"
                      fill={isLowest ? '#10b981' : '#f59e0b'}
                      opacity="0.25"
                      className="animate-ping"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isLowest || isCurrent ? 5.5 : 4}
                    fill={isLowest ? '#10b981' : isCurrent ? '#f59e0b' : '#0284c7'}
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="hover:scale-125 transition-transform"
                  />
                  <text
                    x={cx}
                    y={cy - 8}
                    textAnchor="middle"
                    fill={isLowest ? '#059669' : '#334155'}
                    fontSize="9"
                    fontWeight="bold"
                  >
                    ฿{p.unitPrice.toFixed(1)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Hover Tooltip Details */}
        {hoveredPoint && (
          <div className="mt-2 p-2 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2">
              <StoreLogo store={hoveredPoint.store} className="w-4 h-4" />
              <span className="font-bold">{hoveredPoint.store}</span>
              <span className="text-slate-400">({hoveredPoint.period})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-amber-300 font-black">฿{hoveredPoint.unitPrice.toFixed(2)}/หน่วย</span>
              <span className="text-slate-400 text-[10px]">(ป้าย ฿{hoveredPoint.proPrice})</span>
            </div>
          </div>
        )}
      </div>

      {/* Past Promotions Timeline */}
      <div className="space-y-2 pt-1">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
          ประวัติรอบโปรโมชั่นที่เคยตรวจพบ ({points.length} รายการ):
        </span>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {[...points].reverse().map((p, i) => (
            <div
              key={p.id || i}
              className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-white hover:border-slate-200 transition-all flex items-center justify-between text-xs gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <StoreLogo store={p.store} className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 block truncate">{p.store}</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-300 shrink-0" />
                    <span>{p.period}</span>
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="flex items-baseline gap-1 justify-end">
                  <span className={`font-black ${p.unitPrice === minPrice ? 'text-emerald-600' : 'text-slate-900'}`}>
                    ฿{p.unitPrice.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-400">/หน่วย</span>
                </div>
                <span className="text-[10px] text-slate-500 block">
                  ป้าย ฿{p.proPrice} (แพ็ค {p.packSize})
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
