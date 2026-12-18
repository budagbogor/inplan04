import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {},
}));

import { calculateStoreOrders } from '@/lib/storeOrders';
import { filterByActiveStores, DEFAULT_ORDER_SETTINGS } from '@/lib/orderSettings';
import { extractVehicleModels } from '@/lib/vehicleModels';
import type { SOHRecord } from '@/lib/types';

function makeSoh(overrides: Partial<SOHRecord> = {}): SOHRecord {
  return {
    kodeToko: 'T01',
    namaToko: 'Toko 1',
    namaCabang: 'JKT',
    kodeProduk: 'SKU-1',
    namaPanjang: 'Produk 1',
    brand: 'X-TEN',
    category: 'OLI MESIN',
    tagProduk: 'W',
    supplier: 'SUP-1',
    soh: 5,
    valueStock: 50000,
    avgDailySales: 1,
    dsi: 5,
    minStock: 3,
    maxStock: 20,
    avgSalesM3: 30,
    avgSalesM2: 30,
    avgSalesM1: 30,
    sales: 30,
    period: '2026-11',
    region: 'jkt',
    ...overrides,
  };
}

describe('Core Formulas & Filters', () => {
  it('calculateStoreOrders computes safety stock, ROP, MOQ rounding, and critical priority accurately', () => {
    const soh = [
      makeSoh({
        kodeProduk: 'SKU-CRIT',
        soh: 0,
        avgSalesM3: 30,
        avgSalesM2: 30,
        avgSalesM1: 30,
        sales: 30, // avgMonthly = 30 -> avgDaily = 1
      }),
    ];

    const settings = {
      ...DEFAULT_ORDER_SETTINGS,
      defaultLeadTimeDays: 14,
      reviewPeriodDays: 7,
      safetyStockDemandFactor: 1.3,
      safetyStockLeadTimeFactor: 1.5,
      skuMoqs: { 'SKU-CRIT': 6 },
    };

    const result = calculateStoreOrders(soh, settings);
    expect(result).toHaveLength(1);
    const item = result[0].items[0];
    expect(item.priority).toBe('critical');
    expect(item.avgDailyDemand).toBe(1);
    expect(item.suggestedQty % 6).toBe(0);
    expect(item.suggestedQty).toBeGreaterThanOrEqual(item.maxStock);
  });

  it('filterByActiveStores excludes AFTER MARKET & OEM case-insensitively unless ignored', () => {
    const records = [
      makeSoh({ kodeProduk: '1', brand: 'AFTER MARKET' }),
      makeSoh({ kodeProduk: '2', brand: 'After Market' }),
      makeSoh({ kodeProduk: '3', brand: 'OEM' }),
      makeSoh({ kodeProduk: '4', brand: 'X-TEN' }),
    ];

    const settings = {
      ...DEFAULT_ORDER_SETTINGS,
      excludedBrands: ['AFTER MARKET', 'OEM'],
    };

    const normalFiltered = filterByActiveStores(records, settings);
    expect(normalFiltered.map((r) => r.kodeProduk)).toEqual(['4']);

    const partShopFiltered = filterByActiveStores(records, settings, {
      ignoreBrands: ['AFTER MARKET', 'OEM'],
    });
    expect(partShopFiltered).toHaveLength(4);
  });

  it('extractVehicleModels parses Indonesian automotive part descriptions accurately', () => {
    expect(extractVehicleModels('PCS RACKSTEER AVZ 16-19 OE')).toContain('Toyota Avanza');
    expect(extractVehicleModels('Stabilizer Link CTR (CL0525) 42420-77M00 Ertiga L')).toContain('Suzuki Ertiga');
    expect(extractVehicleModels('Oli Filter Sakura C-1546 Isuzu Elf NLR55')).toContain('Isuzu Elf');
    expect(extractVehicleModels('Universal Grease 100gr')).toEqual(['Lainnya / Universal']);
  });
});
