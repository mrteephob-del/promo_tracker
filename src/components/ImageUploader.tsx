'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  UploadCloud,
  Camera,
  Image as ImageIcon,
  Trash2,
  Sparkles,
  Edit3,
  Store,
  Calendar,
  Share2,
  AlertCircle,
  Loader2,
  KeyRound,
  Crop,
  CheckCircle2,
  Clock,
  Plus,
  Zap,
} from 'lucide-react';
import ApiKeyModal from '@/components/ApiKeyModal';
import ImageCropModal from '@/components/ImageCropModal';
import StoreLogo from '@/components/StoreLogo';
import {
  TRACKED_STORES,
  TRACKED_CHANNELS,
  PromotionItem,
  PromoCategory,
  AiModelMode,
} from '@/types';
import { compressImage, CompressedImageResult } from '@/lib/image';
import { getBangkokTodayYMD, convertYMDtoDMY } from '@/lib/calc';
import { extractPromotionClient } from '@/lib/client-api';

interface ImageUploaderProps {
  category: PromoCategory;
  onExtracted: (items: PromotionItem[], images: CompressedImageResult[]) => void;
  onManualEntry: (store: string, channel: string, date: string) => void;
}

export default function ImageUploader({ category, onExtracted, onManualEntry }: ImageUploaderProps) {
  const [selectedStore, setSelectedStore] = useState<string>('auto');
  const [selectedChannel, setSelectedChannel] = useState<string>('หน้าร้าน');
  const [recordDateYMD, setRecordDateYMD] = useState<string>(getBangkokTodayYMD());
  const [modelMode, setModelMode] = useState<AiModelMode>('pro');

  const [images, setImages] = useState<CompressedImageResult[]>([]);
  const [compressing, setCompressing] = useState<boolean>(false);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState<boolean>(false);
  const [selectedCropIndex, setSelectedCropIndex] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Batch Image Queue State: ติดตามสถานะของแต่ละรูปในคิวแบบเรียลไทม์
  const [imageStatuses, setImageStatuses] = useState<Record<number, {
    status: 'waiting' | 'scanning' | 'done' | 'error';
    count: number;
    error?: string;
  }>>({});
  const cancelBatchRef = useRef<boolean>(false);

  const completedCount = useMemo(() => {
    return Object.values(imageStatuses).filter((s) => s.status === 'done' || s.status === 'error').length;
  }, [imageStatuses]);

  const totalDealsFound = useMemo(() => {
    return Object.values(imageStatuses).reduce((acc, curr) => acc + (curr.count || 0), 0);
  }, [imageStatuses]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // จัดการการเลือกรูปภาพ
  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setError(null);
    setCompressing(true);

    try {
      const newImages: CompressedImageResult[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImage(file, 2400, 0.90);
        newImages.push(compressed);
      }
      setImages((prev) => [...prev, ...newImages]);
    } catch (err) {
      setError('เกิดข้อผิดพลาดในการประมวลผลรูปภาพ โปรดลองใหม่อีกครั้ง');
    } finally {
      setCompressing(false);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
    setImageStatuses({});
  };

  const clearImages = () => {
    setImages([]);
    setImageStatuses({});
    setError(null);
  };

  const openCropModal = (index: number) => {
    if (index >= 0 && index < images.length) {
      setSelectedCropIndex(index);
      setIsCropModalOpen(true);
    }
  };

  const handleApplyCrop = (croppedImage: CompressedImageResult, mode: 'replace' | 'add') => {
    if (mode === 'replace') {
      setImages((prev) =>
        prev.map((img, i) => (i === selectedCropIndex ? croppedImage : img))
      );
    } else {
      setImages((prev) => [...prev, croppedImage]);
    }
  };

  const handleResetOriginal = (idx: number) => {
    setImages((prev) =>
      prev.map((img, i) => {
        if (i !== idx || !img.originalDataUrl) return img;
        return {
          ...img,
          dataUrl: img.originalDataUrl,
          base64: img.originalDataUrl.split(',')[1] || '',
          isCropped: false,
        };
      })
    );
  };

  // วิเคราะห์รูปภาพด้วย Gemini
  const handleAnalyze = async () => {
    if (images.length === 0) {
      setError('กรุณาเลือกหรือถ่ายรูปโปรโมชั่นอย่างน้อย 1 รูป');
      return;
    }

    setAnalyzing(true);
    setError(null);
    cancelBatchRef.current = false;

    // เริ่มต้นสถานะทุกรูปเป็น waiting
    const initialStatuses: Record<number, { status: 'waiting' | 'scanning' | 'done' | 'error'; count: number; error?: string }> = {};
    for (let i = 0; i < images.length; i++) {
      initialStatuses[i] = { status: 'waiting', count: 0 };
    }
    setImageStatuses(initialStatuses);

    const allItems: PromotionItem[] = [];
    const errors: string[] = [];
    const recordDateDMY = convertYMDtoDMY(recordDateYMD);

    try {
      for (let i = 0; i < images.length; i++) {
        if (cancelBatchRef.current) {
          break;
        }

        setImageStatuses((prev) => ({
          ...prev,
          [i]: { status: 'scanning', count: 0 },
        }));

        setAnalysisProgress(`กำลังวิเคราะห์รูปที่ ${i + 1} จาก ${images.length}...`);
        const img = images[i];

        try {
          const data = await extractPromotionClient({
            imageBase64: img.base64,
            mimeType: img.mimeType,
            defaultStore: selectedStore === 'auto' ? undefined : selectedStore,
            defaultChannel: selectedChannel,
            recordDate: recordDateDMY,
            category,
            modelMode,
          });

          if (!data || !data.ok) {
            setImageStatuses((prev) => ({
              ...prev,
              [i]: { status: 'error', count: 0, error: data?.error || 'วิเคราะห์ไม่สำเร็จ' },
            }));
            errors.push(`รูปที่ ${i + 1}: ${data?.error || 'วิเคราะห์ไม่สำเร็จ'}`);
            continue;
          }

          // แนบรูปภาพอ้างอิงให้กับแต่ละ item
          const itemsWithImage = (data.items || []).map((item: PromotionItem) => ({
            ...item,
            imageId: `img-${i}`,
            imagePreviewUrl: img.dataUrl,
          }));

          setImageStatuses((prev) => ({
            ...prev,
            [i]: { status: 'done', count: itemsWithImage.length },
          }));

          allItems.push(...itemsWithImage);
        } catch (fetchErr) {
          setImageStatuses((prev) => ({
            ...prev,
            [i]: {
              status: 'error',
              count: 0,
              error: fetchErr instanceof Error ? fetchErr.message : 'เชื่อมต่อล้มเหลว',
            },
          }));
          errors.push(
            `รูปที่ ${i + 1}: ${fetchErr instanceof Error ? fetchErr.message : 'เชื่อมต่อล้มเหลว'}`
          );
        }
      }

      if (allItems.length === 0 && errors.length > 0) {
        throw new Error(errors.join(' \n '));
      }

      if (allItems.length === 0) {
        // ถ้า AI อ่านรูปไม่ได้เลย ให้เปิดฟอร์มกรอกเองได้ (manual entry) ใช้ตารางเดียวกันตามข้อกำหนด
        for (let idx = 0; idx < images.length; idx++) {
          const fallbackCat: PromoCategory = category === 'noodle' ? 'noodle' : 'coffee';
          allItems.push({
            id: `manual-fallback-${Date.now()}-${idx}`,
            category: fallbackCat,
            selected: true,
            date: recordDateDMY,
            store: selectedStore === 'auto' ? '7-11' : selectedStore,
            brand: fallbackCat === 'noodle' ? 'มาม่า' : 'เนสกาแฟ',
            itemName: fallbackCat === 'noodle' ? 'มาม่า บะหมี่กึ่งสำเร็จรูป' : '',
            color: fallbackCat === 'noodle' ? 'ซอง' : 'แดง',
            packSize: fallbackCat === 'noodle' ? 1 : 40,
            bonusSachets: 0,
            promotion: 'ลดราคา',
            channel: selectedChannel,
            freqWeek: 1,
            period: '',
            machanic: '',
            retailPrice: null,
            proPrice: null,
            confidence: 0,
            notes: `AI ไม่พบรายการโปรโมชั่น${category === 'all' ? 'ในรูปภาพ' : category === 'noodle' ? 'บะหมี่/โจ๊ก/ข้าวต้ม' : 'กาแฟซอง'} จึงเปิดแบบฟอร์มให้กรอกข้อมูลเอง`,
            imageId: `img-${idx}`,
            imagePreviewUrl: images[idx].dataUrl,
          });
        }
      }

      onExtracted(allItems, images);
    } catch (err) {
      console.error('Extraction error:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการวิเคราะห์รูปภาพ โปรดตรวจสอบอินเทอร์เน็ตหรือลองใหม่อีกครั้ง'
      );
    } finally {
      setAnalyzing(false);
      setAnalysisProgress('');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-6">
      {/* Header Row: Simple Title + Compact AI Model Pill Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
            อัปโหลดรูปโปรโมชั่น
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            เลือกรูปหรือถ่ายภาพป้ายราคาเพื่อให้ AI ช่วยสกัดข้อมูลอัตโนมัติ
          </p>
        </div>

        {/* Compact Pro / Flash Pill Toggle */}
        <div
          role="group"
          aria-label="เลือกโหมดความแม่นยำของ AI"
          className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80 self-start sm:self-center shrink-0"
        >
          <button
            type="button"
            disabled={analyzing}
            onClick={() => setModelMode('pro')}
            title="Gemini Pro — แม่นยำสูง เหมาะกับป้ายราคาซับซ้อนหรือตัวหนังสือเล็ก"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer disabled:cursor-not-allowed ${
              modelMode === 'pro'
                ? 'bg-[#0f2b5c] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Pro</span>
            <span className={modelMode === 'pro' ? 'text-sky-200' : 'text-slate-400'}>
              แม่นยำสูง
            </span>
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => setModelMode('flash')}
            title="Gemini Flash — ประมวลผลเร็ว เหมาะกับภาพป้ายราคาที่ชัดเจน"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer disabled:cursor-not-allowed ${
              modelMode === 'flash'
                ? 'bg-[#0f2b5c] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Flash</span>
            <span className={modelMode === 'flash' ? 'text-sky-200' : 'text-slate-400'}>
              เร็ว
            </span>
          </button>
        </div>
      </div>

      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => {
          if (e.target.files) {
            handleFiles(e.target.files);
            e.target.value = '';
          }
        }}
        accept="image/*"
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        onChange={(e) => {
          if (e.target.files) {
            handleFiles(e.target.files);
            e.target.value = '';
          }
        }}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* Hero Upload Area (when empty) OR Image Preview Grid (when photos added) */}
      {images.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
          }}
          onClick={() => {
            if (!compressing && !analyzing) fileInputRef.current?.click();
          }}
          className={`rounded-2xl border-2 border-dashed px-6 py-10 sm:py-12 text-center transition-all cursor-pointer ${
            isDragging
              ? 'border-[#0f2b5c] bg-[#0f2b5c]/[0.03]'
              : 'border-slate-200 hover:border-slate-300 bg-slate-50/40 hover:bg-slate-50/80'
          }`}
        >
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#0f2b5c]/[0.06] text-[#0f2b5c] flex items-center justify-center mb-3.5">
            <UploadCloud className="w-6 h-6" />
          </div>

          <p className="text-sm sm:text-base font-semibold text-slate-800">
            คลิกเลือกรูป หรือลากวางที่นี่
          </p>
          <p className="text-xs text-slate-500 mt-1">
            รองรับ JPG, PNG · สูงสุด 30 รูป
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={compressing || analyzing}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0f2b5c] hover:bg-[#163a75] active:scale-[0.99] text-white text-sm font-medium shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <ImageIcon className="w-4 h-4" />
              <span>เลือกรูปภาพ</span>
            </button>

            <button
              type="button"
              disabled={compressing || analyzing}
              onClick={(e) => {
                e.stopPropagation();
                cameraInputRef.current?.click();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-700 border border-slate-200 text-sm font-medium transition-all cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-4 h-4 text-slate-500" />
              <span>ถ่ายรูปจากกล้อง</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!analyzing && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
          }}
          className={`space-y-3 rounded-2xl transition-all ${
            isDragging ? 'ring-2 ring-[#0f2b5c]/30 bg-[#0f2b5c]/[0.02] p-2 -m-2' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-800">
                รูปที่เลือก ({images.length})
              </span>
              <span className="text-xs text-slate-400 hidden sm:inline">
                · แตะที่รูปเพื่อครอปเฉพาะสินค้า
              </span>
              {images.some((im) => im.isCropped) && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#0f2b5c]/[0.08] text-[#0f2b5c]">
                  ครอปแล้ว
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {!analyzing && (
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={compressing}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#0f2b5c] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>ถ่ายเพิ่ม</span>
                </button>
              )}
              <button
                type="button"
                disabled={analyzing}
                onClick={clearImages}
                className="text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-40"
              >
                ล้างทั้งหมด
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {images.map((img, idx) => (
              <div
                key={idx}
                onClick={() => {
                  if (!analyzing) openCropModal(idx);
                }}
                className="relative group rounded-xl overflow-hidden border border-slate-200 hover:border-[#0f2b5c]/50 aspect-square bg-slate-100 cursor-pointer transition-all"
                title="แตะเพื่อครอปหรือเลือกเฉพาะส่วนสินค้า"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.dataUrl}
                  alt={`Preview ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />

                {/* Crop & Remove Actions */}
                {!analyzing && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCropModal(idx);
                      }}
                      className={`absolute top-1.5 left-1.5 px-2 py-1 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium backdrop-blur-xs ${
                        img.isCropped
                          ? 'bg-[#0f2b5c] text-white'
                          : 'bg-slate-900/60 hover:bg-[#0f2b5c] text-white'
                      }`}
                      title="ครอปเฉพาะสินค้า"
                    >
                      <Crop className="w-3 h-3" />
                      <span>{img.isCropped ? 'ครอปแล้ว' : 'ครอป'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeImage(idx);
                      }}
                      className="absolute top-1.5 right-1.5 p-1.5 bg-slate-900/60 hover:bg-rose-600 text-white rounded-full transition-colors cursor-pointer backdrop-blur-xs"
                      title="ลบรูปนี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                {/* Live Queue Status Overlay */}
                {imageStatuses[idx] && (
                  <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] flex flex-col items-center justify-center p-2 text-center text-white pointer-events-none z-10">
                    {imageStatuses[idx].status === 'scanning' && (
                      <div className="flex flex-col items-center gap-1.5">
                        <Loader2 className="w-5 h-5 animate-spin text-sky-300" />
                        <span className="text-[11px] font-medium bg-[#0f2b5c] px-2 py-0.5 rounded-full">
                          กำลังสแกน...
                        </span>
                      </div>
                    )}
                    {imageStatuses[idx].status === 'done' && (
                      <div className="flex flex-col items-center gap-1">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        <span className="text-[11px] font-medium bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                          พบ {imageStatuses[idx].count} รายการ
                        </span>
                      </div>
                    )}
                    {imageStatuses[idx].status === 'error' && (
                      <div className="flex flex-col items-center gap-1">
                        <AlertCircle className="w-5 h-5 text-rose-400" />
                        <span className="text-[11px] font-medium bg-rose-600 text-white px-2 py-0.5 rounded-full">
                          ไม่พบรายการ
                        </span>
                      </div>
                    )}
                    {imageStatuses[idx].status === 'waiting' && (
                      <div className="flex flex-col items-center gap-1 opacity-90">
                        <Clock className="w-4 h-4 text-slate-200" />
                        <span className="text-[11px] font-medium bg-slate-800/90 text-slate-100 px-2 py-0.5 rounded-full">
                          รอคิว
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Subtle Info Bar */}
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent text-white/95 text-[10px] px-2 py-1.5 flex items-center justify-between">
                  <span className="truncate">
                    {idx + 1} · {(img.compressedSize / 1024).toFixed(0)} KB
                  </span>
                  {img.isCropped && (
                    <span className="text-[9px] bg-white/20 backdrop-blur-xs text-white font-medium px-1.5 py-0.5 rounded">
                      HD
                    </span>
                  )}
                </div>
              </div>
            ))}

            {/* Add More Tile */}
            {!analyzing && images.length < 30 && (
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="aspect-square rounded-xl border border-dashed border-slate-300 hover:border-[#0f2b5c] bg-slate-50/50 hover:bg-slate-50 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-[#0f2b5c] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-5 h-5" />
                <span className="text-xs font-medium">เพิ่มรูป</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compressing Indicator */}
      {compressing && (
        <div className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-50 text-slate-600 rounded-xl text-xs sm:text-sm font-medium border border-slate-200/80">
          <Loader2 className="w-4 h-4 animate-spin text-[#0f2b5c]" />
          <span>กำลังเตรียมรูปภาพ...</span>
        </div>
      )}

      {/* Batch Processing Queue Monitor */}
      {analyzing && (
        <div className="p-4 bg-slate-50/90 border border-slate-200 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#0f2b5c] text-white flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-900 block">
                  {analysisProgress || 'กำลังวิเคราะห์รูปภาพ...'}
                </span>
                <span className="text-[11px] text-slate-500">
                  พบแล้ว {totalDealsFound} รายการ · {modelMode === 'pro' ? 'Gemini Pro' : 'Gemini Flash'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-mono">
                {completedCount}/{images.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-medium transition-colors cursor-pointer"
              >
                หยุด
              </button>
            </div>
          </div>

          <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-[#0f2b5c] h-1.5 rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(5, (completedCount / (images.length || 1)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Clean, Flat Metadata Settings Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Store */}
        <div>
          <label className="text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
            {selectedStore !== 'auto' ? (
              <StoreLogo store={selectedStore} className="w-4 h-4" />
            ) : (
              <Store className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>ร้านค้า / ห้าง</span>
          </label>
          <select
            value={selectedStore}
            disabled={analyzing}
            onChange={(e) => setSelectedStore(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 focus:bg-white focus:border-[#0f2b5c] focus:outline-none focus:ring-2 focus:ring-[#0f2b5c]/10 px-3 py-2 text-sm text-slate-800 transition-colors disabled:opacity-60"
          >
            <option value="auto">ให้ AI ตรวจจับอัตโนมัติ</option>
            {TRACKED_STORES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Channel */}
        <div>
          <label className="text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-slate-400" />
            <span>ช่องทาง</span>
          </label>
          <select
            value={selectedChannel}
            disabled={analyzing}
            onChange={(e) => setSelectedChannel(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 focus:bg-white focus:border-[#0f2b5c] focus:outline-none focus:ring-2 focus:ring-[#0f2b5c]/10 px-3 py-2 text-sm text-slate-800 transition-colors disabled:opacity-60"
          >
            {TRACKED_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>

        {/* Record Date */}
        <div>
          <label className="text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>วันที่สำรวจ</span>
          </label>
          <input
            type="date"
            value={recordDateYMD}
            disabled={analyzing}
            onChange={(e) => setRecordDateYMD(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 focus:bg-white focus:border-[#0f2b5c] focus:outline-none focus:ring-2 focus:ring-[#0f2b5c]/10 px-3 py-2 text-sm text-slate-800 transition-colors disabled:opacity-60"
          />
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-3.5 bg-rose-50/80 border border-rose-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-rose-700 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <span className="whitespace-pre-line">{error}</span>
          </div>
          {error.includes('Gemini API Key') && (
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-medium rounded-lg text-xs transition-colors cursor-pointer self-start sm:self-center shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>ใส่ API Key ตรงนี้</span>
            </button>
          )}
        </div>
      )}

      {/* Bottom Action Footer */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            const dateDMY = convertYMDtoDMY(recordDateYMD);
            onManualEntry(
              selectedStore === 'auto' ? '7-11' : selectedStore,
              selectedChannel,
              dateDMY
            );
          }}
          disabled={analyzing}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          <Edit3 className="w-4 h-4 text-slate-400" />
          <span>กรอกข้อมูลเอง</span>
        </button>

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={images.length === 0 || analyzing || compressing}
          className="w-full sm:w-auto sm:min-w-[220px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#0f2b5c] hover:bg-[#163a75] active:scale-[0.99] text-white text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {analyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-sky-200" />
              <span>{analysisProgress || 'กำลังวิเคราะห์...'}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-sky-200" />
              <span>
                {images.length > 0
                  ? `วิเคราะห์ด้วย AI (${images.length} รูป)`
                  : 'วิเคราะห์ด้วย AI'}
              </span>
            </>
          )}
        </button>
      </div>

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
      />

      <ImageCropModal
        isOpen={isCropModalOpen}
        onClose={() => setIsCropModalOpen(false)}
        image={images[selectedCropIndex] || null}
        imageIndex={selectedCropIndex}
        onApplyCrop={handleApplyCrop}
        onResetOriginal={handleResetOriginal}
      />
    </div>
  );
}

