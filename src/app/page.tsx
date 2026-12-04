'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import ImageUploader from '@/components/ImageUploader';
import PromotionCard from '@/components/PromotionCard';
import ImageModal from '@/components/ImageModal';
import SuccessModal from '@/components/SuccessModal';
import CategoryManagerModal from '@/components/CategoryManagerModal';
import { getAllCategories, CustomCategoryConfig } from '@/lib/categories';
import { PromotionItem, SheetRowData, PromoCategory, CATEGORIES } from '@/types';
import { CompressedImageResult } from '@/lib/image';
import { getBangkokTodayDMY, formatPrice } from '@/lib/calc';
import { checkDuplicatesClient, saveRowsClient } from '@/lib/client-api';
import {
  ArrowLeft,
  Plus,
  Save,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  RefreshCw,
  CheckCheck,
  Info,
  ChevronRight,
} from 'lucide-react';

export default function HomePage() {
  const [category, setCategory] = useState<PromoCategory>('coffee');
  const [allCategories, setAllCategories] = useState<CustomCategoryConfig[]>([]);
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [step, setStep] = useState<'upload' | 'review'>('upload');

  useEffect(() => {
    setAllCategories(getAllCategories());
    const handleUpdate = () => setAllCategories(getAllCategories());
    window.addEventListener('categories-updated', handleUpdate);
    return () => window.removeEventListener('categories-updated', handleUpdate);
  }, []);
  const [items, setItems] = useState<PromotionItem[]>([]);
  const [compressedImages, setCompressedImages] = useState<CompressedImageResult[]>([]);

  // Image Modal State
  const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  // Save & Status State
  const [saving, setSaving] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [saveSuccessData, setSaveSuccessData] = useState<{
    rowsAdded: number;
    sheetName?: string;
    spreadsheetUrl?: string;
    imageUrls?: string[];
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // เมื่อ Gemini สกัดข้อมูลเสร็จ
  const handleExtracted = (extractedItems: PromotionItem[], images: CompressedImageResult[]) => {
    setItems(extractedItems);
    setCompressedImages(images);
    setStep('review');
    // ตรวจสอบความซ้ำซ้อนและ Freq/Week กับ Google Sheet ทันที
    checkDuplicates(extractedItems);
  };

  // กรณีเลือกกรอกข้อมูลเอง
  const handleManualEntry = (store: string, channel: string, date: string) => {
    const isCoffee = category === 'coffee' || category === 'all';
    const newItem: PromotionItem = {
      id: `manual-${Date.now()}`,
      category: isCoffee ? 'coffee' : 'noodle',
      selected: true,
      date: date || getBangkokTodayDMY(),
      store: store || '7-11',
      brand: isCoffee ? 'เนสกาแฟ' : 'มาม่า',
      itemName: '',
      color: isCoffee ? 'แดง' : 'ซอง',
      packSize: isCoffee ? 40 : 1,
      bonusSachets: 0,
      promotion: 'ลดราคา',
      channel: channel || 'หน้าร้าน',
      freqWeek: 1,
      freqMonth: 1,
      subCategory: isCoffee ? 'กาแฟซอง' : 'บะหมี่กึ่งสำเร็จรูป',
      period: '',
      machanic: '',
      retailPrice: null,
      proPrice: null,
      confidence: 1.0,
      notes: 'เพิ่มด้วยตนเอง',
    };
    setItems([newItem]);
    setStep('review');
  };

  // ตรวจสอบข้อมูลซ้ำกับ Google Sheet ผ่าน /api/check
  const checkDuplicates = async (currentItems: PromotionItem[]) => {
    if (currentItems.length === 0) return;
    setCheckingDuplicates(true);
    setErrorMessage(null);

    try {
      if (category === 'all') {
        const coffeeItemsWithIdx = currentItems
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.category === 'coffee');
        const noodleItemsWithIdx = currentItems
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.category !== 'coffee');

        const toRow = (item: PromotionItem): SheetRowData => ({
          date: item.date,
          store: item.store,
          brand: item.brand,
          itemName: item.itemName,
          color: item.color,
          packSize: item.packSize,
          promotion: item.promotion,
          channel: item.channel,
          freqWeek: item.freqWeek,
          freqMonth: item.freqMonth || item.freqWeek,
          subCategory: item.subCategory,
          period: item.period,
          machanic: item.machanic,
          retailPrice: item.retailPrice,
          proPrice: item.proPrice,
        });

        const updatedItems = [...currentItems];

        if (coffeeItemsWithIdx.length > 0) {
          const prtRes = await checkDuplicatesClient(
            coffeeItemsWithIdx.map(({ item }) => toRow(item)),
            'PRT'
          );
          if (prtRes && prtRes.ok && Array.isArray(prtRes.results)) {
            coffeeItemsWithIdx.forEach(({ idx }, rIdx) => {
              const res = prtRes.results[rIdx];
              if (res) {
                updatedItems[idx] = {
                  ...updatedItems[idx],
                  freqWeek: res.freqWeek || updatedItems[idx].freqWeek,
                  freqMonth: res.freqMonth || res.freqWeek || updatedItems[idx].freqMonth || 1,
                  isDuplicate: res.isDuplicate,
                  duplicateReason: res.duplicateReason,
                };
              }
            });
          }
        }

        if (noodleItemsWithIdx.length > 0) {
          const noodleRes = await checkDuplicatesClient(
            noodleItemsWithIdx.map(({ item }) => toRow(item)),
            'NOODLE'
          );
          if (noodleRes && noodleRes.ok && Array.isArray(noodleRes.results)) {
            noodleItemsWithIdx.forEach(({ idx }, rIdx) => {
              const res = noodleRes.results[rIdx];
              if (res) {
                updatedItems[idx] = {
                  ...updatedItems[idx],
                  freqWeek: res.freqWeek || updatedItems[idx].freqWeek,
                  freqMonth: res.freqMonth || res.freqWeek || updatedItems[idx].freqMonth || 1,
                  isDuplicate: res.isDuplicate,
                  duplicateReason: res.duplicateReason,
                };
              }
            });
          }
        }

        setItems(updatedItems);
      } else {
        const sheetRows: SheetRowData[] = currentItems.map((item) => ({
          date: item.date,
          store: item.store,
          brand: item.brand,
          itemName: item.itemName,
          color: item.color,
          packSize: item.packSize,
          promotion: item.promotion,
          channel: item.channel,
          freqWeek: item.freqWeek,
          freqMonth: item.freqMonth || item.freqWeek,
          subCategory: item.subCategory,
          period: item.period,
          machanic: item.machanic,
          retailPrice: item.retailPrice,
          proPrice: item.proPrice,
        }));

        const data = await checkDuplicatesClient(sheetRows, CATEGORIES[category].sheetName);
        if (data && data.ok && Array.isArray(data.results)) {
          setItems((prev) =>
            prev.map((item, idx) => {
              const checkRes = data.results[idx];
              if (!checkRes) return item;
              return {
                ...item,
                freqWeek: checkRes.freqWeek || item.freqWeek,
                freqMonth: checkRes.freqMonth || checkRes.freqWeek || item.freqMonth || 1,
                isDuplicate: checkRes.isDuplicate,
                duplicateReason: checkRes.duplicateReason,
              };
            })
          );
        }
      }
    } catch (err) {
      console.warn('Check duplicates failed, continuing with client state', err);
    } finally {
      setCheckingDuplicates(false);
    }
  };

  // อัปเดตรายการ
  const handleUpdateItem = (updatedItem: PromotionItem) => {
    setItems((prev) => prev.map((it) => (it.id === updatedItem.id ? updatedItem : it)));
  };

  // ลบรายการ
  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  // เพิ่มแถวใหม่
  const handleAddNewRow = () => {
    const isCoffee = category === 'coffee' || (category === 'all' && items.length % 2 === 0);
    const newItem: PromotionItem = {
      id: `new-${Date.now()}`,
      category: isCoffee ? 'coffee' : 'noodle',
      selected: true,
      date: getBangkokTodayDMY(),
      store: '7-11',
      brand: isCoffee ? 'เนสกาแฟ' : 'มาม่า',
      itemName: '',
      color: isCoffee ? 'แดง' : 'ซอง',
      packSize: isCoffee ? 40 : 1,
      bonusSachets: 0,
      promotion: 'ลดราคา',
      channel: 'หน้าร้าน',
      freqWeek: 1,
      period: '',
      machanic: '',
      retailPrice: null,
      proPrice: null,
      confidence: 1.0,
      notes: 'เพิ่มเอง',
      subCategory: isCoffee ? 'กาแฟซอง' : 'บะหมี่กึ่งสำเร็จรูป',
    };
    setItems((prev) => [...prev, newItem]);
  };

  // เลือกทั้งหมด / ไม่เลือกทั้งหมด
  const handleToggleSelectAll = (select: boolean) => {
    setItems((prev) => prev.map((it) => ({ ...it, selected: select })));
  };

  // บันทึกลง Google Sheet ผ่าน /api/save
  const handleSaveToSheet = async () => {
    const selectedItems = items.filter((it) => it.selected);
    if (selectedItems.length === 0) {
      setErrorMessage('กรุณาเลือกรายการที่ต้องการบันทึกอย่างน้อย 1 รายการ');
      return;
    }

    // ตรวจสอบความถูกต้องเบื้องต้น
    for (const it of selectedItems) {
      if (!it.store || !it.brand || !it.itemName) {
        setErrorMessage(
          'กรุณากรอกข้อมูล ร้านค้า, แบรนด์, และชื่อสินค้า ให้ครบถ้วนสำหรับทุกรายการที่เลือก'
        );
        return;
      }
    }

    setSaving(true);
    setErrorMessage(null);

    try {
      // เตรียมรูปภาพ Base64
      const imagesPayload = compressedImages.map((img, idx) => ({
        id: `img-${idx}`,
        base64: img.base64,
        mimeType: img.mimeType,
        filename: `${itFileName(img.filename, selectedItems[0]?.store, selectedItems[0]?.brand, idx + 1)}`,
      }));

      // เตรียมข้อมูลแถวสำหรับ Sheet (A–N)
      const rowsPayload: SheetRowData[] = selectedItems.map((it, itemIdx) => {
        // ให้แน่ใจว่าแถวผูกกับ imageId ที่ถูกต้อง หรือใช้ภาพแรกเป็น fallback
        const targetImageId =
          it.imageId || (imagesPayload.length > 0 ? imagesPayload[itemIdx % imagesPayload.length].id : undefined);
        return {
          date: it.date,
          store: it.store,
          brand: it.brand,
          itemName: it.itemName,
          color: it.color,
          packSize: it.packSize,
          promotion: it.promotion,
          channel: it.channel,
          freqWeek: it.freqWeek || 1,
          freqMonth: it.freqMonth || it.freqWeek || 1,
          period: it.period,
          machanic: it.machanic,
          retailPrice: it.retailPrice !== null ? Number(formatPrice(it.retailPrice)) : null,
          proPrice: it.proPrice !== null ? Number(formatPrice(it.proPrice)) : null,
          subCategory: it.subCategory,
          isPredictedPeriod: it.isPredictedPeriod,
          imageUrl: it.imageUrl,
          imageId: targetImageId,
        };
      });

      if (category === 'all') {
        const coffeeIndices: number[] = [];
        const noodleIndices: number[] = [];
        selectedItems.forEach((it, idx) => {
          if (it.category === 'coffee') coffeeIndices.push(idx);
          else noodleIndices.push(idx);
        });

        const coffeeRows = coffeeIndices.map((i) => rowsPayload[i]);
        const noodleRows = noodleIndices.map((i) => rowsPayload[i]);

        let totalAdded = 0;
        const savedSheets: string[] = [];
        let finalSpreadsheetUrl = '';
        const allImageUrls: string[] = [];

        if (coffeeRows.length > 0) {
          const prtData = await saveRowsClient(coffeeRows, imagesPayload, 'PRT');
          if (!prtData || !prtData.ok) {
            throw new Error(prtData?.error || 'บันทึกกาแฟซองลงชีต PRT ล้มเหลว');
          }
          totalAdded += prtData.rowsAdded || coffeeRows.length;
          savedSheets.push('PRT');
          if (prtData.spreadsheetUrl) finalSpreadsheetUrl = prtData.spreadsheetUrl;
          if (prtData.imageUrls) allImageUrls.push(...prtData.imageUrls);
        }

        if (noodleRows.length > 0) {
          const noodleData = await saveRowsClient(noodleRows, imagesPayload, 'NOODLE');
          if (!noodleData || !noodleData.ok) {
            throw new Error(noodleData?.error || 'บันทึกบะหมี่/อาหารลงชีต NOODLE ล้มเหลว');
          }
          totalAdded += noodleData.rowsAdded || noodleRows.length;
          savedSheets.push('NOODLE');
          if (noodleData.spreadsheetUrl) finalSpreadsheetUrl = noodleData.spreadsheetUrl;
          if (noodleData.imageUrls) allImageUrls.push(...noodleData.imageUrls);
        }

        setSaveSuccessData({
          rowsAdded: totalAdded,
          sheetName: savedSheets.join(' และ '),
          spreadsheetUrl: finalSpreadsheetUrl,
          imageUrls: Array.from(new Set(allImageUrls)),
        });
      } else {
        const data = await saveRowsClient(
          rowsPayload,
          imagesPayload,
          CATEGORIES[category].sheetName
        );

        if (!data || !data.ok) {
          throw new Error(data?.error || 'การบันทึกลง Google Sheet ล้มเหลว');
        }

        setSaveSuccessData({
          rowsAdded: data.rowsAdded || rowsPayload.length,
          sheetName: data.sheetName || CATEGORIES[category].sheetName,
          spreadsheetUrl: data.spreadsheetUrl,
          imageUrls: data.imageUrls,
        });
      }
    } catch (err) {
      console.error('Save to sheet error:', err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล โปรดลองใหม่อีกครั้ง'
      );
    } finally {
      setSaving(false);
    }
  };

  // รีเซ็ตเพื่ออัปโหลดต่อ
  const handleUploadMore = () => {
    setSaveSuccessData(null);
    setItems([]);
    setCompressedImages([]);
    setStep('upload');
  };

  // Helper สร้างชื่อไฟล์ yyyymmdd_ร้าน_แบรนด์_ลำดับ.jpg
  const itFileName = (origName: string, store: string = 'Store', brand: string = 'Brand', seq: number) => {
    const now = new Date();
    const yyyymmdd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const cleanStore = store.replace(/\s+/g, '');
    const cleanBrand = brand.replace(/\s+/g, '');
    return `${yyyymmdd}_${cleanStore}_${cleanBrand}_${seq}.jpg`;
  };

  const selectedCount = items.filter((it) => it.selected).length;

  return (
    <>
      <Header />

      <main className="flex-1 w-full max-w-[1920px] mx-auto p-4 sm:p-6 lg:px-8 pb-24 space-y-6">
        {/* Category Switcher Tabs (ระบบสลับประเภทสินค้า - ดีไซน์ราชการ ขาว/ฟ้า/น้ำเงิน) */}
        <div className="flex flex-wrap p-1.5 bg-slate-200/90 border border-blue-200/70 rounded-2xl max-w-4xl mx-auto sm:mx-0 shadow-xs gap-1.5 items-center">
          <button
            type="button"
            onClick={() => {
              setCategory('coffee');
              if (step === 'upload') setItems([]);
            }}
            className={`flex-1 min-w-[125px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              category === 'coffee'
                ? 'bg-[#0f2b5c] text-white shadow-md border-b-2 border-sky-400'
                : 'text-slate-600 hover:text-blue-900 hover:bg-white/60'
            }`}
          >
            <span className="text-base">☕</span>
            <span>กาแฟซอง</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              category === 'coffee' ? 'bg-sky-500/25 text-sky-200 border border-sky-400/30' : 'bg-slate-300/80 text-slate-700'
            }`}>
              PRT
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCategory('noodle');
              if (step === 'upload') setItems([]);
            }}
            className={`flex-1 min-w-[170px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              category === 'noodle'
                ? 'bg-[#0f2b5c] text-white shadow-md border-b-2 border-sky-400'
                : 'text-slate-600 hover:text-blue-900 hover:bg-white/60'
            }`}
          >
            <span className="text-base">🍜</span>
            <span>บะหมี่ / โจ๊ก / ข้าวต้ม</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              category === 'noodle' ? 'bg-sky-500/25 text-sky-200 border border-sky-400/30' : 'bg-slate-300/80 text-slate-700'
            }`}>
              NOODLE
            </span>
          </button>

          {/* Custom Categories */}
          {allCategories.filter((c) => c.isCustom).map((customCat) => (
            <button
              key={customCat.id}
              type="button"
              onClick={() => {
                setCategory(customCat.id);
                if (step === 'upload') setItems([]);
              }}
              className={`flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                category === customCat.id
                  ? 'bg-[#0f2b5c] text-white shadow-md border-b-2 border-sky-400'
                : 'text-slate-600 hover:text-blue-900 hover:bg-white/60'
              }`}
            >
              <span className="text-base">{customCat.icon}</span>
              <span>{customCat.name}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                category === customCat.id ? 'bg-sky-500/25 text-sky-200 border border-sky-400/30' : 'bg-slate-300/80 text-slate-700'
              }`}>
                {customCat.sheetName}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setCategory('all');
              if (step === 'upload') setItems([]);
            }}
            className={`flex-1 min-w-[185px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              category === 'all'
                ? 'bg-[#0f2b5c] text-white shadow-md border-b-2 border-sky-400'
                : 'text-slate-600 hover:text-blue-900 hover:bg-white/60'
            }`}
          >
            <span className="text-base">⚡</span>
            <span>สแกนรวม (ทุกหมวดหมู่)</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              category === 'all' ? 'bg-sky-500/25 text-sky-200 border border-sky-400/30' : 'bg-slate-300/80 text-slate-700'
            }`}>
              ALL
            </span>
          </button>

          {/* Button to open Category Manager */}
          <button
            type="button"
            onClick={() => setIsCatModalOpen(true)}
            className="flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300/80 transition-all cursor-pointer shadow-2xs shrink-0"
            title="เพิ่มหรือจัดการหมวดหมู่สินค้าใหม่"
          >
            <Plus className="w-4 h-4 text-amber-600" />
            <span>เพิ่มหมวดหมู่</span>
          </button>
        </div>

        {step === 'upload' ? (
          /* Step 1: Uploading Images */
          <div className="space-y-6">
            <div className="text-white rounded-3xl p-6 sm:p-8 shadow-xl bg-gradient-to-r from-[#0a2342] via-[#0f2b5c] to-[#0284c7] border border-sky-900/40 relative overflow-hidden">
              <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky-500/20 border border-sky-400/30 backdrop-blur-md rounded-full text-xs font-bold text-sky-200 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-300 animate-pulse" />
                  <span>ระบบบริการบันทึกข้อมูล e-Service</span>
                </span>
                <span className="text-xs bg-[#081e3a] text-sky-200 border border-sky-400/30 px-3 py-1 rounded-full font-bold">
                  แท็บฐานข้อมูลกลาง: {CATEGORIES[category]?.sheetName || allCategories.find((c) => c.id === category)?.sheetName || category.toUpperCase()}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {category === 'all'
                  ? 'ระบบบันทึกและสแกนรวมทุกหมวดหมู่ (กาแฟ + บะหมี่ โจ๊ก ข้าวต้ม + อื่นๆ)'
                  : category === 'coffee'
                  ? 'ระบบบันทึกและตรวจสอบราคาโปรโมชั่นกาแฟซอง'
                  : category === 'noodle'
                  ? 'ระบบบันทึกและตรวจสอบราคาโปรโมชั่น บะหมี่ โจ๊ก ข้าวต้ม'
                  : `ระบบบันทึกและตรวจสอบราคาโปรโมชั่น ${allCategories.find((c) => c.id === category)?.name || category}`}
              </h1>
              <p className="text-sky-100/90 text-xs sm:text-sm mt-1.5 max-w-2xl leading-relaxed">
                {category === 'all'
                  ? 'ระบบสแกนและสกัดข้อมูลโปรโมชั่นทุกชนิดในใบปลิวหรือป้ายราคาในหน้าเดียว AI จะแยกประเภทและบันทึกลงชีต PRT (กาแฟ) และ NOODLE (บะหมี่/อาหาร) ให้อัตโนมัติ'
                  : category === 'coffee'
                  ? 'ระบบสกัดข้อมูลโปรโมชั่นของ 4 แบรนด์หลัก (เนสกาแฟ, มอคโคน่า, เบอร์ดี้, ซุปเปอร์) เพื่อติดตามราคาและโปรโมชั่นของแต่ละห้าง'
                  : category === 'noodle'
                  ? 'ระบบสกัดข้อมูลโปรโมชั่นบะหมี่กึ่งสำเร็จรูปทุกแบรนด์ โจ๊ก และข้าวต้ม เพื่อวิเคราะห์โครงสร้างราคาเปรียบเทียบ'
                  : (allCategories.find((c) => c.id === category)?.description || `ระบบสกัดข้อมูลโปรโมชั่นหมวดหมู่ ${category} และบันทึกลงชีตอัตโนมัติ`)}
              </p>
            </div>

            <ImageUploader
              category={category}
              onExtracted={handleExtracted}
              onManualEntry={handleManualEntry}
            />
          </div>
        ) : (
          /* Step 2: Review and Verification */
          <div className="space-y-6">
            {/* Top Navigation & Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-blue-200/80 shadow-md sticky top-20 z-30">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="p-2 text-slate-500 hover:text-[#0f2b5c] hover:bg-sky-50 rounded-xl transition-colors cursor-pointer"
                  title="ย้อนกลับไปหน้าอัปโหลด"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-[#0f2b5c]">
                    ตรวจสอบข้อมูลรายการ ({items.length} รายการ)
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    สแกนจาก {compressedImages.length} รูปภาพ • เลือกบันทึก <strong className="text-sky-700">{selectedCount}</strong> จาก {items.length} รายการ
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => checkDuplicates(items)}
                  disabled={checkingDuplicates || saving}
                  className="flex items-center gap-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
                  title="ตรวจสอบข้อมูลซ้ำกับใน Google Sheet"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${checkingDuplicates ? 'animate-spin text-sky-600' : 'text-sky-700'}`}
                  />
                  <span className="hidden sm:inline">ตรวจข้อมูลซ้ำ</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddNewRow}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-[#0f2b5c] border border-slate-200 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#0f2b5c]" />
                  <span>เพิ่มแถว</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveToSheet}
                  disabled={saving || selectedCount === 0}
                  className="flex items-center gap-2 px-4 py-2 bg-[#0f2b5c] hover:bg-[#163a75] active:bg-[#0a2342] text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-blue-950/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                      <span>กำลังบันทึกฐานข้อมูล...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 text-sky-300" />
                      <span>บันทึกลงฐานข้อมูล ({selectedCount})</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-rose-700 text-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-500 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Info Banner when fallback to manual */}
            {items.some((it) => it.confidence === 0 && it.notes?.includes('ไม่พบรายการ')) && (
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-2.5 text-blue-900 text-xs sm:text-sm">
                <Info className="w-5 h-5 flex-shrink-0 text-blue-700 mt-0.5" />
                <div>
                  <span className="font-bold">เปิดแบบฟอร์มกรอกข้อมูลอิเล็กทรอนิกส์ (Manual Entry):</span>{' '}
                  เนื่องจากในรูปภาพที่อัปโหลด ระบบตรวจไม่พบรายการโปรโมชั่นที่ตรงกับเงื่อนไข ระบบจึงเปิดแบบฟอร์มให้เจ้าหน้าที่กรอกข้อมูลด้วยตนเอง โดยสามารถกดปุ่ม &quot;ดูรูป&quot; เพื่อเทียบข้อมูลได้ทันที
                </div>
              </div>
            )}

            {/* Quick Actions (Select All / Unselect All) */}
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleSelectAll(true)}
                  className="text-sky-700 hover:text-sky-900 font-bold hover:underline cursor-pointer flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>เลือกทั้งหมด</span>
                </button>
                <span>|</span>
                <button
                  type="button"
                  onClick={() => handleToggleSelectAll(false)}
                  className="hover:underline cursor-pointer font-medium"
                >
                  ยกเลิกการเลือกทั้งหมด
                </button>
              </div>

              <span className="text-slate-500 font-medium">ช่องสีเหลืองคือช่องที่ AI ไม่มั่นใจ หรือเป็นค่าว่าง</span>
            </div>

            {/* Promotion Cards List */}
            {items.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-3xl border border-dashed border-blue-200 p-8 space-y-3">
                <FileSpreadsheet className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-700">
                  ไม่มีรายการโปรโมชั่น
                </h3>
                <p className="text-xs text-slate-400">
                  กดปุ่ม &quot;เพิ่มแถว&quot; ด้านบนเพื่อกรอกข้อมูลด้วยตนเอง
                </p>
                <button
                  type="button"
                  onClick={handleAddNewRow}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0f2b5c] hover:bg-[#163a75] text-white rounded-xl text-sm font-bold transition-colors cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>เพิ่มรายการใหม่</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {items.map((item, index) => (
                  <PromotionCard
                    key={item.id}
                    item={item}
                    index={index}
                    total={items.length}
                    onUpdate={handleUpdateItem}
                    onDelete={handleDeleteItem}
                    onViewImage={(url) => {
                      setModalImageUrl(url);
                      setIsImageModalOpen(true);
                    }}
                  />
                ))}
              </div>
            )}

            {/* Bottom Save Button for Mobile */}
            {items.length > 0 && (
              <div className="sm:hidden sticky bottom-4 z-20">
                <button
                  type="button"
                  onClick={handleSaveToSheet}
                  disabled={saving || selectedCount === 0}
                  className="w-full flex items-center justify-center gap-2 py-4 px-6 bg-emerald-600 active:bg-emerald-700 text-white font-medium rounded-2xl shadow-xl shadow-emerald-700/30 transition-all cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>กำลังบันทึกข้อมูล...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-5 h-5" />
                      <span>บันทึกลง Sheet ({selectedCount} แถว)</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Image Modal */}
      <ImageModal
        isOpen={isImageModalOpen}
        onClose={() => setIsImageModalOpen(false)}
        imageUrl={modalImageUrl}
      />

      {/* Success Modal */}
      <SuccessModal
        isOpen={!!saveSuccessData}
        rowsAdded={saveSuccessData?.rowsAdded || 0}
        sheetName={saveSuccessData?.sheetName}
        spreadsheetUrl={saveSuccessData?.spreadsheetUrl}
        imageUrls={saveSuccessData?.imageUrls}
        onUploadMore={handleUploadMore}
      />

      {/* Category Manager Modal */}
      <CategoryManagerModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        onCategoriesChanged={() => setAllCategories(getAllCategories())}
      />
    </>
  );
}

