'use client';

import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  History,
  Image as ImageIcon,
  Tag,
  ZoomIn,
} from 'lucide-react';
import StoreLogo from '@/components/StoreLogo';
import { formatPeriodDisplay } from '@/lib/calc';
import { SearchableProduct } from '@/lib/search';

export interface SearchResultCardProps {
  item: SearchableProduct;
  index: number;
  viewMode: 'list' | 'grid';
  query: string;
  onPreviewImage: (url: string, title: string) => void;
  onShowPriceHistory: (item: SearchableProduct) => void;
  onCompareCrossStore: (item: SearchableProduct) => void;
}

/**
 * แปลง URL รูปภาพจาก Google Drive ให้เป็นลิงก์ thumbnail ที่โหลดได้เร็ว
 * หากเป็น URL ทั่วไปหรือ path ในเครื่องจะคืนค่าเดิมตรงๆ
 */
export function getGoogleDriveThumbUrl(url?: string, size: string = 'w400'): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const pathMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)
    || trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch && pathMatch[1]) {
    return `https://drive.google.com/thumbnail?id=${pathMatch[1]}&sz=${size}`;
  }

  const queryMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryMatch && queryMatch[1]) {
    return `https://drive.google.com/thumbnail?id=${queryMatch[1]}&sz=${size}`;
  }

  return trimmed;
}

/**
 * เน้นคำค้นหาภายในข้อความด้วยไฮไลต์สีอ่อนแบบสบายตา
 */
export function HighlightText({ text, query }: { text: string; query: string }) {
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
            className="bg-amber-100/80 text-slate-900 rounded px-0.5"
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

function buildMetaExtras(item: SearchableProduct): string[] {
  const extras: string[] = [];

  if (item.packSize !== undefined && item.packSize !== null && String(item.packSize).trim() !== '') {
    const rawPack = String(item.packSize).trim();
    const numPack = Number(rawPack);
    if (!Number.isNaN(numPack)) {
      if (numPack > 1) {
        extras.push(`แพ็ก ${numPack}`);
      }
    } else if (rawPack !== '-' && rawPack !== '1') {
      extras.push(rawPack);
    }
  }

  const color = (item.color || '').trim();
  if (color && color !== '-' && color !== 'ไม่ระบุ' && color.toLowerCase() !== 'null') {
    extras.push(color);
  }

  return extras;
}

export default function SearchResultCard({
  item,
  index,
  viewMode,
  query,
  onPreviewImage,
  onShowPriceHistory,
  onCompareCrossStore,
}: SearchResultCardProps) {
  const [failedThumbUrl, setFailedThumbUrl] = useState<string | null>(null);

  const thumbUrl = getGoogleDriveThumbUrl(item.imageUrl, 'w400');
  const canShowImage = Boolean(thumbUrl) && failedThumbUrl !== thumbUrl;

  const proNum = parseFloat(item.proPrice || '');
  const retailNum = parseFloat(item.retailPrice || '');
  const hasRetailStrike =
    Boolean(item.retailPrice) &&
    !Number.isNaN(retailNum) &&
    !Number.isNaN(proNum) &&
    retailNum > proNum;

  const packNum = Number(item.packSize);
  const showUnitPrice =
    item.unitPrice !== null &&
    item.unitPrice !== undefined &&
    !Number.isNaN(item.unitPrice) &&
    item.unitPrice > 0 &&
    !Number.isNaN(packNum) &&
    packNum > 1;

  const metaExtras = buildMetaExtras(item);

  const rawPromo = (item.machanic || item.promotion || '').trim();
  const promoText = rawPromo && rawPromo !== '-' ? rawPromo : '';
  const periodText = item.period && item.period.trim() ? formatPeriodDisplay(item.period) : '';

  const storeName = (item.store || '').trim() || 'ไม่ระบุห้าง';
  const brandName = (item.brand || '').trim();
  const titleText = (item.itemName || '').trim() || '-';

  const handlePreview = () => {
    if (item.imageUrl && canShowImage) {
      onPreviewImage(item.imageUrl, titleText);
    }
  };

  const renderMetaLine = () => (
    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs leading-snug">
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <StoreLogo store={item.store} className="w-4 h-4 shrink-0" />
        <span className="font-semibold text-slate-700 truncate">{storeName}</span>
      </span>

      {brandName && (
        <>
          <span className="text-slate-300 select-none" aria-hidden="true">
            ·
          </span>
          <span className="font-semibold text-[#0f2b5c]">
            <HighlightText text={brandName} query={query} />
          </span>
        </>
      )}

      {metaExtras.map((extra, extraIdx) => (
        <React.Fragment key={`${extra}-${extraIdx}`}>
          <span className="text-slate-300 select-none" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-400">{extra}</span>
        </React.Fragment>
      ))}
    </div>
  );

  const renderPromoLine = (allowWrap: boolean) => {
    if (!promoText && !periodText) return null;

    return (
      <div
        className={`flex items-center flex-wrap ${
          allowWrap ? 'gap-x-2 gap-y-1' : 'sm:flex-nowrap gap-x-2 gap-y-0.5'
        } text-xs min-w-0`}
      >
        {promoText && (
          <span className="inline-flex items-center gap-1 text-slate-600 min-w-0">
            <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="line-clamp-1">
              <HighlightText text={promoText} query={query} />
            </span>
          </span>
        )}

        {promoText && periodText && (
          <span
            className={`text-slate-300 select-none shrink-0 ${allowWrap ? 'hidden' : 'hidden sm:inline'}`}
            aria-hidden="true"
          >
            ·
          </span>
        )}

        {periodText && (
          <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
            <Calendar className="w-3 h-3 text-slate-400/80 shrink-0" />
            <span className="truncate max-w-[200px]">{periodText}</span>
          </span>
        )}
      </div>
    );
  };

  if (viewMode === 'grid') {
    return (
      <article
        data-result-index={index + 1}
        className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)] transition-all overflow-hidden flex flex-col h-full"
      >
        {/* Top Thumbnail Preview */}
        <div className="relative aspect-[4/3] bg-slate-50 border-b border-slate-100 overflow-hidden shrink-0">
          {canShowImage ? (
            <button
              type="button"
              onClick={handlePreview}
              className="w-full h-full block relative group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2b5c]/40"
              title="คลิกเพื่อดูรูปขนาดใหญ่"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbUrl}
                alt={titleText}
                loading={index < 8 ? 'eager' : 'lazy'}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                onError={() => setFailedThumbUrl(thumbUrl)}
              />
              <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition-colors flex items-center justify-center">
                <span className="w-8 h-8 rounded-full bg-white/90 text-slate-700 shadow-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <ZoomIn className="w-4 h-4" />
                </span>
              </span>
            </button>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-1">
              <ImageIcon className="w-7 h-7 stroke-[1.5]" />
              <span className="text-[11px] text-slate-400">ไม่มีรูปภาพ</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 flex-1 flex flex-col gap-2">
          {renderMetaLine()}

          <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug line-clamp-2">
            <HighlightText text={titleText} query={query} />
          </h3>

          {renderPromoLine(true)}
        </div>

        {/* Footer: Price & Actions */}
        <div className="px-4 pb-4 pt-3 mt-auto border-t border-slate-100 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tight tabular-nums leading-none">
                ฿{item.proPrice || '-'}
              </span>
              {hasRetailStrike && (
                <span className="text-xs text-slate-400 line-through tabular-nums">
                  ฿{item.retailPrice}
                </span>
              )}
              {item.discPercent > 0 && (
                <span className="bg-rose-50 text-rose-600 border border-rose-200/70 text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums leading-tight">
                  -{item.discPercent}%
                </span>
              )}
            </div>

            {showUnitPrice && (
              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                ฿{item.unitPrice!.toFixed(2)}/ชิ้น
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onShowPriceHistory(item)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="ดูประวัติราคา"
            >
              <History className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>ประวัติราคา</span>
            </button>
            <button
              type="button"
              onClick={() => onCompareCrossStore(item)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0f2b5c]/8 hover:bg-[#0f2b5c] text-[#0f2b5c] hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="เทียบราคากับห้างอื่น"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>เทียบห้างอื่น</span>
            </button>
          </div>
        </div>
      </article>
    );
  }

  // List View
  return (
    <article
      data-result-index={index + 1}
      className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)] transition-all p-3.5 sm:p-4"
    >
      <div className="flex flex-col md:flex-row md:items-center gap-3.5 sm:gap-4">
        {/* Left + Center: Thumbnail & Product Info */}
        <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
          {/* Square Thumbnail */}
          {canShowImage ? (
            <button
              type="button"
              onClick={handlePreview}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200/70 bg-slate-50 overflow-hidden shrink-0 relative group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2b5c]/40"
              title="คลิกเพื่อดูรูปขนาดใหญ่"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbUrl}
                alt={titleText}
                loading={index < 8 ? 'eager' : 'lazy'}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                onError={() => setFailedThumbUrl(thumbUrl)}
              />
              <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/25 transition-colors flex items-center justify-center">
                <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-xs" />
              </span>
            </button>
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200/70 bg-slate-50 flex items-center justify-center shrink-0 text-slate-300">
              <ImageIcon className="w-6 h-6 stroke-[1.5]" />
            </div>
          )}

          {/* Metadata Stack */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {renderMetaLine()}

            <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug line-clamp-2">
              <HighlightText text={titleText} query={query} />
            </h3>

            {renderPromoLine(false)}
          </div>
        </div>

        {/* Right: Price & Actions Column */}
        <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end justify-between gap-2.5 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 md:pl-4 shrink-0 md:min-w-[216px]">
          {/* Price Block */}
          <div className="flex items-baseline sm:flex-col sm:items-start md:items-end justify-between gap-1">
            <div className="flex items-center gap-1.5 flex-wrap md:justify-end">
              <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tight tabular-nums leading-none">
                ฿{item.proPrice || '-'}
              </span>
              {hasRetailStrike && (
                <span className="text-xs text-slate-400 line-through tabular-nums">
                  ฿{item.retailPrice}
                </span>
              )}
              {item.discPercent > 0 && (
                <span className="bg-rose-50 text-rose-600 border border-rose-200/70 text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums leading-tight">
                  -{item.discPercent}%
                </span>
              )}
            </div>

            {showUnitPrice && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                ฿{item.unitPrice!.toFixed(2)}/ชิ้น
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onShowPriceHistory(item)}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="ดูประวัติราคา"
            >
              <History className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>ประวัติราคา</span>
            </button>

            <button
              type="button"
              onClick={() => onCompareCrossStore(item)}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f2b5c]/8 hover:bg-[#0f2b5c] text-[#0f2b5c] hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="เทียบราคากับห้างอื่น"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>เทียบห้างอื่น</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
