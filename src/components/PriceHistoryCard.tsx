'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  LineChart,
  Minus,
  Pin,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';
import {
  PriceMetricMode,
  PriceHistoryPoint,
  buildBrandPriceHistory,
  computeSeriesStats,
  getPointMetricValue,
} from '@/lib/price-history';
import { PackagingFormat } from '@/lib/calc';

interface PriceHistoryCardProps {
  item: any;
  allItems: any[];
}

const NICE_STEPS = [
  0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000,
];

function getStoreColor(store: string): string {
  const lower = (store || '').toLowerCase();
  if (lower.includes('cj') || lower.includes('ซีเจ')) return '#f97316';
  if (lower.includes('bigc') || lower.includes('big c') || lower.includes('บิ๊กซี')) return '#059669';
  if (lower.includes('lotus') || lower.includes('โลตัส')) return '#0284c7';
  if (lower.includes('top') || lower.includes('ท็อป')) return '#e11d48';
  return '#475569';
}

function formatPriceFull(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value - Math.round(value)) < 0.005) {
    return Math.round(value).toLocaleString('th-TH');
  }
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCompactBaht(value: number): string {
  if (!Number.isFinite(value)) return '฿0';
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    return `฿${Math.round(rounded).toLocaleString('th-TH')}`;
  }
  const oneDec = Math.round(rounded * 10) / 10;
  if (Math.abs(rounded - oneDec) < 0.005) {
    return `฿${oneDec.toFixed(1)}`;
  }
  return `฿${rounded.toFixed(2)}`;
}

function computeNiceYDomain(rawMin: number, rawMax: number): {
  yMin: number;
  yMax: number;
  ticks: number[];
} {
  const safeMin = Number.isFinite(rawMin) ? rawMin : 0;
  const safeMax = Number.isFinite(rawMax) ? rawMax : 10;

  if (Math.abs(safeMax - safeMin) < 0.0001) {
    const targetHalf = Math.max(0.5, safeMax * 0.12);
    const step = NICE_STEPS.find((s) => s >= targetHalf) ?? Math.ceil(targetHalf);
    const yMin = Math.max(0, Math.floor(safeMin / step) * step - step);
    const ticks = [0, 1, 2, 3].map((i) => Math.round((yMin + step * i) * 100) / 100);
    return { yMin: ticks[0], yMax: ticks[3], ticks };
  }

  const spread = safeMax - safeMin;
  const margin = spread * 0.08;

  for (const step of NICE_STEPS) {
    const candidateMin = Math.max(0, Math.floor((safeMin - margin) / step) * step);
    const candidateMax = candidateMin + step * 3;
    if (candidateMax >= safeMax + margin) {
      const ticks = [0, 1, 2, 3].map((i) => Math.round((candidateMin + step * i) * 100) / 100);
      return { yMin: ticks[0], yMax: ticks[3], ticks };
    }
  }

  const fallbackStep = Math.ceil((spread * 1.2) / 3);
  const yMin = Math.max(0, Math.floor((safeMin - margin) / fallbackStep) * fallbackStep);
  const ticks = [0, 1, 2, 3].map((i) => Math.round((yMin + fallbackStep * i) * 100) / 100);
  return { yMin: ticks[0], yMax: ticks[3], ticks };
}

export default function PriceHistoryCard({ item, allItems }: PriceHistoryCardProps) {
  const gradientId = useId();

  const historyData = useMemo(
    () => buildBrandPriceHistory(item, allItems),
    [item, allItems]
  );

  const [selectedFormat, setSelectedFormat] = useState<PackagingFormat>(
    () => historyData?.defaultFormat ?? 'แพ็ก'
  );
  const [selectedTierKey, setSelectedTierKey] = useState<string>(
    () => historyData?.defaultTierKey ?? 'all'
  );
  const [selectedStore, setSelectedStore] = useState<string>('all');
  const [metricMode, setMetricMode] = useState<PriceMetricMode>('promo');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [sortNewestFirst, setSortNewestFirst] = useState<boolean>(true);

  const itemIdentity = item?.id ?? `${item?.brand ?? ''}|${item?.itemName ?? ''}|${item?.period ?? ''}`;
  const defaultFormat = historyData?.defaultFormat;
  const defaultTierKey = historyData?.defaultTierKey;

  useEffect(() => {
    if (!defaultFormat || !defaultTierKey) return;
    setSelectedFormat(defaultFormat);
    setSelectedTierKey(defaultTierKey);
    setSelectedStore('all');
    setMetricMode('promo');
    setHoveredIdx(null);
    setPinnedIdx(null);
  }, [itemIdentity, defaultFormat, defaultTierKey]);

  const availableFormats = useMemo(
    () => (historyData ? historyData.formats.filter((f) => f.totalCount > 0) : []),
    [historyData]
  );

  const activeFormatGroup = useMemo(() => {
    if (availableFormats.length === 0) return null;
    return (
      availableFormats.find((f) => f.format === selectedFormat) ??
      availableFormats[0]
    );
  }, [availableFormats, selectedFormat]);

  // Stores available in the active format (with counts reflecting the active tier)
  const formatStores = useMemo(() => {
    if (!activeFormatGroup) return [] as { store: string; count: number; totalInFormat: number }[];
    const tierCounts = new Map<string, number>();
    const formatCounts = new Map<string, number>();

    for (const p of activeFormatGroup.points) {
      formatCounts.set(p.store, (formatCounts.get(p.store) ?? 0) + 1);
      if (selectedTierKey === 'all' || p.tierKey === selectedTierKey) {
        tierCounts.set(p.store, (tierCounts.get(p.store) ?? 0) + 1);
      }
    }

    return Array.from(formatCounts.entries())
      .map(([store, totalInFormat]) => ({
        store,
        count: tierCounts.get(store) ?? 0,
        totalInFormat,
      }))
      .filter((s) => s.count > 0 || s.store === selectedStore)
      .sort((a, b) => b.count - a.count || a.store.localeCompare(b.store));
  }, [activeFormatGroup, selectedTierKey, selectedStore]);

  const { stats, effectiveMetricMode } = useMemo(() => {
    if (!activeFormatGroup) {
      return { stats: null, effectiveMetricMode: 'promo' as PriceMetricMode };
    }
    const computed = computeSeriesStats(
      activeFormatGroup.points,
      metricMode,
      selectedStore,
      selectedTierKey,
      item?.id
    );
    if (!computed.canShowUnitMode && metricMode === 'unit') {
      const fallback = computeSeriesStats(
        activeFormatGroup.points,
        'promo',
        selectedStore,
        selectedTierKey,
        item?.id
      );
      return { stats: fallback, effectiveMetricMode: 'promo' as PriceMetricMode };
    }
    return { stats: computed, effectiveMetricMode: metricMode };
  }, [activeFormatGroup, metricMode, selectedStore, selectedTierKey, item?.id]);

  const handleSelectFormat = (fmt: PackagingFormat) => {
    setSelectedFormat(fmt);
    const group = availableFormats.find((f) => f.format === fmt);
    if (group) {
      if (group.tiers.length <= 1) {
        setSelectedTierKey('all');
      } else {
        const topTier = group.tiers.reduce(
          (best, cur) => (cur.count > best.count ? cur : best),
          group.tiers[0]
        );
        setSelectedTierKey(topTier.tierKey);
      }
    } else {
      setSelectedTierKey('all');
    }
    setSelectedStore('all');
    setMetricMode('promo');
    setHoveredIdx(null);
    setPinnedIdx(null);
  };

  const handleSelectTier = (tierKey: string) => {
    setSelectedTierKey(tierKey);
    if (selectedStore !== 'all' && activeFormatGroup) {
      const hasStoreInTier = activeFormatGroup.points.some(
        (p) =>
          (tierKey === 'all' || p.tierKey === tierKey) && p.store === selectedStore
      );
      if (!hasStoreInTier) {
        setSelectedStore('all');
      }
    }
    setHoveredIdx(null);
    setPinnedIdx(null);
  };

  const handleSelectStore = (store: string) => {
    setSelectedStore(store);
    setHoveredIdx(null);
    setPinnedIdx(null);
  };

  const tableRows = useMemo(() => {
    const pts = stats?.points ?? [];
    const mapped = pts.map((point, origIdx) => ({ point, origIdx }));
    return sortNewestFirst ? [...mapped].reverse() : mapped;
  }, [stats, sortNewestFirst]);

  if (!historyData || !activeFormatGroup || !stats) {
    return (
      <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-center text-xs text-slate-500">
        ยังไม่มีข้อมูลประวัติโปรโมชั่นย้อนหลังของสินค้านี้
      </div>
    );
  }

  const points = stats.points;
  const unitSuffix = effectiveMetricMode === 'unit' ? '/ชิ้น' : '';

  const activeTierLabel =
    selectedTierKey === 'all'
      ? activeFormatGroup.tiers.length === 1
        ? activeFormatGroup.tiers[0].tierLabel
        : activeFormatGroup.format === 'แพ็ก'
        ? 'ทุกขนาดแพ็ก'
        : 'ทุกระดับราคา'
      : activeFormatGroup.tiers.find((t) => t.tierKey === selectedTierKey)?.tierLabel ??
        selectedTierKey;

  // Determine active & displayed point
  const safeHoveredIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < points.length ? hoveredIdx : null;
  const safePinnedIdx =
    pinnedIdx !== null && pinnedIdx >= 0 && pinnedIdx < points.length ? pinnedIdx : null;
  const activeIdx = safeHoveredIdx ?? safePinnedIdx;

  const currentItemIdx = points.findIndex((p) => p.isCurrentItem);
  const defaultDisplayIdx =
    currentItemIdx !== -1 ? currentItemIdx : points.length > 0 ? points.length - 1 : -1;
  const displayIdx = activeIdx !== null ? activeIdx : defaultDisplayIdx;
  const displayPoint: PriceHistoryPoint | null =
    displayIdx >= 0 && displayIdx < points.length ? points[displayIdx] : null;

  // SVG Chart Geometry
  const svgWidth = 600;
  const svgHeight = 220;
  const paddingLeft = 54;
  const paddingRight = 24;
  const paddingTop = 30;
  const paddingBottom = 38;
  const plotWidth = svgWidth - paddingLeft - paddingRight;
  const plotHeight = svgHeight - paddingTop - paddingBottom;

  const metricValues = points.map((p) => getPointMetricValue(p, effectiveMetricMode));
  const rawMin = metricValues.length > 0 ? Math.min(...metricValues) : 0;
  const rawMax = metricValues.length > 0 ? Math.max(...metricValues) : 10;
  const { yMin, yMax, ticks: yTicks } = computeNiceYDomain(rawMin, rawMax);
  const ySpan = yMax - yMin || 1;

  const getX = (idx: number) => {
    if (points.length <= 1) return paddingLeft + plotWidth / 2;
    return paddingLeft + (idx / (points.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    const clamped = Math.min(yMax, Math.max(yMin, val));
    return paddingTop + plotHeight - ((clamped - yMin) / ySpan) * plotHeight;
  };

  const medianY = getY(stats.medianPrice);

  const polylinePoints = points
    .map((p, idx) => `${getX(idx).toFixed(1)},${getY(metricValues[idx]).toFixed(1)}`)
    .join(' ');

  const areaPoints =
    points.length > 1
      ? `${getX(0).toFixed(1)},${paddingTop + plotHeight} ${polylinePoints} ${getX(
          points.length - 1
        ).toFixed(1)},${paddingTop + plotHeight}`
      : '';

  // X-axis thinned chronological date ticks (max 6-7 ticks, zero overlap)
  const xTickIndices: number[] = [];
  if (points.length === 1) {
    xTickIndices.push(0);
  } else if (points.length > 1) {
    const maxTicks = Math.min(6, points.length);
    const rawCandidates: number[] = [];
    for (let k = 0; k < maxTicks; k++) {
      const idx = Math.round((k / (maxTicks - 1)) * (points.length - 1));
      if (!rawCandidates.includes(idx)) rawCandidates.push(idx);
    }
    const minTickGap = 68;
    for (let i = 0; i < rawCandidates.length; i++) {
      const idx = rawCandidates[i];
      const isLast = i === rawCandidates.length - 1;
      if (xTickIndices.length === 0) {
        xTickIndices.push(idx);
      } else {
        const prevIdx = xTickIndices[xTickIndices.length - 1];
        const gap = getX(idx) - getX(prevIdx);
        if (gap >= minTickGap) {
          xTickIndices.push(idx);
        } else if (isLast && xTickIndices.length > 1) {
          // Keep the last date readable by replacing the crowded penultimate tick
          xTickIndices[xTickIndices.length - 1] = idx;
        }
      }
    }
  }

  // Anti-overlap value label selection (strict >= 44px X spacing)
  const findPointIdx = (target: PriceHistoryPoint | null): number => {
    if (!target) return -1;
    const byRef = points.indexOf(target);
    if (byRef !== -1) return byRef;
    return points.findIndex((p) => p.id === target.id && p.timestamp === target.timestamp);
  };

  const minIdx = findPointIdx(stats.minPoint);
  const maxIdx = findPointIdx(stats.maxPoint);
  const latestIdx =
    stats.latestPoint ? findPointIdx(stats.latestPoint) : points.length > 0 ? points.length - 1 : -1;

  const visibleLabelIndices = new Set<number>();
  const acceptedLabelXs: number[] = [];
  const tryAcceptLabel = (idx: number) => {
    if (idx < 0 || idx >= points.length || visibleLabelIndices.has(idx)) return;
    const x = getX(idx);
    if (acceptedLabelXs.every((ax) => Math.abs(ax - x) >= 44)) {
      visibleLabelIndices.add(idx);
      acceptedLabelXs.push(x);
    }
  };

  if (points.length <= 7) {
    if (activeIdx !== null) tryAcceptLabel(activeIdx);
    if (minIdx !== -1) tryAcceptLabel(minIdx);
    if (maxIdx !== -1) tryAcceptLabel(maxIdx);
    if (latestIdx !== -1) tryAcceptLabel(latestIdx);
    for (let i = 0; i < points.length; i++) {
      tryAcceptLabel(i);
    }
  } else {
    if (activeIdx !== null) tryAcceptLabel(activeIdx);
    if (minIdx !== -1) tryAcceptLabel(minIdx);
    if (maxIdx !== -1) tryAcceptLabel(maxIdx);
    if (latestIdx !== -1) tryAcceptLabel(latestIdx);
  }

  // Smart median label placement so it never overlaps the rightmost point label
  const medianLabelAboveY = medianY - 5;
  const medianLabelBelowY = medianY + 13;
  const rightDotNearMedianAbove =
    latestIdx !== -1 &&
    visibleLabelIndices.has(latestIdx) &&
    getX(latestIdx) > svgWidth - paddingRight - 72 &&
    Math.abs(
      (getY(metricValues[latestIdx]) - 11 < paddingTop + 2
        ? getY(metricValues[latestIdx]) + 19
        : getY(metricValues[latestIdx]) - 11) - medianLabelAboveY
    ) < 15;
  const medianLabelY =
    medianY < paddingTop + 16 || rightDotNearMedianAbove ? medianLabelBelowY : medianLabelAboveY;

  // Header status badge computation
  const hasSignificantDelta =
    stats.deltaFromPrev !== null && Math.abs(stats.deltaFromPrev) >= 0.01;
  const showAllTimeLowPill = stats.isCurrentAllTimeLow && points.length >= 2;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* 1. HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#0f2b5c]/10 border border-[#0f2b5c]/15 text-[#0f2b5c] flex items-center justify-center shrink-0 mt-0.5">
            <LineChart className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug">
                แนวโน้มราคา · {historyData.brand}
              </h4>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200/70">
                {activeFormatGroup.label} · {activeTierLabel} · {points.length} รอบ
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              เปรียบเทียบราคาในกลุ่มบรรจุภัณฑ์และขนาดเดียวกันเรียงตามเวลาจริง
              {selectedStore !== 'all' ? ` · เฉพาะ ${selectedStore}` : ''}
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div className="shrink-0 flex items-center gap-1.5">
          {showAllTimeLowPill ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>ต่ำสุดเป็นประวัติการณ์</span>
            </span>
          ) : hasSignificantDelta && stats.deltaFromPrev !== null ? (
            stats.deltaFromPrev < 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 tabular-nums">
                <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />
                <span>ลดลง ฿{formatPriceFull(Math.abs(stats.deltaFromPrev))} จากรอบก่อน</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 tabular-nums">
                <TrendingUp className="w-3.5 h-3.5 text-rose-600" />
                <span>เพิ่มขึ้น ฿{formatPriceFull(stats.deltaFromPrev)} จากรอบก่อน</span>
              </span>
            )
          ) : stats.prevPrice !== null ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200/80">
              <Minus className="w-3.5 h-3.5 text-slate-400" />
              <span>ราคาเท่าเดิมจากรอบก่อน</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* 2. MULTI-LEVEL FILTER CONTROLS */}
      <div className="space-y-2.5">
        {/* Row 1: Packaging Format Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="เลือกรูปแบบบรรจุภัณฑ์"
        >
          {availableFormats.map((fmt) => {
            const isActive = fmt.format === activeFormatGroup.format;
            return (
              <button
                key={fmt.format}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectFormat(fmt.format)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  isActive
                    ? 'bg-[#0f2b5c] text-white border-[#0f2b5c] shadow-2xs'
                    : 'bg-slate-50/90 hover:bg-slate-100 text-slate-700 border-slate-200/80'
                }`}
              >
                <span aria-hidden="true">{fmt.icon}</span>
                <span>{fmt.label}</span>
                <span
                  className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200/60'
                  }`}
                >
                  {fmt.totalCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Sub-Tier Chips (Pack Size / Retail Price Tier) */}
        {activeFormatGroup.tiers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-0.5">
              {activeFormatGroup.format === 'แพ็ก' ? 'ขนาดแพ็ก:' : 'ระดับราคา:'}
            </span>
            {activeFormatGroup.tiers.map((tier) => {
              const isActive =
                selectedTierKey === tier.tierKey ||
                (selectedTierKey === 'all' && activeFormatGroup.tiers.length === 1);
              return (
                <button
                  key={tier.tierKey}
                  type="button"
                  onClick={() => handleSelectTier(tier.tierKey)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-sky-50 text-[#0f2b5c] border-[#0f2b5c]/35 font-semibold'
                      : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200/80 font-medium'
                  }`}
                >
                  <span>{tier.tierLabel}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      isActive ? 'text-[#0f2b5c]/75' : 'text-slate-400'
                    }`}
                  >
                    ({tier.count})
                  </span>
                </button>
              );
            })}
            {activeFormatGroup.tiers.length > 1 && (
              <button
                type="button"
                onClick={() => handleSelectTier('all')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer border ${
                  selectedTierKey === 'all'
                    ? 'bg-sky-50 text-[#0f2b5c] border-[#0f2b5c]/35 font-semibold'
                    : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200/80 font-medium'
                }`}
              >
                <span>ทั้งหมด</span>
                <span
                  className={`text-[10px] tabular-nums ${
                    selectedTierKey === 'all' ? 'text-[#0f2b5c]/75' : 'text-slate-400'
                  }`}
                >
                  ({activeFormatGroup.totalCount})
                </span>
              </button>
            )}
          </div>
        )}

        {/* Row 3: Store Filter Pills + Metric Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectStore('all')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer border ${
                selectedStore === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200/80'
              }`}
            >
              <span>ทุกห้าง</span>
            </button>
            {formatStores.map((st) => {
              const isActive = selectedStore === st.store;
              const dotColor = getStoreColor(st.store);
              return (
                <button
                  key={st.store}
                  type="button"
                  onClick={() => handleSelectStore(isActive ? 'all' : st.store)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/80'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span>{st.store}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      isActive ? 'text-white/70' : 'text-slate-400'
                    }`}
                  >
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {stats.canShowUnitMode && (
            <div
              role="group"
              aria-label="เลือกโหมดราคา"
              className="inline-flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/70 shrink-0"
            >
              <button
                type="button"
                onClick={() => setMetricMode('promo')}
                aria-pressed={effectiveMetricMode === 'promo'}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                  effectiveMetricMode === 'promo'
                    ? 'bg-white text-[#0f2b5c] font-semibold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 font-medium'
                }`}
              >
                ราคาโปรจริง
              </button>
              <button
                type="button"
                onClick={() => setMetricMode('unit')}
                aria-pressed={effectiveMetricMode === 'unit'}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                  effectiveMetricMode === 'unit'
                    ? 'bg-white text-[#0f2b5c] font-semibold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 font-medium'
                }`}
              >
                ราคาต่อหน่วย
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty slice guard */}
      {points.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50/80 border border-slate-200/70 text-center space-y-2">
          <p className="text-xs text-slate-500">
            ไม่พบข้อมูลราคาที่ตรงกับตัวกรองที่เลือกในกลุ่มนี้
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedTierKey('all');
              setSelectedStore('all');
            }}
            className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-medium text-[#0f2b5c] cursor-pointer transition-colors"
          >
            แสดงทั้งหมดใน{activeFormatGroup.label}
          </button>
        </div>
      ) : (
        <>
          {/* 3. HIGH-PRECISION ZERO-OVERLAP SVG LINE CHART + DETAIL STRIP */}
          <div className="rounded-2xl bg-slate-50/75 border border-slate-200/75 p-3 sm:p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
              <span className="font-medium text-slate-600">
                {effectiveMetricMode === 'unit'
                  ? 'แนวโน้มราคาต่อหน่วย (บาท/ชิ้น)'
                  : 'แนวโน้มราคาโปรโมชั่นจริง (บาท)'}
              </span>
              <div className="flex items-center gap-3 text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-0 border-t border-dashed border-slate-400 inline-block" />
                  <span className="tabular-nums">
                    ราคากลาง {formatCompactBaht(stats.medianPrice)}
                  </span>
                </span>
                {points.length === 1 && (
                  <span className="text-[10px] text-slate-400">พบ 1 รอบในกลุ่มนี้</span>
                )}
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                className="w-full h-52 sm:h-56 min-w-[360px] select-none block"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                onMouseLeave={() => setHoveredIdx(null)}
                role="img"
                aria-label={`กราฟแนวโน้มราคา ${historyData.brand} ${activeFormatGroup.label}`}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0f2b5c" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#0f2b5c" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Y-Axis Horizontal Dashed Gridlines & Tick Labels */}
                {yTicks.map((tickVal, i) => {
                  const y = getY(tickVal);
                  return (
                    <g key={`ytick-${i}`}>
                      <line
                        x1={paddingLeft}
                        y1={y}
                        x2={svgWidth - paddingRight}
                        y2={y}
                        stroke={i === 0 ? '#cbd5e1' : '#e2e8f0'}
                        strokeWidth="1"
                        strokeDasharray={i === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={paddingLeft - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#64748b"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {formatCompactBaht(tickVal)}
                      </text>
                    </g>
                  );
                })}

                {/* Median Reference Dashed Line */}
                <line
                  x1={paddingLeft}
                  y1={medianY}
                  x2={svgWidth - paddingRight}
                  y2={medianY}
                  stroke="#94a3b8"
                  strokeWidth="1.25"
                  strokeDasharray="4 4"
                />
                <text
                  x={svgWidth - paddingRight - 4}
                  y={medianLabelY}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontWeight="600"
                  paintOrder="stroke"
                  stroke="#f8fafc"
                  strokeWidth="4"
                  strokeLinejoin="round"
                >
                  กลาง {formatCompactBaht(stats.medianPrice)}
                </text>

                {/* Area Gradient Fill */}
                {areaPoints && <polygon points={areaPoints} fill={`url(#${gradientId})`} />}

                {/* Main Trend Line */}
                {points.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#0f2b5c"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}

                {/* Vertical Crosshair Guideline on Hover / Pin */}
                {activeIdx !== null && points[activeIdx] && (
                  <line
                    x1={getX(activeIdx)}
                    y1={paddingTop}
                    x2={getX(activeIdx)}
                    y2={paddingTop + plotHeight}
                    stroke="#0f2b5c"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.35"
                    pointerEvents="none"
                  />
                )}

                {/* X-Axis Thinned Chronological Date Labels */}
                {xTickIndices.map((idx) => {
                  const x = getX(idx);
                  const anchor =
                    points.length === 1
                      ? 'middle'
                      : idx === 0
                      ? 'start'
                      : idx === points.length - 1
                      ? 'end'
                      : 'middle';
                  return (
                    <g key={`xtick-${idx}`}>
                      <line
                        x1={x}
                        y1={paddingTop + plotHeight}
                        x2={x}
                        y2={paddingTop + plotHeight + 4}
                        stroke="#cbd5e1"
                        strokeWidth="1"
                      />
                      <text
                        x={x}
                        y={paddingTop + plotHeight + 19}
                        textAnchor={anchor}
                        fill="#64748b"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {points[idx].shortDateLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Store-Colored Data Dots (No animate-ping or CSS scale on circles) */}
                {points.map((p, idx) => {
                  const cx = getX(idx);
                  const cy = getY(metricValues[idx]);
                  const dotColor = getStoreColor(p.store);
                  const isHovered = safeHoveredIdx === idx;
                  const isPinned = safePinnedIdx === idx;
                  const isActive = isHovered || isPinned;
                  const baseRadius = points.length > 18 ? 3.75 : 4.5;

                  return (
                    <g
                      key={`${p.id}-${idx}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setPinnedIdx((prev) => (prev === idx ? null : idx))}
                    >
                      {/* Invisible generous hit target for smooth hover & click */}
                      <circle cx={cx} cy={cy} r={14} fill="transparent" />

                      {/* Current Item Crisp Double-Ring Halo */}
                      {p.isCurrentItem && (
                        <>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={10.5}
                            fill="none"
                            stroke="#0f2b5c"
                            strokeWidth="1.5"
                            opacity="0.45"
                            pointerEvents="none"
                          />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={7.5}
                            fill="#ffffff"
                            stroke={dotColor}
                            strokeWidth="1.5"
                            pointerEvents="none"
                          />
                        </>
                      )}

                      {/* Active Hover / Pin Translucent Halo */}
                      {isActive && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={11.5}
                          fill={dotColor}
                          opacity="0.2"
                          pointerEvents="none"
                        />
                      )}

                      {/* Main Store-Colored Dot */}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isActive ? 6 : p.isCurrentItem ? 5 : baseRadius}
                        fill={dotColor}
                        stroke="#ffffff"
                        strokeWidth={isActive ? '2.25' : '1.75'}
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}

                {/* Anti-Overlap Value Labels Layer (rendered above all dots) */}
                {points.map((p, idx) => {
                  if (!visibleLabelIndices.has(idx)) return null;
                  const cx = getX(idx);
                  const cy = getY(metricValues[idx]);
                  const isActive = activeIdx === idx;
                  const isMin = idx === minIdx;
                  const labelY = cy - 11 < paddingTop + 2 ? cy + 19 : cy - 11;
                  const anchor =
                    cx < paddingLeft + 22
                      ? 'start'
                      : cx > svgWidth - paddingRight - 22
                      ? 'end'
                      : 'middle';
                  const fill = isActive ? '#0f2b5c' : isMin ? '#059669' : '#334155';

                  return (
                    <text
                      key={`lbl-${p.id}-${idx}`}
                      x={cx}
                      y={labelY}
                      textAnchor={anchor}
                      fill={fill}
                      fontSize={isActive ? '11' : '10'}
                      fontWeight={isActive || isMin ? '700' : '600'}
                      paintOrder="stroke"
                      stroke="#f8fafc"
                      strokeWidth="4"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    >
                      {formatCompactBaht(metricValues[idx])}
                    </text>
                  );
                })}
              </svg>
            </div>

            {/* 4. RICH FIXED-HEIGHT DETAIL STRIP */}
            <div className="min-h-[68px] px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              {displayPoint ? (
                <>
                  <div className="flex items-start gap-2.5 min-w-0">
                    <StoreLogo store={displayPoint.store} className="w-8 h-8 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: getStoreColor(displayPoint.store) }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-bold text-slate-900">
                          {displayPoint.store}
                        </span>
                        <span className="text-[11px] text-slate-400">·</span>
                        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{displayPoint.period || displayPoint.shortDateLabel}</span>
                        </span>
                        {safeHoveredIdx !== null ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-700 font-medium">
                            กำลังชี้
                          </span>
                        ) : safePinnedIdx !== null ? (
                          <button
                            type="button"
                            onClick={() => setPinnedIdx(null)}
                            className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-[#0f2b5c]/10 text-[#0f2b5c] hover:bg-[#0f2b5c]/15 font-medium cursor-pointer"
                            title="เลิกปักหมุดจุดนี้"
                          >
                            <Pin className="w-2.5 h-2.5" />
                            <span>ปักหมุด</span>
                            <X className="w-2.5 h-2.5 ml-0.5" />
                          </button>
                        ) : displayPoint.isCurrentItem ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#0f2b5c]/10 text-[#0f2b5c] font-medium">
                            รายการที่เปิดอยู่
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium">
                            รอบล่าสุด
                          </span>
                        )}
                      </div>
                      <p
                        className="text-xs text-slate-700 font-medium truncate"
                        title={displayPoint.itemName}
                      >
                        {displayPoint.itemName}
                      </p>
                      {displayPoint.machanic && (
                        <p className="text-[11px] text-slate-400 truncate">
                          กลไกโปร: {displayPoint.machanic}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center gap-1 shrink-0 pl-10 sm:pl-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-base sm:text-lg font-bold text-[#0f2b5c] tabular-nums">
                        ฿{formatPriceFull(displayPoint.proPrice)}
                      </span>
                      {displayPoint.retailPrice !== null &&
                        displayPoint.retailPrice > displayPoint.proPrice && (
                          <span className="text-xs text-slate-400 line-through tabular-nums">
                            ฿{formatPriceFull(displayPoint.retailPrice)}
                          </span>
                        )}
                      {displayPoint.discount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-600 border border-rose-200/70 tabular-nums">
                          -{Number(displayPoint.discount.toFixed(1))}%
                        </span>
                      )}
                    </div>
                    {displayPoint.packSize > 1 && displayPoint.unitPrice !== null && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        ฿{displayPoint.unitPrice.toFixed(2)}/ชิ้น (แพ็ก {displayPoint.packSize})
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-xs text-slate-400 w-full text-center my-auto">
                  เลื่อนเมาส์หรือคลิกจุดบนกราฟเพื่อดูรายละเอียดแต่ละรอบโปรโมชั่น
                </span>
              )}
            </div>
          </div>

          {/* 5. COMPACT 4-CARD APPLES-TO-APPLES SUMMARY STRIP */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-50/55 border border-emerald-200/70 space-y-0.5">
              <span className="text-[11px] font-medium text-emerald-800 block">
                ต่ำสุดที่เคยเจอ
              </span>
              <div className="text-base sm:text-lg font-bold text-emerald-700 tabular-nums leading-tight">
                ฿{formatPriceFull(stats.minPrice)}
                {unitSuffix && (
                  <span className="text-[11px] font-normal text-emerald-600">{unitSuffix}</span>
                )}
              </div>
              <span className="text-[11px] text-emerald-700/80 block truncate">
                {stats.minPoint?.store || '-'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/85 border border-slate-200/75 space-y-0.5">
              <span className="text-[11px] font-medium text-slate-500 block">
                ราคากลาง (Median)
              </span>
              <div className="text-base sm:text-lg font-bold text-slate-900 tabular-nums leading-tight">
                ฿{formatPriceFull(stats.medianPrice)}
                {unitSuffix && (
                  <span className="text-[11px] font-normal text-slate-500">{unitSuffix}</span>
                )}
              </div>
              <span className="text-[11px] text-slate-400 block truncate">
                จาก {points.length} รอบในกลุ่มนี้
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/85 border border-slate-200/75 space-y-0.5">
              <span className="text-[11px] font-medium text-slate-500 block">สูงสุด</span>
              <div className="text-base sm:text-lg font-bold text-slate-800 tabular-nums leading-tight">
                ฿{formatPriceFull(stats.maxPrice)}
                {unitSuffix && (
                  <span className="text-[11px] font-normal text-slate-500">{unitSuffix}</span>
                )}
              </div>
              <span className="text-[11px] text-slate-400 block truncate">
                {stats.maxPoint?.store || '-'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#0f2b5c]/[0.03] border border-[#0f2b5c]/15 space-y-0.5">
              <span className="text-[11px] font-medium text-[#0f2b5c]/80 block">ราคาล่าสุด</span>
              <div className="text-base sm:text-lg font-bold text-[#0f2b5c] tabular-nums leading-tight">
                ฿{formatPriceFull(stats.latestPrice)}
                {unitSuffix && (
                  <span className="text-[11px] font-normal text-[#0f2b5c]/70">{unitSuffix}</span>
                )}
              </div>
              <span
                className={`text-[11px] block truncate tabular-nums ${
                  stats.deltaFromPrev !== null && stats.deltaFromPrev < -0.005
                    ? 'text-emerald-600 font-medium'
                    : stats.deltaFromPrev !== null && stats.deltaFromPrev > 0.005
                    ? 'text-rose-600 font-medium'
                    : 'text-slate-400'
                }`}
              >
                {stats.deltaFromPrev === null
                  ? 'รอบแรกในกลุ่ม'
                  : Math.abs(stats.deltaFromPrev) < 0.01
                  ? 'เท่าเดิมจากรอบก่อน'
                  : stats.deltaFromPrev < 0
                  ? `ถูกกว่าเดิม ฿${formatPriceFull(Math.abs(stats.deltaFromPrev))}`
                  : `สูงกว่าเดิม ฿${formatPriceFull(stats.deltaFromPrev)}`}
              </span>
            </div>
          </div>

          {/* 6. DETAILED CHRONOLOGICAL HISTORY TABLE */}
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  ประวัติรอบโปรโมชั่น ({points.length} รายการ)
                </span>
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  คลิกแถวเพื่อปักหมุดบนกราฟ
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSortNewestFirst((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-600 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                <span>{sortNewestFirst ? 'ล่าสุดก่อน' : 'เก่าสุดก่อน'}</span>
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200/80 divide-y divide-slate-100">
              <div className="sticky top-0 z-10 grid grid-cols-12 gap-2 px-3 py-2 bg-slate-50/95 backdrop-blur-xs text-[11px] font-semibold text-slate-500 border-b border-slate-200/70">
                <div className="col-span-3">ช่วงโปร</div>
                <div className="col-span-3">ห้าง</div>
                <div className="col-span-3 sm:col-span-4">สินค้า &amp; กลไก</div>
                <div className="col-span-3 sm:col-span-2 text-right">ราคาโปร</div>
              </div>

              {tableRows.map(({ point: p, origIdx }) => {
                const isPinned = safePinnedIdx === origIdx;
                const isHovered = safeHoveredIdx === origIdx;
                const isMin = origIdx === minIdx;

                return (
                  <button
                    key={`${p.id}-${origIdx}`}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(origIdx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setPinnedIdx((prev) => (prev === origIdx ? null : origIdx))}
                    className={`w-full text-left grid grid-cols-12 gap-2 items-center px-3 py-2 text-xs transition-colors cursor-pointer ${
                      isPinned
                        ? 'bg-sky-50/90'
                        : isHovered
                        ? 'bg-slate-50/95'
                        : 'bg-white hover:bg-slate-50/75'
                    }`}
                  >
                    {/* Period */}
                    <div className="col-span-3 min-w-0">
                      <span className="font-semibold text-slate-800 block truncate">
                        {p.shortDateLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate" title={p.period}>
                        {p.period}
                      </span>
                    </div>

                    {/* Store */}
                    <div className="col-span-3 min-w-0 flex items-center gap-1.5">
                      <StoreLogo store={p.store} className="w-5 h-5 shrink-0" />
                      <span className="font-medium text-slate-700 truncate">{p.store}</span>
                    </div>

                    {/* Product & Mechanic */}
                    <div className="col-span-3 sm:col-span-4 min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-slate-700 truncate" title={p.itemName}>
                          {p.itemName}
                        </span>
                        {p.isCurrentItem && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0f2b5c]/10 text-[#0f2b5c] text-[9px] font-semibold shrink-0">
                            กำลังดู
                          </span>
                        )}
                      </div>
                      {p.machanic && (
                        <span
                          className="text-[10px] text-slate-400 block truncate"
                          title={p.machanic}
                        >
                          {p.machanic}
                        </span>
                      )}
                    </div>

                    {/* Retail -> Pro Price (-X%) */}
                    <div className="col-span-3 sm:col-span-2 text-right shrink-0">
                      <div className="flex items-baseline justify-end gap-1 flex-wrap">
                        {p.retailPrice !== null && p.retailPrice > p.proPrice && (
                          <>
                            <span className="text-[10px] text-slate-400 line-through tabular-nums">
                              ฿{formatPriceFull(p.retailPrice)}
                            </span>
                            <span className="text-[10px] text-slate-300" aria-hidden="true">
                              →
                            </span>
                          </>
                        )}
                        <span
                          className={`font-bold tabular-nums ${
                            isMin ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          ฿{formatPriceFull(p.proPrice)}
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-1 mt-0.5">
                        {p.discount > 0 && (
                          <span className="text-[10px] font-semibold text-rose-600 tabular-nums">
                            -{Number(p.discount.toFixed(1))}%
                          </span>
                        )}
                        {p.packSize > 1 && p.unitPrice !== null && (
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            ฿{p.unitPrice.toFixed(1)}/ชิ้น
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
