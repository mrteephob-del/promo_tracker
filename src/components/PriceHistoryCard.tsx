'use client';

import React, { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp, History, Sparkles, Flame, Scale, Calendar, Tag } from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';

interface PriceHistoryCardProps {
  item: any;
  allItems: any[];
}

export default function PriceHistoryCard({ item, allItems }: PriceHistoryCardProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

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

  // คำนวณพิกัดสำหรับ SVG Chart (แยก padding ซ้าย/ขวา/บน/ล่าง ชัดเจนเพื่อไม่ให้ตัวอักษรชนกัน)
  const svgWidth = 480;
  const svgHeight = 156;
  const paddingLeft = 36;
  const paddingRight = 52;
  const paddingTop = 28;
  const paddingBottom = 26;

  const plotWidth = svgWidth - paddingLeft - paddingRight;
  const plotHeight = svgHeight - paddingTop - paddingBottom;
  const priceRange = maxPrice - minPrice || 1;

  const getX = (idx: number) => {
    if (points.length === 1) return paddingLeft + plotWidth / 2;
    return paddingLeft + (idx / (points.length - 1)) * plotWidth;
  };
  const getY = (price: number) => {
    if (maxPrice === minPrice) return paddingTop + plotHeight / 2;
    return paddingTop + plotHeight - ((price - minPrice) / priceRange) * plotHeight;
  };

  const avgY = getY(avgPrice);

  const polylinePoints = points.map((p, idx) => `${getX(idx)},${getY(p.unitPrice)}`).join(' ');
  const areaPoints =
    points.length > 1
      ? `${getX(0)},${paddingTop + plotHeight} ${polylinePoints} ${getX(points.length - 1)},${paddingTop + plotHeight}`
      : '';

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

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
      <div className="relative bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200/70">
        <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold mb-1.5 px-1">
          <span>แนวโน้มราคาเฉลี่ยต่อหน่วยตามรอบโปรโมชั่น</span>
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="w-3.5 h-0.5 border-t border-dashed border-slate-400 inline-block" />
            <span>ราคาเฉลี่ย ฿{avgPrice.toFixed(2)}</span>
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            className="w-full h-40 min-w-[340px] select-none"
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0284c7" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines */}
            <line
              x1={paddingLeft}
              y1={paddingTop}
              x2={svgWidth - paddingRight}
              y2={paddingTop}
              stroke="#e2e8f0"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1={paddingLeft}
              y1={paddingTop + plotHeight / 2}
              x2={svgWidth - paddingRight}
              y2={paddingTop + plotHeight / 2}
              stroke="#f1f5f9"
              strokeWidth="1"
            />
            <line
              x1={paddingLeft}
              y1={paddingTop + plotHeight}
              x2={svgWidth - paddingRight}
              y2={paddingTop + plotHeight}
              stroke="#e2e8f0"
              strokeWidth="1"
            />

            {/* Average Benchmark Dashed Line */}
            <line
              x1={paddingLeft}
              y1={avgY}
              x2={svgWidth - paddingRight}
              y2={avgY}
              stroke="#94a3b8"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
            <text
              x={svgWidth - paddingRight + 6}
              y={avgY + 3}
              fill="#64748b"
              fontSize="9"
              fontWeight="700"
            >
              Avg
            </text>

            {/* Subtle Area Fill under Line */}
            {areaPoints && <polygon points={areaPoints} fill="url(#priceAreaGrad)" />}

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

            {/* Vertical Hover Guide Line */}
            {hoveredIdx !== null && points[hoveredIdx] && (
              <line
                x1={getX(hoveredIdx)}
                y1={paddingTop - 4}
                x2={getX(hoveredIdx)}
                y2={paddingTop + plotHeight}
                stroke="#0f2b5c"
                strokeWidth="1"
                strokeDasharray="2 3"
                opacity="0.35"
                pointerEvents="none"
              />
            )}

            {/* Data Points (No CSS transform/scale or animate-ping on SVG circles to prevent coordinate jump) */}
            {points.map((p, idx) => {
              const cx = getX(idx);
              const cy = getY(p.unitPrice);
              const isLowest = p.unitPrice === minPrice;
              const isCurrent = idx === points.length - 1;
              const isHovered = hoveredIdx === idx;
              const dotColor = isLowest ? '#10b981' : isCurrent ? '#f59e0b' : '#0284c7';
              const labelColor = isHovered ? '#0f2b5c' : isLowest ? '#059669' : '#334155';
              // วางป้ายราคาด้านบนจุด (หรือด้านล่างหากจุดอยู่ใกล้เส้น avg มากจนเสี่ยงทับ)
              const labelY = cy - 11;

              return (
                <g
                  key={p.id || idx}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(isHovered ? null : idx)}
                >
                  {/* Wide invisible hit target so hover never flickers */}
                  <circle cx={cx} cy={cy} r={18} fill="transparent" />

                  {/* Static centered halo ring (stays perfectly centered on cx, cy) */}
                  {(isHovered || isLowest || isCurrent) && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 12 : 9}
                      fill={dotColor}
                      opacity={isHovered ? 0.22 : 0.14}
                      pointerEvents="none"
                    />
                  )}

                  {/* Main Dot */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 6.5 : isLowest || isCurrent ? 5 : 4}
                    fill={dotColor}
                    stroke="#ffffff"
                    strokeWidth="2"
                    pointerEvents="none"
                  />

                  {/* Price Label with clean white halo so it never clashes with lines */}
                  <text
                    x={cx}
                    y={labelY}
                    textAnchor="middle"
                    fill={labelColor}
                    fontSize={isHovered ? '10.5' : '9.5'}
                    fontWeight="700"
                    paintOrder="stroke"
                    stroke="#f8fafc"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                    pointerEvents="none"
                  >
                    ฿{p.unitPrice.toFixed(1)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Fixed-Height Hover Details Strip (ป้องกันหน้าจอกระตุกขึ้นลงตอนเอาเมาส์ชี้) */}
        <div className="mt-2 min-h-[42px] px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 text-xs bg-white border-slate-200/80">
          {hoveredPoint ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <StoreLogo store={hoveredPoint.store} className="w-4 h-4 shrink-0" />
                <span className="font-bold text-slate-900 shrink-0">{hoveredPoint.store}</span>
                <span className="text-slate-400 truncate">({hoveredPoint.period})</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[#0f2b5c] font-black">
                  ฿{hoveredPoint.unitPrice.toFixed(2)}/หน่วย
                </span>
                <span className="text-slate-400 text-[11px]">
                  ป้าย ฿{hoveredPoint.proPrice} (แพ็ค {hoveredPoint.packSize})
                </span>
              </div>
            </>
          ) : (
            <span className="text-[11px] text-slate-400 w-full text-center">
              เลื่อนเมาส์หรือแตะที่จุดบนกราฟเพื่อดูรายละเอียดห้างและช่วงโปรโมชั่น
            </span>
          )}
        </div>
      </div>

      {/* Past Promotions Timeline */}
      <div className="space-y-2 pt-1">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
          ประวัติรอบโปรโมชั่นที่เคยตรวจพบ ({points.length} รายการ):
        </span>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {[...points].reverse().map((p, revIdx) => {
            const origIdx = points.length - 1 - revIdx;
            const isHighlighted = hoveredIdx === origIdx;
            return (
              <div
                key={p.id || revIdx}
                onMouseEnter={() => setHoveredIdx(origIdx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`p-2.5 rounded-xl border transition-colors flex items-center justify-between text-xs gap-2 cursor-pointer ${
                  isHighlighted
                    ? 'bg-sky-50/70 border-sky-300'
                    : 'border-slate-100 bg-slate-50/60 hover:bg-white hover:border-slate-200'
                }`}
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
            );
          })}
        </div>
      </div>
    </div>
  );
}
