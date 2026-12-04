'use client';

import React, { useState, useEffect } from 'react';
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
  Check,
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

        const targetSheetName =
          CATEGORIES[category]?.sheetName ||
          allCategories.find((c) => c.id === category)?.sheetName ||
          category.toUpperCase();
        const data = await checkDuplicatesClient(sheetRows, targetSheetName);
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
        const targetSheetName =
          CATEGORIES[category]?.sheetName ||
          allCategories.find((c) => c.id === category)?.sheetName ||
          category.toUpperCase();
        const data = await saveRowsClient(rowsPayload, imagesPayload, targetSheetName);

        if (!data || !data.ok) {
          throw new Error(data?.error || 'การบันทึกลง Google Sheet ล้มเหลว');
        }

        setSaveSuccessData({
          rowsAdded: data.rowsAdded || rowsPayload.length,
          sheetName: data.sheetName || targetSheetName,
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

  const handleSelectCategory = (nextCategory: PromoCategory) => {
    setCategory(nextCategory);
    if (step === 'upload') setItems([]);
  };

  const selectedCategoryLabel =
    category === 'coffee'
      ? 'กาแฟซอง'
      : category === 'noodle'
      ? 'บะหมี่ / โจ๊ก / ข้าวต้ม'
      : category === 'all'
      ? 'สแกนรวมทุกหมวด'
      : allCategories.find((c) => c.id === category)?.name || category;

  return (
    <>
      <Header />

      <div className="flex-1 bg-[#f8fafc]">
        <main
          className={`w-full ${
            step === 'upload' ? 'max-w-4xl' : 'max-w-5xl'
          } mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 sm:pb-16 space-y-6`}
        >
          {/* Compact Page Header & Minimal 2-Step Indicator */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                บันทึกโปรโมชั่น
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                หมวดที่เลือก:{' '}
                <span className="font-medium text-slate-700">{selectedCategoryLabel}</span>
                {category === 'all' && ' · แยกประเภทให้อัตโนมัติ'}
              </p>
            </div>

            <nav
              aria-label="ขั้นตอนการบันทึกโปรโมชั่น"
              className="inline-flex items-center gap-1.5 self-start sm:self-auto bg-white border border-slate-200/80 rounded-full p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-xs"
            >
              <button
                type="button"
                onClick={() => step === 'review' && setStep('upload')}
                disabled={step === 'upload'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
                  step === 'upload'
                    ? 'bg-[#0f2b5c]/8 text-[#0f2b5c] font-semibold cursor-default'
                    : 'text-slate-600 hover:text-[#0f2b5c] font-medium cursor-pointer'
                }`}
              >
                {step === 'review' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                <span>1. อัปโหลดรูป</span>
              </button>

              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${
                  step === 'review'
                    ? 'bg-[#0f2b5c]/8 text-[#0f2b5c] font-semibold'
                    : 'text-slate-400 font-medium'
                }`}
              >
                <span>2. ตรวจสอบและบันทึก</span>
              </span>
            </nav>
          </div>

          {/* Category Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="เลือกหมวดหมู่สินค้า"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 border border-slate-200/80 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={category === 'coffee'}
                onClick={() => handleSelectCategory('coffee')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  category === 'coffee'
                    ? 'bg-[#0f2b5c] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <span aria-hidden="true">☕</span>
                <span>กาแฟซอง</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={category === 'noodle'}
                onClick={() => handleSelectCategory('noodle')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  category === 'noodle'
                    ? 'bg-[#0f2b5c] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <span aria-hidden="true">🍜</span>
                <span>บะหมี่ / โจ๊ก / ข้าวต้ม</span>
              </button>

              {/* Custom Categories */}
              {allCategories
                .filter((c) => c.isCustom)
                .map((customCat) => (
                  <button
                    key={customCat.id}
                    type="button"
                    role="tab"
                    aria-selected={category === customCat.id}
                    onClick={() => handleSelectCategory(customCat.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                      category === customCat.id
                        ? 'bg-[#0f2b5c] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <span aria-hidden="true">{customCat.icon}</span>
                    <span>{customCat.name}</span>
                  </button>
                ))}

              <button
                type="button"
                role="tab"
                aria-selected={category === 'all'}
                onClick={() => handleSelectCategory('all')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  category === 'all'
                    ? 'bg-[#0f2b5c] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <span aria-hidden="true">⚡</span>
                <span>สแกนรวมทุกหมวด</span>
              </button>
            </div>

            {/* Button to open Category Manager */}
            <button
              type="button"
              onClick={() => setIsCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 hover:text-[#0f2b5c] bg-white hover:bg-slate-50 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer shrink-0"
              title="เพิ่มหรือจัดการหมวดหมู่สินค้าใหม่"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มหมวดหมู่</span>
            </button>
          </div>

          {step === 'upload' ? (
            /* Step 1: Uploading Images */
            <ImageUploader
              category={category}
              onExtracted={handleExtracted}
              onManualEntry={handleManualEntry}
            />
          ) : (
            /* Step 2: Review and Verification */
            <div className="space-y-5">
              {/* Calm Sticky Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/95 backdrop-blur-md px-4 py-3.5 sm:px-5 rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sticky top-20 z-30">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('upload')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition-colors cursor-pointer shrink-0"
                    title="ย้อนกลับไปหน้าอัปโหลด"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>ย้อนกลับ</span>
                  </button>

                  <div className="hidden sm:block w-px h-6 bg-slate-200/80" aria-hidden="true" />

                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                      ตรวจสอบรายการ ({items.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      จาก {compressedImages.length} รูปภาพ · เลือกบันทึก{' '}
                      <span className="font-semibold text-[#0f2b5c]">{selectedCount}</span> จาก{' '}
                      {items.length} รายการ
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => checkDuplicates(items)}
                    disabled={checkingDuplicates || saving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 text-xs sm:text-sm font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                    title="ตรวจสอบข้อมูลซ้ำกับใน Google Sheet"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-slate-500 ${checkingDuplicates ? 'animate-spin text-[#0f2b5c]' : ''}`}
                    />
                    <span className="hidden sm:inline">ตรวจข้อมูลซ้ำ</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddNewRow}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 text-xs sm:text-sm font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4 text-slate-500" />
                    <span>เพิ่มแถว</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveToSheet}
                    disabled={saving || selectedCount === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#0f2b5c] hover:bg-[#163a75] active:bg-[#0a2342] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>บันทึกข้อมูล ({selectedCount})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div className="p-3.5 bg-rose-50/90 border border-rose-200/80 rounded-2xl flex items-start gap-2.5 text-rose-700 text-sm">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-500 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Info Banner when fallback to manual */}
              {items.some((it) => it.confidence === 0 && it.notes?.includes('ไม่พบรายการ')) && (
                <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl flex items-start gap-2.5 text-slate-700 text-xs sm:text-sm shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <Info className="w-4 h-4 flex-shrink-0 text-[#0f2b5c] mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900">โหมดกรอกข้อมูลด้วยตนเอง:</span>{' '}
                    ไม่พบรายการโปรโมชั่นที่ตรงเงื่อนไขในรูปที่อัปโหลด สามารถกรอกรายละเอียดและกด
                    &quot;ดูรูป&quot; เพื่อเทียบข้อมูลได้ทันที
                  </div>
                </div>
              )}

              {/* Quick Actions (Select All / Unselect All) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleSelectAll(true)}
                    className="text-[#0f2b5c] hover:underline font-medium cursor-pointer inline-flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>เลือกทั้งหมด</span>
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => handleToggleSelectAll(false)}
                    className="hover:text-slate-700 hover:underline cursor-pointer font-medium"
                  >
                    ยกเลิกทั้งหมด
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                  <span>ช่องสีเหลืองคือข้อมูลที่ AI ไม่มั่นใจหรือเป็นค่าว่าง</span>
                </span>
              </div>

              {/* Promotion Cards List */}
              {items.length === 0 ? (
                <div className="text-center py-14 bg-white rounded-2xl border border-dashed border-slate-200 p-8 space-y-3">
                  <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="text-base font-semibold text-slate-800">
                    ยังไม่มีรายการโปรโมชั่น
                  </h3>
                  <p className="text-xs text-slate-500">
                    กดปุ่ม &quot;เพิ่มแถว&quot; ด้านบนเพื่อกรอกข้อมูลด้วยตนเอง
                  </p>
                  <button
                    type="button"
                    onClick={handleAddNewRow}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0f2b5c] hover:bg-[#163a75] text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer shadow-xs"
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
                <div className="sm:hidden sticky bottom-20 z-20">
                  <button
                    type="button"
                    onClick={handleSaveToSheet}
                    disabled={saving || selectedCount === 0}
                    className="w-full flex items-center justify-center gap-2 py-3.5 px-5 bg-[#0f2b5c] active:bg-[#0a2342] text-white font-semibold rounded-2xl shadow-lg shadow-slate-900/20 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>กำลังบันทึกข้อมูล...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        <span>บันทึกข้อมูล ({selectedCount} รายการ)</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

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

