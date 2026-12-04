'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PlusCircle, LayoutDashboard, Settings, Search } from 'lucide-react';
import ApiKeyModal from '@/components/ApiKeyModal';
import { prefetchSheetsLive } from '@/lib/sheet-cache';

export default function Header() {
  const pathname = usePathname();
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const navLinks: { href: string; label: string; shortLabel: string; icon: any; highlight?: boolean }[] = [
    { href: '/', label: 'บันทึกโปรโมชั่น', shortLabel: 'บันทึก', icon: PlusCircle },
    { href: '/search', label: 'ค้นหาสินค้า', shortLabel: 'ค้นหา', icon: Search, highlight: true },
    { href: '/dashboard', label: 'ศูนย์วิเคราะห์ข้อมูล', shortLabel: 'แดชบอร์ด', icon: LayoutDashboard },
  ];

  return (
    <>
      {/* MAIN NAVBAR */}
      <header className="sticky top-0 z-40 bg-[#0d2b5c] text-white border-b-2 border-sky-400 shadow-md">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 h-15 sm:h-17 flex items-center justify-between">
          {/* Custom System Logo & Brand */}
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#071a34] via-[#0f346b] to-[#0284c7] border border-sky-300/40 flex items-center justify-center shadow-lg shadow-blue-950/50 shrink-0 group-hover:scale-105 group-hover:border-sky-300/70 transition-all relative overflow-hidden">
              <svg
                viewBox="0 0 40 40"
                className="w-7 h-7 sm:w-8 sm:h-8"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                {/* AI Scanner Frame Corners */}
                <path
                  d="M6 12V8.5C6 7.12 7.12 6 8.5 6H12M28 6H31.5C32.88 6 34 7.12 34 8.5V12M34 28V31.5C34 32.88 32.88 34 31.5 34H28M12 34H8.5C7.12 34 6 32.88 6 31.5V28"
                  stroke="#7dd3fc"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity="0.7"
                />
                {/* Analytics Data Bars */}
                <rect x="11" y="22" width="4" height="8" rx="1.5" fill="#bae6fd" opacity="0.85" />
                <rect x="18" y="17" width="4" height="13" rx="1.5" fill="#38bdf8" />
                <rect x="25" y="12" width="4" height="18" rx="1.5" fill="#ffffff" />
                {/* Trend / Tracking Signal Line */}
                <path
                  d="M11 19L18 14L23 16L29.5 9.5"
                  stroke="#fbbf24"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Active Signal Node */}
                <circle cx="29.5" cy="9.5" r="2.6" fill="#fbbf24" stroke="#071a34" strokeWidth="1" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-sm sm:text-base text-white tracking-tight block leading-tight">
                  PromoTrack
                </span>
                <span className="hidden sm:inline text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-400/20 text-sky-200 border border-sky-300/30 tracking-wide">
                  ANALYTICS
                </span>
              </div>
              <span className="hidden sm:block text-[11px] text-sky-200/90 font-medium leading-tight mt-0.5">
                ระบบติดตามและวิเคราะห์โปรโมชั่นคู่แข่ง
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-1.5 sm:gap-2">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
              const isHighlight = item.highlight;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onMouseEnter={() => {
                    if (item.href === '/search' || item.href === '/dashboard') {
                      prefetchSheetsLive();
                    }
                  }}
                  onFocus={() => {
                    if (item.href === '/search' || item.href === '/dashboard') {
                      prefetchSheetsLive();
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    isActive
                      ? 'bg-sky-600 text-white shadow-sm border-b-2 border-sky-200 font-bold'
                      : isHighlight
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-md shadow-orange-950/40 border border-amber-300/50 font-black'
                      : 'text-sky-100 hover:bg-blue-900/70 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : isHighlight ? 'text-amber-100' : 'text-sky-300'}`} />
                  <span>{item.label}</span>
                  {isHighlight && !isActive && (
                    <span className="text-[9px] bg-white/25 text-white px-1.5 py-0.2 rounded-full font-black">
                      ใหม่
                    </span>
                  )}
                </Link>
              );
            })}

            {/* Settings Gear Icon Button */}
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="p-2.5 rounded-xl transition-all bg-[#081e3a] hover:bg-blue-900 text-sky-200 hover:text-white border border-sky-400/40 cursor-pointer ml-1.5 group"
              title="ตั้งค่าระบบ (API Key)"
              aria-label="ตั้งค่าระบบ"
            >
              <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-sky-200 group-hover:text-white group-hover:rotate-45 transition-transform duration-300" />
            </button>
          </div>

          {/* Mobile Right Quick Action (Settings Gear) */}
          <div className="md:hidden flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="p-2 rounded-xl text-sky-100 bg-[#081e3a] hover:bg-blue-900 border border-sky-400/40 transition-colors cursor-pointer"
              title="ตั้งค่าระบบ"
              aria-label="ตั้งค่าระบบ"
            >
              <Settings className="w-4 h-4 text-sky-200" />
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0d2b5c]/95 backdrop-blur-md border-t border-sky-900/60 py-1.5 px-2 flex items-center justify-around shadow-2xl pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {navLinks.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          const isHighlight = item.highlight;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isHighlight
                  ? 'text-amber-300 font-black'
                  : isActive
                  ? 'text-sky-300 font-bold'
                  : 'text-sky-200/60 hover:text-white font-medium'
              }`}
            >
              <div className={`p-1 rounded-lg transition-colors ${
                isHighlight ? 'bg-amber-500/20 text-amber-300' : isActive ? 'bg-sky-500/20 text-sky-300' : ''
              }`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5 leading-none font-bold">
                {item.shortLabel}
              </span>
            </Link>
          );
        })}
      </nav>

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
      />
    </>
  );
}
