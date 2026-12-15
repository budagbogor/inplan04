import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {},
}));

import { getSkuSummaries } from '@/lib/dataStore';
import type { SalesRecord, SOHRecord } from '@/lib/types';

function makeSale(overrides: Partial<SalesRecord> = {}): SalesRecord {
  return {
    tanggal: '2026-10-01',
    namaCabang: 'JKT',
    kodeToko: 'T01',
    namaToko: 'Toko 1',
    nomorTransaksi: 'TRX-1',
    brand: 'BRAND-A',
    jenis: 'OLI',
    departement: 'OLI',
    category: 'OLI MESIN',
    skuLama: '',
    kodeProduk: 'SKU-1',
    namaPanjang: 'Produk 1',
    qty: 1,
    hpp: 10000,
    hargaJualNormal: 15000,
    pdisc1: 0,
    pdisc2: 0,
    disc: 0,
    subtotal: 15000,
    noPolisi: '',
    customer: '',
    period: '2026-10',
    ...overrides,
  };
}

function makeSoh(overrides: Partial<SOHRecord> = {}): SOHRecord {
  return {
    kodeToko: 'T01',
    namaToko: 'Toko 1',
    namaCabang: 'JKT',
    kodeProduk: 'SKU-1',
    namaPanjang: 'Produk 1',
    brand: 'BRAND-A',
    category: 'OLI MESIN',
    tagProduk: 'W',
    supplier: 'SUP-1',
    soh: 10,
    valueStock: 100000,
    avgDailySales: 0,
    dsi: 0,
    minStock: 1,
    maxStock: 20,
    avgSalesM3: 0,
    avgSalesM2: 0,
    avgSalesM1: 0,
    sales: 0,
    period: '2026-10',
    region: 'jkt',
    ...overrides,
  };
}

describe('getSkuSummaries', () => {
  it('includes SOH-only SKUs with stock and 0 sales as dead stock with accurate totalSoh and storeCount', () => {
    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'DEAD-1', kodeToko: 'T01', namaToko: 'Toko 1', soh: 5, valueStock: 50000 }),
      makeSoh({ kodeProduk: 'DEAD-1', kodeToko: 'T02', namaToko: 'Toko 2', soh: 3, valueStock: 30000 }),
      makeSoh({ kodeProduk: 'EMPTY-1', kodeToko: 'T01', namaToko: 'Toko 1', soh: 0, valueStock: 0 }),
    ];

    const result = getSkuSummaries([], soh);
    expect(result.map(r => r.kodeProduk)).toEqual(['DEAD-1']);
    expect(result[0].movingClass).toBe('dead');
    expect(result[0].totalSoh).toBe(8);
    expect(result[0].storeCount).toBe(2);
    expect(result[0].avgMonthlySales).toBe(0);
  });

  it('falls back to sales velocity when SOH avgSalesM3/M2/M1 are 0', () => {
    // Ensure 30 unique dates exist across sales, with 15 units of FAST-1 -> avgMonthly = 15 (very_fast)
    const all30Sales: SalesRecord[] = Array.from({ length: 30 }, (_, i) =>
      makeSale({
        tanggal: `2026-10-${String(i + 1).padStart(2, '0')}`,
        kodeProduk: i < 15 ? 'FAST-1' : 'OTHER-1',
        qty: 1,
      })
    );

    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'FAST-1', kodeToko: 'T01', soh: 25, avgSalesM3: 0, avgSalesM2: 0, avgSalesM1: 0 }),
      makeSoh({ kodeProduk: 'OTHER-1', kodeToko: 'T01', soh: 12, avgSalesM3: 0, avgSalesM2: 0, avgSalesM1: 0 }),
    ];

    const result = getSkuSummaries(all30Sales, soh);
    const fast = result.find(r => r.kodeProduk === 'FAST-1')!;
    expect(fast.movingClass).toBe('very_fast');
    expect(fast.avgMonthlySales).toBe(15);
    expect(fast.totalSoh).toBe(25);
  });

  it('uses SOH M3/M2/M1 average when > 0 and classifies thresholds accurately', () => {
    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'VF', soh: 10, avgSalesM3: 10, avgSalesM2: 10, avgSalesM1: 10 }),
      makeSoh({ kodeProduk: 'F', soh: 10, avgSalesM3: 4, avgSalesM2: 4, avgSalesM1: 4 }),
      makeSoh({ kodeProduk: 'M', soh: 10, avgSalesM3: 1, avgSalesM2: 1, avgSalesM1: 1 }),
      makeSoh({ kodeProduk: 'S', soh: 10, avgSalesM3: 0.5, avgSalesM2: 0.5, avgSalesM1: 0.5 }),
    ];

    const result = getSkuSummaries([], soh);
    const byCode = Object.fromEntries(result.map(r => [r.kodeProduk, r.movingClass]));
    expect(byCode).toEqual({
      VF: 'very_fast',
      F: 'fast',
      M: 'medium',
      S: 'slow',
    });
  });

  it('prioritizes actual uploaded multi-period sales over SOH M3/M2/M1 when >= 2 periods exist', () => {
    // 2 periods (30 days each = 60 distinct days), 18 units sold => 9 units/month ('fast')
    // even though SOH M3/M2/M1 says 1 ('medium')
    const sepSales = Array.from({ length: 30 }, (_, i) =>
      makeSale({
        period: '2026-09',
        tanggal: `2026-09-${String(i + 1).padStart(2, '0')}`,
        kodeProduk: i < 9 ? 'MULTI-1' : 'PAD-1',
        qty: 1,
      })
    );
    const octSales = Array.from({ length: 30 }, (_, i) =>
      makeSale({
        period: '2026-10',
        tanggal: `2026-10-${String(i + 1).padStart(2, '0')}`,
        kodeProduk: i < 9 ? 'MULTI-1' : 'PAD-1',
        qty: 1,
      })
    );
    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'MULTI-1', soh: 20, avgSalesM3: 1, avgSalesM2: 1, avgSalesM1: 1 }),
    ];

    const result = getSkuSummaries([...sepSales, ...octSales], soh);
    const multi = result.find(r => r.kodeProduk === 'MULTI-1')!;
    expect(multi.avgMonthlySales).toBe(9);
    expect(multi.movingClass).toBe('fast');
  });

  it('does not inflate avgMonthlySales when a period has sparse transaction dates', () => {
    // Only 5 unique dates in period 2026-10, 6 units sold => should be 6/month ('fast'), NOT 6/5*30=36 ('very_fast')
    const sparseSales: SalesRecord[] = Array.from({ length: 5 }, (_, i) =>
      makeSale({
        period: '2026-10',
        tanggal: `2026-10-${String(i + 1).padStart(2, '0')}`,
        kodeProduk: 'SPARSE-1',
        qty: i === 0 ? 2 : 1,
      })
    );
    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'SPARSE-1', soh: 10, avgSalesM3: 0, avgSalesM2: 0, avgSalesM1: 0 }),
    ];

    const result = getSkuSummaries(sparseSales, soh);
    const item = result.find(r => r.kodeProduk === 'SPARSE-1')!;
    expect(item.avgMonthlySales).toBe(6);
    expect(item.movingClass).toBe('fast');
  });

  it('marks SKU with 0 sales across >= 2 periods as dead even if SOH has stale M3/M2/M1', () => {
    const sepSales = [makeSale({ period: '2026-09', tanggal: '2026-09-01', kodeProduk: 'OTHER', qty: 5 })];
    const octSales = [makeSale({ period: '2026-10', tanggal: '2026-10-01', kodeProduk: 'OTHER', qty: 5 })];
    const soh: SOHRecord[] = [
      makeSoh({ kodeProduk: 'STALE-DEAD', soh: 15, avgSalesM3: 12, avgSalesM2: 12, avgSalesM1: 12 }),
    ];

    const result = getSkuSummaries([...sepSales, ...octSales], soh);
    const deadItem = result.find(r => r.kodeProduk === 'STALE-DEAD')!;
    expect(deadItem.avgMonthlySales).toBe(0);
    expect(deadItem.movingClass).toBe('dead');
  });

  it('normalizes movingClass by active store count so mostly-dead multi-store SKUs are not marked very_fast', () => {
    // 20 stores hold SOH, 18 stores have 0 sales (dead), 2 stores sold 5 units each (total = 10/month)
    // Avg per store = 10 / 20 = 0.5/store/month => 'slow', NOT 'very_fast'
    const soh: SOHRecord[] = Array.from({ length: 20 }, (_, i) =>
      makeSoh({
        kodeProduk: '1010202006',
        kodeToko: `T${String(i + 1).padStart(2, '0')}`,
        namaToko: `Toko ${i + 1}`,
        soh: 5,
      })
    );
    const sales: SalesRecord[] = [
      makeSale({ period: '2026-10', tanggal: '2026-10-05', kodeProduk: '1010202006', kodeToko: 'T01', qty: 5 }),
      makeSale({ period: '2026-10', tanggal: '2026-10-12', kodeProduk: '1010202006', kodeToko: 'T02', qty: 5 }),
    ];

    const result = getSkuSummaries(sales, soh);
    const sku = result.find(r => r.kodeProduk === '1010202006')!;
    expect(sku.storeCount).toBe(20);
    expect(sku.totalMonthlySales).toBe(10);
    expect(sku.avgMonthlySales).toBe(0.5);
    expect(sku.movingClass).toBe('slow');
  });
});
