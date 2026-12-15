import type { OrderSettings } from './types';
import { getSOHData } from './dataStore';

const SETTINGS_KEY = 'mobeng_order_settings';

export const DEFAULT_ORDER_SETTINGS: OrderSettings = {
  defaultLeadTimeDays: 14,
  safetyStockLeadTimeFactor: 1.5,
  safetyStockDemandFactor: 1.3,
  reviewPeriodDays: 7,
  targetServiceLevel: 0.95,
  supplierLeadTimes: [],
  excludedStores: [],
  excludedSuppliers: [
    'Alpha Omega motor',
    'General Partshop Jakarta',
    'General Partshop Surabaya',
    'Mitra Serpong',
    'TB. Lancar Motor',
    'New Cahaya Motor',
    'Jasutra Motor',
    'Gemilang jaya Motor',
    'Liberty Motor',
    'Sumber Media',
    '8 Malang',
    '8 MOTOR MALANG',
    'tokopedia',
    'PT CIPTA GEMILANG BERSAMA'
  ],
  excludedCategories: [],
  excludedBrands: [],
  skuMoqs: {},
};

export const SPECIAL_BRAND_GROUPS = ['AFTER MARKET', 'OEM'] as const;
export type SpecialBrandGroup = (typeof SPECIAL_BRAND_GROUPS)[number];

export function normalizeBrandName(brand: string): string {
  return brand.trim().toUpperCase();
}

export function isSpecialBrand(brand: string): boolean {
  const norm = normalizeBrandName(brand);
  return norm === 'AFTER MARKET' || norm === 'OEM';
}

export function isBrandGroupEnabled(group: SpecialBrandGroup, settings?: OrderSettings): boolean {
  const s = settings ?? getOrderSettings();
  const excluded = new Set((s.excludedBrands || []).map(normalizeBrandName));
  return !excluded.has(group);
}

export function setBrandGroupEnabled(group: SpecialBrandGroup, enabled: boolean): OrderSettings {
  const current = getOrderSettings();
  const currentExcluded = (current.excludedBrands || []).filter(
    (b) => normalizeBrandName(b) !== group
  );
  const next: OrderSettings = {
    ...current,
    excludedBrands: enabled ? currentExcluded : [...currentExcluded, group],
  };
  saveOrderSettings(next);
  return next;
}

/** Filter records based on excluded stores, suppliers, categories, and brands in settings */
export function filterByActiveStores<T extends { kodeToko: string }>(
  records: T[],
  settings?: OrderSettings,
  options?: { ignoreBrands?: string[] }
): T[] {
  const s = settings ?? getOrderSettings();
  let filtered = records;

  if (s.excludedStores.length > 0) {
    const excluded = new Set(s.excludedStores);
    filtered = filtered.filter(r => !excluded.has(r.kodeToko));
  }

  if (s.excludedSuppliers.length > 0) {
    const excluded = new Set(s.excludedSuppliers);
    filtered = filtered.filter(r => {
      const supplier = (r as Record<string, unknown>).supplier;
      if (typeof supplier !== 'string') return true; // record has no supplier field, keep it
      return !excluded.has(supplier);
    });
  }

  if (s.excludedCategories.length > 0) {
    const excluded = new Set(s.excludedCategories);
    filtered = filtered.filter(r => {
      const category = (r as Record<string, unknown>).category;
      if (typeof category !== 'string') return true;
      return !excluded.has(category);
    });
  }

  if (s.excludedBrands && s.excludedBrands.length > 0) {
    const ignored = new Set((options?.ignoreBrands || []).map(normalizeBrandName));
    const excluded = new Set(
      s.excludedBrands
        .map(normalizeBrandName)
        .filter(b => !ignored.has(b))
    );
    if (excluded.size > 0) {
      filtered = filtered.filter(r => {
        const brand = (r as Record<string, unknown>).brand;
        if (typeof brand !== 'string') return true;
        return !excluded.has(normalizeBrandName(brand));
      });
    }
  }

  return filtered;
}

export function getOrderSettings(): OrderSettings {
  try {
    const stored = localStorage.getItem(SETTINGS_KEY);
    if (stored) {
      return { ...DEFAULT_ORDER_SETTINGS, ...JSON.parse(stored) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_ORDER_SETTINGS };
}

export function saveOrderSettings(settings: OrderSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function syncSettingsWithData(): Promise<OrderSettings> {
  const soh = await getSOHData();
  const settings = getOrderSettings();

  // 1. Auto-exclude DCs
  const autoStoreCodes = soh
    .filter(st => {
      const t = st.namaToko.toLowerCase();
      return t.includes('dc jakarta') || t.includes('dc jkt') || t.includes('mobeng grab') || t.includes('dc surabaya') || t.includes('dc sby');
    })
    .map(st => st.kodeToko);
  
  // 2. Auto-exclude Categories
  const autoCats = Array.from(new Set(soh.map(r => r.category).filter(Boolean)))
    .filter(c => c.toLowerCase() === 'instalasi');

  // 3. Auto-exclude Brands
  const defaultExcludedBrands = ['jasa', 'coolkars', 'aftermarket', 'after market', 'genuine', 'gimmick', 'iac', 'kagumi', 'jimco', 'oem', 'wurth', 'yokohama', 'yuasa', 'prestone'];
  const autoBrands = Array.from(new Set(soh.map(r => r.brand).filter(Boolean)))
    .filter(b => defaultExcludedBrands.includes(b.toLowerCase().trim()));

  // 4. Auto-exclude Suppliers
  const defaultExcludedSuppliers = new Set((DEFAULT_ORDER_SETTINGS.excludedSuppliers || []).map(s => s.toLowerCase().trim()));
  const autoSuppliers = Array.from(new Set(soh.map(r => r.supplier).filter(Boolean)))
    .filter(s => defaultExcludedSuppliers.has(s.toLowerCase().trim()));

  const updated: OrderSettings = {
    ...settings,
    excludedStores: Array.from(new Set([...(settings.excludedStores || []), ...autoStoreCodes])),
    excludedCategories: Array.from(new Set([...(settings.excludedCategories || []), ...autoCats])),
    excludedBrands: Array.from(new Set([...(settings.excludedBrands || []), ...autoBrands])),
    excludedSuppliers: Array.from(new Set([...(settings.excludedSuppliers || []), ...autoSuppliers])),
  };

  saveOrderSettings(updated);
  return updated;
}
