'use client';

import React from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import { Search, LayoutDashboard, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/80 shadow-xs max-w-md w-full text-center space-y-5">
          <div className="text-5xl font-black text-[#0f2b5c] tracking-tight">404</div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">ไม่พบหน้าที่คุณต้องการ</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              หน้านี้อาจถูกย้ายหรือลบออกแล้ว สามารถเลือกไปยังหน้าหลักของระบบได้ด้านล่าง
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Link
              href="/dashboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0f2b5c] hover:bg-blue-950 text-white text-xs font-bold transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>ศูนย์วิเคราะห์ข้อมูล</span>
            </Link>
            <Link
              href="/search"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors"
            >
              <Search className="w-4 h-4" />
              <span>ค้นหาสินค้า</span>
            </Link>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>หน้าแรก</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
