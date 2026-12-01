export interface CustomCategoryConfig {
  id: string;
  name: string;
  sheetName: string;
  icon: string;
  description: string;
  isCustom?: boolean;
  createdAt?: string;
}

export const DEFAULT_CATEGORIES: CustomCategoryConfig[] = [
  {
    id: 'coffee',
    name: 'กาแฟซอง',
    sheetName: 'PRT',
    icon: '☕',
    description: 'เนสกาแฟ, มอคโคน่า, เบอร์ดี้, ซุปเปอร์ (ซองแดง/เขียว)',
    isCustom: false,
  },
  {
    id: 'noodle',
    name: 'บะหมี่ & โจ๊ก & ข้าวต้ม',
    sheetName: 'NOODLE',
    icon: '🍜',
    description: 'บะหมี่กึ่งสำเร็จรูป (ซอง/ถ้วย), โจ๊ก (ซอง/ถ้วย), ข้าวต้ม (ถ้วย)',
    isCustom: false,
  },
];

const STORAGE_KEY = 'promo_track_custom_categories';

/**
 * ดึงรายการหมวดหมู่ทั้งหมด (หมวดหมู่เริ่มต้น + หมวดหมู่ที่ผู้ใช้สร้างเอง)
 */
export function getAllCategories(): CustomCategoryConfig[] {
  if (typeof window === 'undefined') {
    return DEFAULT_CATEGORIES;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_CATEGORIES;
    const parsed: CustomCategoryConfig[] = JSON.parse(saved);
    if (!Array.isArray(parsed)) return DEFAULT_CATEGORIES;

    // รวมหมวดหมู่เริ่มต้นกับหมวดหมู่ที่เพิ่มเข้ามา โดยไม่ให้มี id ซ้ำ
    const combined = [...DEFAULT_CATEGORIES];
    parsed.forEach((customCat) => {
      if (!combined.some((c) => c.id === customCat.id)) {
        combined.push({ ...customCat, isCustom: true });
      }
    });
    return combined;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

/**
 * เพิ่มหมวดหมู่สินค้าใหม่แบบ Dynamic
 */
export function addCustomCategory(cat: Omit<CustomCategoryConfig, 'isCustom' | 'createdAt'>): CustomCategoryConfig {
  const current = getAllCategories();
  const cleanId = (cat.id || cat.name).toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20) || `cat_${Date.now()}`;
  
  const newCat: CustomCategoryConfig = {
    ...cat,
    id: cleanId,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };

  const customList = current.filter((c) => c.isCustom);
  const updatedCustom = [...customList.filter((c) => c.id !== newCat.id), newCat];

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedCustom));
      window.dispatchEvent(new Event('categories-updated'));
    } catch {
      // ignore
    }
  }

  return newCat;
}

/**
 * ลบหมวดหมู่ที่ผู้ใช้สร้างเอง
 */
export function removeCustomCategory(id: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return false;
    const parsed: CustomCategoryConfig[] = JSON.parse(saved);
    const updated = parsed.filter((c) => c.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('categories-updated'));
    return true;
  } catch {
    return false;
  }
}

/**
 * ดึงการตั้งค่าของหมวดหมู่ตาม ID
 */
export function getCategoryConfig(id: string): CustomCategoryConfig {
  const all = getAllCategories();
  const found = all.find((c) => c.id === id);
  if (found) return found;

  return {
    id,
    name: id,
    sheetName: id.toUpperCase(),
    icon: '📦',
    description: `หมวดหมู่ ${id}`,
    isCustom: true,
  };
}
