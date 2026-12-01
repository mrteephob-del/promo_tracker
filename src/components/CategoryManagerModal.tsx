'use client';

import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, FolderPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { getAllCategories, addCustomCategory, removeCustomCategory, CustomCategoryConfig } from '@/lib/categories';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCategoriesChanged?: () => void;
}

const PRESET_ICONS = ['🧃', '🥤', '🍪', '🍫', '🥫', '🧴', '🧼', '🧻', '🍞', '🧀', '🥩', '🐟', '🍚', '🍼', '🧊', '✨'];

export default function CategoryManagerModal({
  isOpen,
  onClose,
  onCategoriesChanged,
}: CategoryManagerModalProps) {
  const [categories, setCategories] = useState<CustomCategoryConfig[]>([]);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🧃');
  const [sheetName, setSheetName] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const refreshList = () => {
    setCategories(getAllCategories());
  };

  useEffect(() => {
    if (isOpen) {
      refreshList();
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!name.trim()) {
      setErrorMsg('กรุณากรอกชื่อหมวดหมู่');
      return;
    }

    const cleanSheet = sheetName.trim().toUpperCase() || name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) || 'CUSTOM';

    try {
      addCustomCategory({
        id: name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20),
        name: name.trim(),
        icon: icon.trim() || '📦',
        sheetName: cleanSheet,
        description: description.trim() || `หมวดหมู่ ${name.trim()}`,
      });

      setName('');
      setSheetName('');
      setDescription('');
      setSuccessMsg(`เพิ่มหมวดหมู่ "${name.trim()}" สำเร็จเรียบร้อย`);
      refreshList();
      if (onCategoriesChanged) onCategoriesChanged();
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดในการเพิ่มหมวดหมู่');
    }
  };

  const handleDelete = (id: string, catName: string) => {
    if (confirm(`คุณต้องการลบหมวดหมู่ "${catName}" ใช่หรือไม่?`)) {
      removeCustomCategory(id);
      refreshList();
      setSuccessMsg(`ลบหมวดหมู่ "${catName}" เรียบร้อยแล้ว`);
      if (onCategoriesChanged) onCategoriesChanged();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg font-bold shadow-2xs">
              <FolderPlus className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900">
                จัดการหมวดหมู่สินค้า (Custom Categories)
              </h3>
              <p className="text-xs text-slate-500">
                เพิ่มหมวดหมู่สินค้าใหม่เพื่อให้รองรับการสแกนและการวิเคราะห์โปรโมชั่น
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            title="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Status Alerts */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form to Add New Category */}
          <form onSubmit={handleAdd} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-amber-600" />
              <span>เพิ่มหมวดหมู่สินค้าใหม่</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Category Name */}
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600">ชื่อหมวดหมู่ *</label>
                <input
                  type="text"
                  placeholder="เช่น เครื่องดื่ม & นม, ขนมขบเคี้ยว"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  required
                />
              </div>

              {/* Icon / Emoji */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">ไอคอน Emoji</label>
                <input
                  type="text"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-center font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  maxLength={4}
                />
              </div>
            </div>

            {/* Quick Icon Selector */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-slate-400 font-bold">เลือกไอคอนเร็ว:</span>
              {PRESET_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setIcon(emoji)}
                  className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center transition-all cursor-pointer ${
                    icon === emoji ? 'bg-amber-400 scale-110 shadow-xs' : 'bg-white hover:bg-slate-200/60 border border-slate-200/60'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Sheet Tab Name */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">ชื่อแท็บใน Google Sheets</label>
                <input
                  type="text"
                  placeholder="เช่น BEVERAGE (เว้นว่างได้)"
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                />
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">คำอธิบาย / แบรนด์ตัวอย่าง</label>
                <input
                  type="text"
                  placeholder="เช่น โออิชิ, อิชิตัน, แลคตาซอย"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-black text-white text-xs font-black rounded-xl transition-all shadow-sm hover:shadow flex items-center justify-center gap-1.5 cursor-pointer mt-2"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              <span>บันทึกหมวดหมู่ใหม่</span>
            </button>
          </form>

          {/* List of Registered Categories */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
              หมวดหมู่ทั้งหมดในระบบ ({categories.length} หมวดหมู่)
            </h4>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-lg shrink-0">
                      {cat.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-xs sm:text-sm text-slate-900 truncate">
                          {cat.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-mono font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          แท็บ: {cat.sheetName}
                        </span>
                        {cat.isCustom ? (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-md font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            กำหนดเอง
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-md font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            ระบบเริ่มต้น
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  {cat.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDelete(cat.id, cat.name)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      title="ลบหมวดหมู่นี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            หมวดหมู่ที่เพิ่มจะแสดงในหน้าสแกนและตัวกรอง Dashboard ทันที
          </span>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
          >
            เสร็จสิ้น
          </button>
        </div>
      </div>
    </div>
  );
}
