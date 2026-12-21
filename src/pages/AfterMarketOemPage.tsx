import { useState, useEffect, useMemo } from 'react';
import {
  Package,
  Boxes,
  DollarSign,
  TrendingUp,
  Store,
  Search,
  X,
  Car,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { PeriodMultiSelect } from '@/components/PeriodMultiSelect';
import { ExcelColumnFilter } from '@/components/ExcelColumnFilter';
import {
  getSOHDataForPeriods,
  getSalesDataForPeriods,
  getSalesDataWithHistory,
  getSkuSummaries,
  formatCurrency,
  getUploadedFiles,
} from '@/lib/dataStore';
import {
  filterByActiveStores,
  isSpecialBrand,
  normalizeBrandName,
  SPECIAL_BRAND_GROUPS,
} from '@/lib/orderSettings';
import type { SkuSummary, SalesRecord, SOHRecord } from '@/lib/types';
import { extractVehicleModels } from '@/lib/vehicleModels';
import { cn } from '@/lib/utils';

type BrandTab = 'ALL' | 'AFTER MARKET' | 'OEM';
type ViewMode = 'parts' | 'partshop' | 'part_sales' | 'vehicle_models';
type SortKey = 'kodeProduk' | 'brand' | 'avgMonthlySales' | 'totalSoh' | 'totalQtySold' | 'stockValue';
type StoreSortKey = 'namaToko' | 'namaCabang' | 'txCount' | 'skuCount' | 'totalQty' | 'totalRevenue' | 'avgPerTx';
type PartSalesSortKey = 'namaPanjang' | 'brand' | 'txCount' | 'storeCount' | 'totalQty' | 'totalRevenue' | 'avgPrice';
type VehicleSortKey = 'model' | 'skuCount' | 'txCount' | 'storeCount' | 'totalQty' | 'totalRevenue';

interface PartSalesSummary {
  kodeProduk: string;
  namaPanjang: string;
  brand: string;
  category: string;
  txCount: number;
  storeCount: number;
  totalQty: number;
  totalRevenue: number;
  avgPrice: number;
  stores: { kodeToko: string; namaToko: string; qty: number; revenue: number }[];
}

interface VehicleModelSummary {
  model: string;
  skuCount: number;
  txCount: number;
  storeCount: number;
  totalQty: number;
  totalRevenue: number;
  parts: { kodeProduk: string; namaPanjang: string; brand: string; category: string; qty: number; revenue: number }[];
}

interface PartshopStoreItem {
  kodeProduk: string;
  namaPanjang: string;
  brand: string;
  category: string;
  qty: number;
  revenue: number;
}

interface PartshopStoreSummary {
  kodeToko: string;
  namaToko: string;
  namaCabang: string;
  txCount: number;
  skuCount: number;
  totalQty: number;
  totalRevenue: number;
  afterMarketQty: number;
  afterMarketRevenue: number;
  oemQty: number;
  oemRevenue: number;
  avgPerTx: number;
  items: PartshopStoreItem[];
}

const MOVING_LABELS: Record<SkuSummary['movingClass'], { label: string; color: string }> = {
  very_fast: { label: 'Very Fast', color: 'bg-blue-500/10 text-blue-600 border-blue-200' },
  fast: { label: 'Fast', color: 'bg-green-500/10 text-green-600 border-green-200' },
  medium: { label: 'Medium', color: 'bg-yellow-500/10 text-yellow-600 border-yellow-200' },
  slow: { label: 'Slow', color: 'bg-orange-500/10 text-orange-600 border-orange-200' },
  dead: { label: 'Dead', color: 'bg-red-500/10 text-red-600 border-red-200' },
};

function extractPartVehicleSpecs(namaPanjang: string): {
  models: string[];
  yearRange: string | null;
  positions: string[];
} {
  const models = extractVehicleModels(namaPanjang);
  const upper = (namaPanjang || '').toUpperCase();

  // Extract year / year-range patterns like 2003-2025, 14-21, 04-UP, 12-UP, 2018
  const yearMatch =
    upper.match(/\b((?:19|20)\d{2}\s*-\s*(?:(?:19|20)\d{2}|UP))\b/) ||
    upper.match(/\b(\d{2}\s*-\s*(?:\d{2}|UP))\b/) ||
    upper.match(/\b((?:19|20)\d{2})\b/);
  const yearRange = yearMatch ? yearMatch[1].replace(/\s+/g, '') : null;

  const positions: string[] = [];
  if (/\b(FR|FRONT)\b/.test(upper)) positions.push('Depan (FR)');
  if (/\b(RR|REAR)\b/.test(upper)) positions.push('Belakang (RR)');
  if (/\b(LH|LEFT)\b/.test(upper)) positions.push('Kiri (LH)');
  if (/\b(RH|RIGHT)\b/.test(upper)) positions.push('Kanan (RH)');

  return { models, yearRange, positions };
}

export default function AfterMarketOemPage() {
  const [rawSales, setRawSales] = useState<SalesRecord[]>([]);
  const [periodSales, setPeriodSales] = useState<SalesRecord[]>([]);
  const [allPeriodRevenue, setAllPeriodRevenue] = useState<{ total: number; byStore: Record<string, number> }>({
    total: 0,
    byStore: {},
  });
  const [rawSoh, setRawSoh] = useState<SOHRecord[]>([]);
  const [salesHistoryPeriods, setSalesHistoryPeriods] = useState<string[]>([]);
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<string[]>([]);
  const [selectedStore, setSelectedStore] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('parts');
  const [brandTab, setBrandTab] = useState<BrandTab>('ALL');
  const [loading, setLoading] = useState(true);

  // Table search, Excel column filters, and sort
  const [searchQuery, setSearchQuery] = useState('');
  const [skuFilter, setSkuFilter] = useState<string[] | null>(null);
  const [brandFilter, setBrandFilter] = useState<string[] | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string[] | null>(null);
  const [tagFilter, setTagFilter] = useState<string[] | null>(null);
  const [movingFilter, setMovingFilter] = useState<string[] | null>(null);
  const [storeFilter, setStoreFilter] = useState<string[] | null>(null);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc' | null>(null);
  const [visiblePartCount, setVisiblePartCount] = useState<number>(100);
  const [visiblePartSalesCount, setVisiblePartSalesCount] = useState<number>(100);

  const [selectedSku, setSelectedSku] = useState<SkuSummary | null>(null);

  // Penjualan Partshop per Toko states
  const [storeSearch, setStoreSearch] = useState('');
  const [storeNameFilter, setStoreNameFilter] = useState<string[] | null>(null);
  const [branchFilter, setBranchFilter] = useState<string[] | null>(null);
  const [storeSortKey, setStoreSortKey] = useState<StoreSortKey | null>('totalRevenue');
  const [storeSortDir, setStoreSortDir] = useState<'asc' | 'desc' | null>('desc');
  const [selectedStoreDetail, setSelectedStoreDetail] = useState<PartshopStoreSummary | null>(null);
  const [storeDetailSearch, setStoreDetailSearch] = useState('');

  // Daftar Penjualan Part Partshop states
  const [partSalesSearch, setPartSalesSearch] = useState('');
  const [partSalesSkuFilter, setPartSalesSkuFilter] = useState<string[] | null>(null);
  const [partSalesBrandFilter, setPartSalesBrandFilter] = useState<string[] | null>(null);
  const [partSalesCatFilter, setPartSalesCatFilter] = useState<string[] | null>(null);
  const [partSalesSortKey, setPartSalesSortKey] = useState<PartSalesSortKey | null>('totalQty');
  const [partSalesSortDir, setPartSalesSortDir] = useState<'asc' | 'desc' | null>('desc');
  const [selectedPartSale, setSelectedPartSale] = useState<PartSalesSummary | null>(null);
  const [partSaleDetailTab, setPartSaleDetailTab] = useState<'vehicles' | 'stores'>('vehicles');
  const [partSaleDetailSearch, setPartSaleDetailSearch] = useState('');

  // Model Kendaraan states
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleModelFilter, setVehicleModelFilter] = useState<string[] | null>(null);
  const [vehicleSortKey, setVehicleSortKey] = useState<VehicleSortKey | null>('totalQty');
  const [vehicleSortDir, setVehicleSortDir] = useState<'asc' | 'desc' | null>('desc');
  const [selectedVehicleModel, setSelectedVehicleModel] = useState<VehicleModelSummary | null>(null);

  useEffect(() => {
    getUploadedFiles().then((files) => {
      const periods = Array.from(new Set(files.map((f) => f.period))).filter(Boolean).sort().reverse();
      setAvailablePeriods(periods);
      if (periods.length > 0 && selectedPeriods.length === 0) {
        setSelectedPeriods([periods[0]]);
      } else if (periods.length === 0) {
        setLoading(false);
      }
    });
  }, [selectedPeriods.length]);

  useEffect(() => {
    if (selectedPeriods.length === 0 && availablePeriods.length > 0) return;
    setLoading(true);
    Promise.all([
      getSalesDataWithHistory(selectedPeriods, 3),
      getSalesDataForPeriods(selectedPeriods),
      getSOHDataForPeriods(selectedPeriods),
    ])
      .then(([salesRes, directSales, soh]) => {
        // Tetap tampilkan AFTER MARKET & OEM di menu khusus ini meskipun dinonaktifkan di tampilan aplikasi umum
        const activeSales = filterByActiveStores(salesRes.sales, undefined, {
          ignoreBrands: [...SPECIAL_BRAND_GROUPS],
        }).filter((r) => isSpecialBrand(r.brand));
        const activeAllDirectSales = filterByActiveStores(directSales, undefined, {
          ignoreBrands: [...SPECIAL_BRAND_GROUPS],
        });
        let allRevTotal = 0;
        const allRevByStore: Record<string, number> = {};
        for (const r of activeAllDirectSales) {
          allRevTotal += r.subtotal;
          if (r.kodeToko) {
            allRevByStore[r.kodeToko] = (allRevByStore[r.kodeToko] || 0) + r.subtotal;
          }
        }
        const activeDirectSales = activeAllDirectSales.filter((r) => isSpecialBrand(r.brand));
        const activeSoh = filterByActiveStores(soh, undefined, {
          ignoreBrands: [...SPECIAL_BRAND_GROUPS],
        }).filter((r) => isSpecialBrand(r.brand));

        setRawSales(activeSales);
        setPeriodSales(activeDirectSales);
        setAllPeriodRevenue({ total: allRevTotal, byStore: allRevByStore });
        setRawSoh(activeSoh);
        setSalesHistoryPeriods(salesRes.usedPeriods);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [selectedPeriods, availablePeriods.length]);

  const storeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rawSoh) {
      if (r.kodeToko && !map.has(r.kodeToko)) map.set(r.kodeToko, r.namaToko || r.kodeToko);
    }
    for (const s of rawSales) {
      if (s.kodeToko && !map.has(s.kodeToko)) map.set(s.kodeToko, s.namaToko || s.kodeToko);
    }
    return Array.from(map.entries())
      .map(([kodeToko, namaToko]) => ({ kodeToko, namaToko }))
      .sort((a, b) => a.namaToko.localeCompare(b.namaToko));
  }, [rawSales, rawSoh]);

  const skuSummaries = useMemo(() => {
    const scopedSales = selectedStore === 'all'
      ? rawSales
      : rawSales.filter((s) => s.kodeToko === selectedStore);
    const scopedSoh = selectedStore === 'all'
      ? rawSoh
      : rawSoh.filter((s) => s.kodeToko === selectedStore);
    const scopedPeriodSales = selectedStore === 'all'
      ? periodSales
      : periodSales.filter((s) => s.kodeToko === selectedStore);

    // Peta qty penjualan murni sesuai periode terpilih (bukan rolling 3 bulan) per SKU & toko
    const periodQtyBySkuStore = new Map<string, Map<string, number>>();
    for (const s of scopedPeriodSales) {
      let storeMap = periodQtyBySkuStore.get(s.kodeProduk);
      if (!storeMap) {
        storeMap = new Map<string, number>();
        periodQtyBySkuStore.set(s.kodeProduk, storeMap);
      }
      storeMap.set(s.kodeToko, (storeMap.get(s.kodeToko) || 0) + s.qty);
    }

    // Avg/Bln dan Status moving tetap menggunakan rolling 3 bulan agar klasifikasi akurat,
    // sementara salesQty per toko disesuaikan murni ke periode terpilih di pojok atas.
    return getSkuSummaries(scopedSales, scopedSoh).map((sku) => {
      const storeMap = periodQtyBySkuStore.get(sku.kodeProduk);
      return {
        ...sku,
        storeDetails: sku.storeDetails.map((d) => ({
          ...d,
          salesQty: storeMap?.get(d.kodeToko) ?? 0,
        })),
      };
    });
  }, [rawSales, periodSales, rawSoh, selectedStore]);

  const tabSkus = useMemo(() => {
    if (brandTab === 'ALL') return skuSummaries;
    return skuSummaries.filter((s) => normalizeBrandName(s.brand) === brandTab);
  }, [skuSummaries, brandTab]);

  const kpis = useMemo(() => {
    let totalSoh = 0;
    let totalValue = 0;
    let totalQtySold = 0;
    let totalRevenue = 0;
    const counts = { very_fast: 0, fast: 0, medium: 0, slow: 0, dead: 0 };

    for (const s of tabSkus) {
      totalSoh += s.totalSoh;
      totalValue += s.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
      totalQtySold += s.totalQtySold;
      totalRevenue += s.totalRevenue;
      counts[s.movingClass]++;
    }

    return {
      totalSkus: tabSkus.length,
      totalSoh,
      totalValue,
      totalQtySold,
      totalRevenue,
      counts,
    };
  }, [tabSkus]);

  const periodKpis = useMemo(() => {
    const scoped = periodSales.filter((s) => {
      if (selectedStore !== 'all' && s.kodeToko !== selectedStore) return false;
      if (brandTab !== 'ALL' && normalizeBrandName(s.brand) !== brandTab) return false;
      return true;
    });

    let totalQty = 0;
    let totalRevenue = 0;
    let afterMarketRevenue = 0;
    let oemRevenue = 0;
    const txns = new Set<string>();

    for (const s of scoped) {
      totalQty += s.qty;
      totalRevenue += s.subtotal;
      if (s.nomorTransaksi) txns.add(s.nomorTransaksi);
      const b = normalizeBrandName(s.brand);
      if (b === 'AFTER MARKET') afterMarketRevenue += s.subtotal;
      else if (b === 'OEM') oemRevenue += s.subtotal;
    }

    const totalAllSalesRevenue =
      selectedStore === 'all'
        ? allPeriodRevenue.total
        : (allPeriodRevenue.byStore[selectedStore] || 0);
    const contributionPct =
      totalAllSalesRevenue > 0 ? (totalRevenue / totalAllSalesRevenue) * 100 : 0;

    return {
      totalQty,
      totalRevenue,
      afterMarketRevenue,
      oemRevenue,
      txCount: txns.size,
      totalAllSalesRevenue,
      contributionPct,
    };
  }, [periodSales, allPeriodRevenue, selectedStore, brandTab]);

  // Options for Excel-style column filters
  const skuOptions = useMemo(
    () =>
      tabSkus
        .map((s) => ({ value: s.kodeProduk, label: s.kodeProduk, sublabel: s.namaPanjang }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [tabSkus]
  );

  const brandOptions = useMemo(
    () =>
      Array.from(new Set(tabSkus.map((s) => normalizeBrandName(s.brand || '-'))))
        .sort((a, b) => a.localeCompare(b))
        .map((b) => ({ value: b, label: b })),
    [tabSkus]
  );

  const categoryOptions = useMemo(
    () =>
      Array.from(new Set(tabSkus.map((s) => s.category || '-')))
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    [tabSkus]
  );

  const tagOptions = useMemo(
    () =>
      Array.from(new Set(tabSkus.map((s) => s.tagProduk || '-')))
        .sort((a, b) => a.localeCompare(b))
        .map((t) => ({ value: t, label: t === '-' ? 'Tanpa Tag' : `Tag ${t}` })),
    [tabSkus]
  );

  const movingOptions = useMemo(
    () =>
      (['very_fast', 'fast', 'medium', 'slow', 'dead'] as const).map((m) => ({
        value: m,
        label: MOVING_LABELS[m].label,
      })),
    []
  );

  const storeFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const sku of tabSkus) {
      for (const d of sku.storeDetails) {
        if ((d.soh > 0 || d.salesQty > 0) && !map.has(d.kodeToko)) {
          map.set(d.kodeToko, d.namaToko || d.kodeToko);
        }
      }
    }
    return Array.from(map.entries())
      .map(([kodeToko, namaToko]) => ({ value: kodeToko, label: namaToko, sublabel: kodeToko }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [tabSkus]);

  const filteredSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tabSkus.filter((s) => {
      if (skuFilter && !skuFilter.includes(s.kodeProduk)) return false;
      if (brandFilter && !brandFilter.includes(normalizeBrandName(s.brand || '-'))) return false;
      if (categoryFilter && !categoryFilter.includes(s.category || '-')) return false;
      if (tagFilter && !tagFilter.includes(s.tagProduk || '-')) return false;
      if (movingFilter && !movingFilter.includes(s.movingClass)) return false;
      if (storeFilter) {
        const hasStore = s.storeDetails.some(
          (d) => (d.soh > 0 || d.salesQty > 0) && storeFilter.includes(d.kodeToko)
        );
        if (!hasStore) return false;
      }
      if (!q) return true;
      return (
        s.kodeProduk.toLowerCase().includes(q) ||
        s.namaPanjang.toLowerCase().includes(q) ||
        s.brand.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.storeDetails.some(
          (d) =>
            (d.soh > 0 || d.salesQty > 0) &&
            (d.namaToko.toLowerCase().includes(q) || d.kodeToko.toLowerCase().includes(q))
        )
      );
    });

    if (!sortKey || !sortDir) return list;
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'kodeProduk') cmp = a.kodeProduk.localeCompare(b.kodeProduk);
      else if (sortKey === 'brand') cmp = (a.brand || '').localeCompare(b.brand || '') || (a.category || '').localeCompare(b.category || '');
      else if (sortKey === 'avgMonthlySales') cmp = a.avgMonthlySales - b.avgMonthlySales;
      else if (sortKey === 'totalSoh') cmp = a.totalSoh - b.totalSoh;
      else if (sortKey === 'totalQtySold') cmp = a.totalQtySold - b.totalQtySold;
      else if (sortKey === 'stockValue') {
        const valA = a.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
        const valB = b.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
        cmp = valA - valB;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    tabSkus,
    searchQuery,
    skuFilter,
    brandFilter,
    categoryFilter,
    tagFilter,
    movingFilter,
    storeFilter,
    sortKey,
    sortDir,
  ]);

  const hasAnyFilter =
    searchQuery !== '' ||
    skuFilter !== null ||
    brandFilter !== null ||
    categoryFilter !== null ||
    tagFilter !== null ||
    movingFilter !== null ||
    storeFilter !== null ||
    sortKey !== null;

  const resetAllFilters = () => {
    setSearchQuery('');
    setSkuFilter(null);
    setBrandFilter(null);
    setCategoryFilter(null);
    setTagFilter(null);
    setMovingFilter(null);
    setStoreFilter(null);
    setSortKey(null);
    setSortDir(null);
  };

  const handleSort = (key: SortKey, dir: 'asc' | 'desc' | null) => {
    if (!dir) {
      setSortKey(null);
      setSortDir(null);
    } else {
      setSortKey(key);
      setSortDir(dir);
    }
  };

  // Penjualan Partshop per Toko aggregation (berdasarkan periode terpilih)
  const partshopStoreSummaries = useMemo<PartshopStoreSummary[]>(() => {
    const scoped = periodSales.filter((s) => {
      if (selectedStore !== 'all' && s.kodeToko !== selectedStore) return false;
      if (brandTab !== 'ALL' && normalizeBrandName(s.brand) !== brandTab) return false;
      return true;
    });

    const storeMap = new Map<
      string,
      {
        kodeToko: string;
        namaToko: string;
        namaCabang: string;
        txns: Set<string>;
        totalQty: number;
        totalRevenue: number;
        afterMarketQty: number;
        afterMarketRevenue: number;
        oemQty: number;
        oemRevenue: number;
        itemMap: Map<string, PartshopStoreItem>;
      }
    >();

    for (const s of scoped) {
      if (!storeMap.has(s.kodeToko)) {
        storeMap.set(s.kodeToko, {
          kodeToko: s.kodeToko,
          namaToko: s.namaToko || s.kodeToko,
          namaCabang: s.namaCabang || '-',
          txns: new Set(),
          totalQty: 0,
          totalRevenue: 0,
          afterMarketQty: 0,
          afterMarketRevenue: 0,
          oemQty: 0,
          oemRevenue: 0,
          itemMap: new Map(),
        });
      }
      const entry = storeMap.get(s.kodeToko)!;
      if (s.nomorTransaksi) entry.txns.add(s.nomorTransaksi);
      entry.totalQty += s.qty;
      entry.totalRevenue += s.subtotal;

      const normBrand = normalizeBrandName(s.brand);
      if (normBrand === 'AFTER MARKET') {
        entry.afterMarketQty += s.qty;
        entry.afterMarketRevenue += s.subtotal;
      } else if (normBrand === 'OEM') {
        entry.oemQty += s.qty;
        entry.oemRevenue += s.subtotal;
      }

      const itemKey = s.kodeProduk;
      if (!entry.itemMap.has(itemKey)) {
        entry.itemMap.set(itemKey, {
          kodeProduk: s.kodeProduk,
          namaPanjang: s.namaPanjang,
          brand: s.brand,
          category: s.category,
          qty: 0,
          revenue: 0,
        });
      }
      const item = entry.itemMap.get(itemKey)!;
      item.qty += s.qty;
      item.revenue += s.subtotal;
    }

    return Array.from(storeMap.values()).map((e) => {
      const txCount = e.txns.size;
      const items = Array.from(e.itemMap.values()).sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);
      return {
        kodeToko: e.kodeToko,
        namaToko: e.namaToko,
        namaCabang: e.namaCabang,
        txCount,
        skuCount: items.length,
        totalQty: e.totalQty,
        totalRevenue: e.totalRevenue,
        afterMarketQty: e.afterMarketQty,
        afterMarketRevenue: e.afterMarketRevenue,
        oemQty: e.oemQty,
        oemRevenue: e.oemRevenue,
        avgPerTx: txCount > 0 ? e.totalRevenue / txCount : 0,
        items,
      };
    });
  }, [periodSales, selectedStore, brandTab]);

  const storeFilterListOptions = useMemo(
    () =>
      partshopStoreSummaries
        .map((s) => ({ value: s.kodeToko, label: s.namaToko, sublabel: s.kodeToko }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [partshopStoreSummaries]
  );

  const branchFilterOptions = useMemo(
    () =>
      Array.from(new Set(partshopStoreSummaries.map((s) => s.namaCabang || '-')))
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    [partshopStoreSummaries]
  );

  const filteredPartshopStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    const list = partshopStoreSummaries.filter((s) => {
      if (storeNameFilter && !storeNameFilter.includes(s.kodeToko)) return false;
      if (branchFilter && !branchFilter.includes(s.namaCabang || '-')) return false;
      if (!q) return true;
      return (
        s.namaToko.toLowerCase().includes(q) ||
        s.kodeToko.toLowerCase().includes(q) ||
        s.namaCabang.toLowerCase().includes(q)
      );
    });

    if (!storeSortKey || !storeSortDir) return list;
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (storeSortKey === 'namaToko') cmp = a.namaToko.localeCompare(b.namaToko);
      else if (storeSortKey === 'namaCabang') cmp = a.namaCabang.localeCompare(b.namaCabang);
      else if (storeSortKey === 'txCount') cmp = a.txCount - b.txCount;
      else if (storeSortKey === 'skuCount') cmp = a.skuCount - b.skuCount;
      else if (storeSortKey === 'totalQty') cmp = a.totalQty - b.totalQty;
      else if (storeSortKey === 'totalRevenue') cmp = a.totalRevenue - b.totalRevenue;
      else if (storeSortKey === 'avgPerTx') cmp = a.avgPerTx - b.avgPerTx;
      return storeSortDir === 'asc' ? cmp : -cmp;
    });
  }, [partshopStoreSummaries, storeSearch, storeNameFilter, branchFilter, storeSortKey, storeSortDir]);

  const handleStoreSort = (key: StoreSortKey, dir: 'asc' | 'desc' | null) => {
    if (!dir) {
      setStoreSortKey(null);
      setStoreSortDir(null);
    } else {
      setStoreSortKey(key);
      setStoreSortDir(dir);
    }
  };

  const hasAnyStoreFilter =
    storeSearch !== '' || storeNameFilter !== null || branchFilter !== null || storeSortKey !== null;

  const resetStoreFilters = () => {
    setStoreSearch('');
    setStoreNameFilter(null);
    setBranchFilter(null);
    setStoreSortKey('totalRevenue');
    setStoreSortDir('desc');
  };

  // Daftar Penjualan Part Partshop (berdasarkan detail nama part, urut terbanyak -> terkecil)
  const partSalesSummaries = useMemo<PartSalesSummary[]>(() => {
    const scoped = periodSales.filter((s) => {
      if (selectedStore !== 'all' && s.kodeToko !== selectedStore) return false;
      if (brandTab !== 'ALL' && normalizeBrandName(s.brand) !== brandTab) return false;
      return true;
    });

    const map = new Map<
      string,
      {
        kodeProduk: string;
        namaPanjang: string;
        brand: string;
        category: string;
        txns: Set<string>;
        totalQty: number;
        totalRevenue: number;
        storeMap: Map<string, { kodeToko: string; namaToko: string; qty: number; revenue: number }>;
      }
    >();

    for (const s of scoped) {
      if (!map.has(s.kodeProduk)) {
        map.set(s.kodeProduk, {
          kodeProduk: s.kodeProduk,
          namaPanjang: s.namaPanjang || s.kodeProduk,
          brand: s.brand,
          category: s.category,
          txns: new Set(),
          totalQty: 0,
          totalRevenue: 0,
          storeMap: new Map(),
        });
      }
      const entry = map.get(s.kodeProduk)!;
      if (s.nomorTransaksi) entry.txns.add(s.nomorTransaksi);
      entry.totalQty += s.qty;
      entry.totalRevenue += s.subtotal;

      if (!entry.storeMap.has(s.kodeToko)) {
        entry.storeMap.set(s.kodeToko, {
          kodeToko: s.kodeToko,
          namaToko: s.namaToko || s.kodeToko,
          qty: 0,
          revenue: 0,
        });
      }
      const st = entry.storeMap.get(s.kodeToko)!;
      st.qty += s.qty;
      st.revenue += s.subtotal;
    }

    return Array.from(map.values())
      .map((e) => {
        const stores = Array.from(e.storeMap.values()).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
        return {
          kodeProduk: e.kodeProduk,
          namaPanjang: e.namaPanjang,
          brand: e.brand,
          category: e.category,
          txCount: e.txns.size,
          storeCount: stores.length,
          totalQty: e.totalQty,
          totalRevenue: e.totalRevenue,
          avgPrice: e.totalQty > 0 ? e.totalRevenue / e.totalQty : 0,
          stores,
        };
      })
      .sort((a, b) => b.totalQty - a.totalQty || b.totalRevenue - a.totalRevenue);
  }, [periodSales, selectedStore, brandTab]);

  const partSalesSkuOptions = useMemo(
    () =>
      partSalesSummaries
        .map((p) => ({ value: p.kodeProduk, label: p.namaPanjang, sublabel: p.kodeProduk }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [partSalesSummaries]
  );

  const partSalesBrandOptions = useMemo(
    () =>
      Array.from(new Set(partSalesSummaries.map((p) => normalizeBrandName(p.brand || '-'))))
        .sort((a, b) => a.localeCompare(b))
        .map((b) => ({ value: b, label: b })),
    [partSalesSummaries]
  );

  const partSalesCatOptions = useMemo(
    () =>
      Array.from(new Set(partSalesSummaries.map((p) => p.category || '-')))
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    [partSalesSummaries]
  );

  const filteredPartSales = useMemo(() => {
    const q = partSalesSearch.trim().toLowerCase();
    const list = partSalesSummaries.filter((p) => {
      if (partSalesSkuFilter && !partSalesSkuFilter.includes(p.kodeProduk)) return false;
      if (partSalesBrandFilter && !partSalesBrandFilter.includes(normalizeBrandName(p.brand || '-'))) return false;
      if (partSalesCatFilter && !partSalesCatFilter.includes(p.category || '-')) return false;
      if (!q) return true;
      return (
        p.namaPanjang.toLowerCase().includes(q) ||
        p.kodeProduk.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });

    if (!partSalesSortKey || !partSalesSortDir) return list;
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (partSalesSortKey === 'namaPanjang') cmp = a.namaPanjang.localeCompare(b.namaPanjang);
      else if (partSalesSortKey === 'brand') cmp = (a.brand || '').localeCompare(b.brand || '');
      else if (partSalesSortKey === 'txCount') cmp = a.txCount - b.txCount;
      else if (partSalesSortKey === 'storeCount') cmp = a.storeCount - b.storeCount;
      else if (partSalesSortKey === 'totalQty') cmp = a.totalQty - b.totalQty || a.totalRevenue - b.totalRevenue;
      else if (partSalesSortKey === 'totalRevenue') cmp = a.totalRevenue - b.totalRevenue;
      else if (partSalesSortKey === 'avgPrice') cmp = a.avgPrice - b.avgPrice;
      return partSalesSortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    partSalesSummaries,
    partSalesSearch,
    partSalesSkuFilter,
    partSalesBrandFilter,
    partSalesCatFilter,
    partSalesSortKey,
    partSalesSortDir,
  ]);

  const handlePartSalesSort = (key: PartSalesSortKey, dir: 'asc' | 'desc' | null) => {
    if (!dir) {
      setPartSalesSortKey(null);
      setPartSalesSortDir(null);
    } else {
      setPartSalesSortKey(key);
      setPartSalesSortDir(dir);
    }
  };

  const hasAnyPartSalesFilter =
    partSalesSearch !== '' ||
    partSalesSkuFilter !== null ||
    partSalesBrandFilter !== null ||
    partSalesCatFilter !== null ||
    partSalesSortKey !== 'totalQty' ||
    partSalesSortDir !== 'desc';

  const resetPartSalesFilters = () => {
    setPartSalesSearch('');
    setPartSalesSkuFilter(null);
    setPartSalesBrandFilter(null);
    setPartSalesCatFilter(null);
    setPartSalesSortKey('totalQty');
    setPartSalesSortDir('desc');
  };

  // Model Kendaraan aggregation (berdasarkan nama part, urut terbanyak -> tersedikit)
  const vehicleModelSummaries = useMemo<VehicleModelSummary[]>(() => {
    const scoped = periodSales.filter((s) => {
      if (selectedStore !== 'all' && s.kodeToko !== selectedStore) return false;
      if (brandTab !== 'ALL' && normalizeBrandName(s.brand) !== brandTab) return false;
      return true;
    });

    const map = new Map<
      string,
      {
        model: string;
        txns: Set<string>;
        stores: Set<string>;
        totalQty: number;
        totalRevenue: number;
        partMap: Map<string, { kodeProduk: string; namaPanjang: string; brand: string; category: string; qty: number; revenue: number }>;
      }
    >();

    for (const s of scoped) {
      const models = extractVehicleModels(s.namaPanjang);
      for (const model of models) {
        if (!map.has(model)) {
          map.set(model, {
            model,
            txns: new Set(),
            stores: new Set(),
            totalQty: 0,
            totalRevenue: 0,
            partMap: new Map(),
          });
        }
        const entry = map.get(model)!;
        if (s.nomorTransaksi) entry.txns.add(s.nomorTransaksi);
        if (s.kodeToko) entry.stores.add(s.kodeToko);
        entry.totalQty += s.qty;
        entry.totalRevenue += s.subtotal;

        if (!entry.partMap.has(s.kodeProduk)) {
          entry.partMap.set(s.kodeProduk, {
            kodeProduk: s.kodeProduk,
            namaPanjang: s.namaPanjang,
            brand: s.brand,
            category: s.category,
            qty: 0,
            revenue: 0,
          });
        }
        const p = entry.partMap.get(s.kodeProduk)!;
        p.qty += s.qty;
        p.revenue += s.subtotal;
      }
    }

    return Array.from(map.values())
      .map((e) => {
        const parts = Array.from(e.partMap.values()).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
        return {
          model: e.model,
          skuCount: parts.length,
          txCount: e.txns.size,
          storeCount: e.stores.size,
          totalQty: e.totalQty,
          totalRevenue: e.totalRevenue,
          parts,
        };
      })
      .sort((a, b) => b.totalQty - a.totalQty || b.totalRevenue - a.totalRevenue);
  }, [periodSales, selectedStore, brandTab]);

  const vehicleModelOptions = useMemo(
    () =>
      vehicleModelSummaries
        .map((v) => ({ value: v.model, label: v.model }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [vehicleModelSummaries]
  );

  const filteredVehicleModels = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    const list = vehicleModelSummaries.filter((v) => {
      if (vehicleModelFilter && !vehicleModelFilter.includes(v.model)) return false;
      if (!q) return true;
      return (
        v.model.toLowerCase().includes(q) ||
        v.parts.some((p) => p.namaPanjang.toLowerCase().includes(q) || p.kodeProduk.toLowerCase().includes(q))
      );
    });

    if (!vehicleSortKey || !vehicleSortDir) return list;
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (vehicleSortKey === 'model') cmp = a.model.localeCompare(b.model);
      else if (vehicleSortKey === 'skuCount') cmp = a.skuCount - b.skuCount;
      else if (vehicleSortKey === 'txCount') cmp = a.txCount - b.txCount;
      else if (vehicleSortKey === 'storeCount') cmp = a.storeCount - b.storeCount;
      else if (vehicleSortKey === 'totalQty') cmp = a.totalQty - b.totalQty || a.totalRevenue - b.totalRevenue;
      else if (vehicleSortKey === 'totalRevenue') cmp = a.totalRevenue - b.totalRevenue;
      return vehicleSortDir === 'asc' ? cmp : -cmp;
    });
  }, [vehicleModelSummaries, vehicleSearch, vehicleModelFilter, vehicleSortKey, vehicleSortDir]);

  const handleVehicleSort = (key: VehicleSortKey, dir: 'asc' | 'desc' | null) => {
    if (!dir) {
      setVehicleSortKey(null);
      setVehicleSortDir(null);
    } else {
      setVehicleSortKey(key);
      setVehicleSortDir(dir);
    }
  };

  const totalVehicleQty = useMemo(
    () => vehicleModelSummaries.reduce((acc, v) => acc + v.totalQty, 0),
    [vehicleModelSummaries]
  );

  const hasAnyVehicleFilter =
    vehicleSearch !== '' ||
    vehicleModelFilter !== null ||
    vehicleSortKey !== 'totalQty' ||
    vehicleSortDir !== 'desc';

  const resetVehicleFilters = () => {
    setVehicleSearch('');
    setVehicleModelFilter(null);
    setVehicleSortKey('totalQty');
    setVehicleSortDir('desc');
  };

  const selectedPartSaleVehicleData = useMemo(() => {
    if (!selectedPartSale) {
      return {
        specs: { models: [] as string[], yearRange: null as string | null, positions: [] as string[] },
        transactions: [] as SalesRecord[],
        uniqueVehicles: 0,
        vehiclesPerStore: new Map<string, number>(),
      };
    }

    const specs = extractPartVehicleSpecs(selectedPartSale.namaPanjang);
    const transactions = periodSales
      .filter((s) => {
        if (s.kodeProduk !== selectedPartSale.kodeProduk) return false;
        if (selectedStore !== 'all' && s.kodeToko !== selectedStore) return false;
        if (brandTab !== 'ALL' && normalizeBrandName(s.brand) !== brandTab) return false;
        return true;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || b.qty - a.qty);

    const uniqueNopol = new Set<string>();
    const storeNopolMap = new Map<string, Set<string>>();
    for (const tx of transactions) {
      const nopol = (tx.noPolisi || '').trim().toUpperCase();
      if (nopol) {
        uniqueNopol.add(nopol);
        if (!storeNopolMap.has(tx.kodeToko)) storeNopolMap.set(tx.kodeToko, new Set());
        storeNopolMap.get(tx.kodeToko)!.add(nopol);
      }
    }
    const vehiclesPerStore = new Map<string, number>();
    for (const [k, set] of storeNopolMap.entries()) {
      vehiclesPerStore.set(k, set.size);
    }

    return {
      specs,
      transactions,
      uniqueVehicles: uniqueNopol.size,
      vehiclesPerStore,
    };
  }, [selectedPartSale, periodSales, selectedStore, brandTab]);

  useEffect(() => {
    setVisiblePartCount(100);
  }, [brandTab, selectedStore, searchQuery, skuFilter, brandFilter, categoryFilter, tagFilter, movingFilter, storeFilter, sortKey, sortDir]);

  useEffect(() => {
    setVisiblePartSalesCount(100);
  }, [brandTab, selectedStore, partSalesSearch, partSalesSkuFilter, partSalesBrandFilter, partSalesCatFilter, partSalesSortKey, partSalesSortDir]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground animate-pulse">Memuat data PartShop...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-10">
      <PageHeader
        title="PartShop"
        description="Menu khusus untuk mengelola dan menganalisa part golongan AFTER MARKET & OEM"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto mt-2 lg:mt-0">
          {storeOptions.length > 0 && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap hidden sm:inline">Toko:</span>
              <Select value={selectedStore} onValueChange={setSelectedStore}>
                <SelectTrigger className="w-full sm:w-[200px] h-9 bg-background/80">
                  <Store className="w-3.5 h-3.5 mr-1.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Semua Toko" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Toko (Nasional)</SelectItem>
                  {storeOptions.map((store) => (
                    <SelectItem key={store.kodeToko} value={store.kodeToko}>
                      {store.namaToko}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {availablePeriods.length > 0 && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap hidden sm:inline">Periode:</span>
              <PeriodMultiSelect
                availablePeriods={availablePeriods}
                selectedPeriods={selectedPeriods}
                onChange={setSelectedPeriods}
              />
            </div>
          )}
        </div>
      </PageHeader>

      {/* KPI Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <Card className="p-4 border-border/50 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Total SKU</span>
              <Package className="w-4 h-4 text-accent shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1.5 tabular-nums">{kpis.totalSkus.toLocaleString()}</div>
          </div>
          <div className="text-[10.5px] text-muted-foreground mt-2 leading-snug">
            VF: {kpis.counts.very_fast} · F: {kpis.counts.fast} · M: {kpis.counts.medium} · S: {kpis.counts.slow} · D: {kpis.counts.dead}
          </div>
        </Card>
        <Card className="p-4 border-border/50 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Total Stok (SOH)</span>
              <Boxes className="w-4 h-4 text-blue-500 shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1.5 tabular-nums">{kpis.totalSoh.toLocaleString()}</div>
          </div>
          <div className="text-[11px] text-muted-foreground mt-2">Unit tersedia di toko</div>
        </Card>
        <Card className="p-4 border-border/50 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Nilai Stok (HPP)</span>
              <DollarSign className="w-4 h-4 text-emerald-500 shrink-0" />
            </div>
            <div className="text-base sm:text-lg xl:text-[19px] 2xl:text-xl font-bold mt-1.5 whitespace-nowrap tabular-nums">
              {formatCurrency(kpis.totalValue)}
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground mt-2">Total valuasi stok</div>
        </Card>
        <Card className="p-4 border-border/50 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Total Qty Penjualan</span>
              <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1.5 whitespace-nowrap tabular-nums">
              {periodKpis.totalQty.toLocaleString()} unit
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground mt-2 leading-snug">
            {periodKpis.txCount.toLocaleString()} transaksi
            {salesHistoryPeriods.length > 1 && ` · ${salesHistoryPeriods.length} bln: ${kpis.totalQtySold.toLocaleString()} unit`}
          </div>
        </Card>
        <Card className="p-4 border-accent/40 bg-accent/5 sm:col-span-2 lg:col-span-1 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Total Revenue PartShop</span>
              <DollarSign className="w-4 h-4 text-accent shrink-0" />
            </div>
            <div className="text-base sm:text-lg xl:text-[19px] 2xl:text-xl font-bold text-accent mt-1.5 whitespace-nowrap tabular-nums">
              {formatCurrency(periodKpis.totalRevenue)}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
              <Badge
                variant="outline"
                title={`Total Sales Revenue: ${formatCurrency(periodKpis.totalAllSalesRevenue)}`}
                className="text-[10.5px] font-semibold px-1.5 py-0 border-accent/40 bg-accent/10 text-accent tabular-nums whitespace-nowrap"
              >
                {periodKpis.contributionPct > 0 && periodKpis.contributionPct < 1
                  ? periodKpis.contributionPct.toFixed(2)
                  : periodKpis.contributionPct.toFixed(1)}% dari Total Sales
              </Badge>
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground mt-2 leading-snug">
            {brandTab === 'ALL' ? (
              <div className="flex flex-col gap-0.5">
                <span className="whitespace-nowrap">AM: {formatCurrency(periodKpis.afterMarketRevenue)}</span>
                <span className="whitespace-nowrap">OEM: {formatCurrency(periodKpis.oemRevenue)}</span>
              </div>
            ) : (
              <span>Khusus brand {brandTab} (periode terpilih)</span>
            )}
          </div>
        </Card>
      </div>

      {/* Daftar SKU / Penjualan Partshop */}
      <Card className="border-border/40 shadow-md overflow-hidden">
        <CardHeader className="pb-3 border-b bg-muted/20 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="w-full xl:w-auto">
              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
                <TabsList className="w-full sm:w-auto flex-wrap h-auto justify-start gap-1">
                  <TabsTrigger value="parts" className="text-xs px-2.5 py-1.5">Daftar Part &amp; Stok</TabsTrigger>
                  <TabsTrigger value="partshop" className="text-xs px-2.5 py-1.5">Penjualan per Toko ({partshopStoreSummaries.length})</TabsTrigger>
                  <TabsTrigger value="part_sales" className="text-xs px-2.5 py-1.5">Penjualan per Part ({partSalesSummaries.length})</TabsTrigger>
                  <TabsTrigger value="vehicle_models" className="text-xs px-2.5 py-1.5">Model Kendaraan ({vehicleModelSummaries.length})</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="w-full xl:w-auto">
              <Tabs value={brandTab} onValueChange={(v) => setBrandTab(v as BrandTab)}>
                <TabsList className="w-full sm:w-auto flex-wrap h-auto justify-start gap-1">
                  <TabsTrigger value="ALL" className="text-xs px-2.5 py-1.5">Semua ({skuSummaries.length})</TabsTrigger>
                  <TabsTrigger value="AFTER MARKET" className="text-xs px-2.5 py-1.5">
                    AFTER MARKET ({skuSummaries.filter((s) => normalizeBrandName(s.brand) === 'AFTER MARKET').length})
                  </TabsTrigger>
                  <TabsTrigger value="OEM" className="text-xs px-2.5 py-1.5">
                    OEM ({skuSummaries.filter((s) => normalizeBrandName(s.brand) === 'OEM').length})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg font-bold">
                {viewMode === 'parts'
                  ? 'Daftar Part PartShop (After Market & OEM)'
                  : viewMode === 'partshop'
                    ? 'Penjualan Partshop Setiap Toko'
                    : viewMode === 'part_sales'
                      ? 'Daftar Penjualan Part Partshop (Terbanyak → Terkecil)'
                      : 'Daftar Model Kendaraan (Terbanyak → Tersedikit)'}
              </CardTitle>
              <CardDescription className="text-xs">
                {viewMode === 'parts' ? (
                  <>
                    Klik header kolom untuk filter bergaya Excel atau klik baris untuk detail stok per toko
                    {salesHistoryPeriods.length > 1 && (
                      <span className="ml-2 text-accent font-medium">
                        • Basis sales: {salesHistoryPeriods.length} bulan ({[...salesHistoryPeriods].reverse().join(', ')})
                      </span>
                    )}
                  </>
                ) : viewMode === 'partshop' ? (
                  'Ringkasan penjualan part AFTER MARKET & OEM per toko pada periode terpilih. Klik baris toko untuk melihat daftar part terjual.'
                ) : viewMode === 'part_sales' ? (
                  'Daftar penjualan part dari partshop berdasarkan detail nama part, diurutkan dari penjualan terbanyak ke terkecil.'
                ) : (
                  'Daftar model kendaraan berdasarkan detail nama part yang terjual, diurutkan dari terbanyak hingga tersedikit.'
                )}
              </CardDescription>
            </div>
          </div>

          {viewMode === 'parts' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari SKU, nama part, kategori, atau toko..."
                    className="pl-9 h-9 bg-background/80"
                  />
                </div>
                {hasAnyFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                    onClick={resetAllFilters}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Reset Filter
                  </Button>
                )}
              </div>
              <div className="text-xs text-muted-foreground font-medium">
                Menampilkan <span className="font-bold text-foreground">{filteredSkus.length}</span> dari {tabSkus.length} SKU
              </div>
            </div>
          ) : viewMode === 'partshop' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                    placeholder="Cari nama toko, kode toko, atau cabang..."
                    className="pl-9 h-9 bg-background/80"
                  />
                </div>
                {hasAnyStoreFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                    onClick={resetStoreFilters}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Reset Filter
                  </Button>
                )}
              </div>
              <div className="text-xs text-muted-foreground font-medium">
                Menampilkan <span className="font-bold text-foreground">{filteredPartshopStores.length}</span> dari {partshopStoreSummaries.length} toko
              </div>
            </div>
          ) : viewMode === 'part_sales' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={partSalesSearch}
                    onChange={(e) => setPartSalesSearch(e.target.value)}
                    placeholder="Cari nama part, SKU, brand, atau kategori..."
                    className="pl-9 h-9 bg-background/80"
                  />
                </div>
                {hasAnyPartSalesFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                    onClick={resetPartSalesFilters}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Reset Filter
                  </Button>
                )}
              </div>
              <div className="text-xs text-muted-foreground font-medium">
                Menampilkan <span className="font-bold text-foreground">{filteredPartSales.length}</span> dari {partSalesSummaries.length} part
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Cari model kendaraan atau nama part..."
                    className="pl-9 h-9 bg-background/80"
                  />
                </div>
                {hasAnyVehicleFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                    onClick={resetVehicleFilters}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Reset Filter
                  </Button>
                )}
              </div>
              <div className="text-xs text-muted-foreground font-medium">
                Menampilkan <span className="font-bold text-foreground">{filteredVehicleModels.length}</span> dari {vehicleModelSummaries.length} model kendaraan
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {viewMode === 'parts' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-2.5 py-2.5 w-[21%]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <ExcelColumnFilter
                        title="Part / SKU"
                        options={skuOptions}
                        selectedValues={skuFilter}
                        onChange={setSkuFilter}
                        sortDir={sortKey === 'kodeProduk' ? sortDir : null}
                        onSort={(dir) => handleSort('kodeProduk', dir)}
                      />
                      <ExcelColumnFilter
                        title="Tag"
                        options={tagOptions}
                        selectedValues={tagFilter}
                        onChange={setTagFilter}
                      />
                    </div>
                  </th>
                  <th className="px-2.5 py-2.5 w-[14%]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <ExcelColumnFilter
                        title="Brand"
                        options={brandOptions}
                        selectedValues={brandFilter}
                        onChange={setBrandFilter}
                        sortDir={sortKey === 'brand' ? sortDir : null}
                        onSort={(dir) => handleSort('brand', dir)}
                      />
                      <ExcelColumnFilter
                        title="Kategori"
                        options={categoryOptions}
                        selectedValues={categoryFilter}
                        onChange={setCategoryFilter}
                      />
                    </div>
                  </th>
                  <th className="px-2 py-2.5 w-[8%] text-center">
                    <ExcelColumnFilter
                      title="Status"
                      options={movingOptions}
                      selectedValues={movingFilter}
                      onChange={setMovingFilter}
                    />
                  </th>
                  <th className="px-2 py-2.5 w-[9%] text-right">
                    <ExcelColumnFilter
                      title="Avg/Bln"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'avgMonthlySales' ? sortDir : null}
                      onSort={(dir) => handleSort('avgMonthlySales', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-2 py-2.5 w-[7%] text-right">
                    <ExcelColumnFilter
                      title="SOH"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'totalSoh' ? sortDir : null}
                      onSort={(dir) => handleSort('totalSoh', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-2.5 py-2.5 w-[11%] text-right">
                    <ExcelColumnFilter
                      title="Nilai Stok"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'stockValue' ? sortDir : null}
                      onSort={(dir) => handleSort('stockValue', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-2.5 py-2.5 w-[30%]">
                    <ExcelColumnFilter
                      title="Lokasi Toko (SOH / Sales)"
                      options={storeFilterOptions}
                      selectedValues={storeFilter}
                      onChange={setStoreFilter}
                      align="end"
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredSkus.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-14 text-center text-muted-foreground">
                      Tidak ada data part AFTER MARKET / OEM untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredSkus.slice(0, visiblePartCount).map((sku) => {
                    const activeStores = sku.storeDetails
                      .filter((d) => d.soh > 0 || d.salesQty > 0)
                      .sort((a, b) => b.soh - a.soh || b.salesQty - a.salesQty);
                    const totalValue = sku.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
                    const badge = MOVING_LABELS[sku.movingClass];

                    return (
                      <tr
                        key={sku.kodeProduk}
                        className="hover:bg-muted/30 transition-colors align-top cursor-pointer"
                        onClick={() => setSelectedSku(sku)}
                      >
                        <td className="px-2.5 py-2.5">
                          <div className="font-bold font-mono text-xs">{sku.kodeProduk}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 whitespace-normal break-words leading-snug">
                            {sku.namaPanjang}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {sku.tagProduk && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                                Tag: {sku.tagProduk}
                              </Badge>
                            )}
                            {(sku.sellingPrice ?? 0) > 0 && (
                              <span className="text-[10.5px] font-mono font-semibold text-accent whitespace-nowrap">
                                Harga: {formatCurrency(sku.sellingPrice!)}
                              </span>
                            )}
                            {(sku.hpp ?? 0) > 0 && (
                              <span className="text-[10.5px] font-mono text-muted-foreground whitespace-nowrap">
                                HPP: {formatCurrency(sku.hpp!)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase whitespace-nowrap">
                            {sku.brand || '-'}
                          </Badge>
                          <div className="text-[11px] text-muted-foreground mt-1 break-words leading-snug">{sku.category || '-'}</div>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 font-bold uppercase whitespace-nowrap', badge.color)}>
                            {badge.label}
                          </Badge>
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-bold text-accent whitespace-nowrap">
                          {sku.avgMonthlySales.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-bold whitespace-nowrap">
                          {sku.totalSoh.toLocaleString()}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-xs whitespace-nowrap">
                          {formatCurrency(totalValue)}
                        </td>
                        <td className="px-2.5 py-2.5">
                          {activeStores.length === 0 ? (
                            <span className="text-xs text-muted-foreground italic">Tidak ada stok di toko</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {activeStores.map((st) => (
                                <span
                                  key={st.kodeToko}
                                  className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 px-1.5 py-0.5 rounded-md bg-muted/60 border border-border/50 text-[11px] max-w-full"
                                >
                                  <span className="font-medium text-foreground break-words">{st.namaToko || st.kodeToko}</span>
                                  <span className="text-muted-foreground font-mono whitespace-nowrap text-[10px]">
                                    ({st.soh.toLocaleString()} SOH{st.salesQty > 0 ? ` / ${st.salesQty.toLocaleString()} jual` : ''})
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {filteredSkus.length > visiblePartCount && (
              <div className="flex items-center justify-center gap-2 py-3 px-4 border-t bg-muted/10">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVisiblePartCount((c) => c + 100)}
                >
                  Tampilkan 100 lagi ({filteredSkus.length - visiblePartCount} tersisa)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setVisiblePartCount(filteredSkus.length)}
                >
                  Tampilkan Semua ({filteredSkus.length})
                </Button>
              </div>
            )}
          </div>
          ) : viewMode === 'partshop' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3 min-w-[200px]">
                    <ExcelColumnFilter
                      title="Toko"
                      options={storeFilterListOptions}
                      selectedValues={storeNameFilter}
                      onChange={setStoreNameFilter}
                      sortDir={storeSortKey === 'namaToko' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('namaToko', dir)}
                    />
                  </th>
                  <th className="px-4 py-3">
                    <ExcelColumnFilter
                      title="Cabang"
                      options={branchFilterOptions}
                      selectedValues={branchFilter}
                      onChange={setBranchFilter}
                      sortDir={storeSortKey === 'namaCabang' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('namaCabang', dir)}
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Transaksi"
                      align="end"
                      numericSort
                      sortDir={storeSortKey === 'txCount' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('txCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="SKU Terjual"
                      align="end"
                      numericSort
                      sortDir={storeSortKey === 'skuCount' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('skuCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Qty Terjual"
                      align="end"
                      numericSort
                      sortDir={storeSortKey === 'totalQty' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('totalQty', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Total Revenue"
                      align="end"
                      numericSort
                      sortDir={storeSortKey === 'totalRevenue' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('totalRevenue', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Avg / Transaksi"
                      align="end"
                      numericSort
                      sortDir={storeSortKey === 'avgPerTx' ? storeSortDir : null}
                      onSort={(dir) => handleStoreSort('avgPerTx', dir)}
                      className="ml-auto"
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredPartshopStores.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-14 text-center text-muted-foreground">
                      Belum ada data penjualan partshop AFTER MARKET / OEM pada periode terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredPartshopStores.map((st) => (
                    <tr
                      key={st.kodeToko}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => {
                        setStoreDetailSearch('');
                        setSelectedStoreDetail(st);
                      }}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{st.namaToko}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">{st.kodeToko}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {st.namaCabang}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {st.txCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {st.skuCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">
                        <div>{st.totalQty.toLocaleString()} unit</div>
                        {brandTab === 'ALL' && (
                          <div className="text-[10px] text-muted-foreground font-normal">
                            AM: {st.afterMarketQty.toLocaleString()} · OEM: {st.oemQty.toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-accent">
                        <div>{formatCurrency(st.totalRevenue)}</div>
                        {brandTab === 'ALL' && (
                          <div className="text-[10px] text-muted-foreground font-normal">
                            AM: {formatCurrency(st.afterMarketRevenue)} · OEM: {formatCurrency(st.oemRevenue)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {formatCurrency(Math.round(st.avgPerTx))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredPartshopStores.length > 0 && (
                <tfoot className="bg-muted/40 border-t font-bold text-xs sm:text-sm">
                  <tr>
                    <td className="px-4 py-3" colSpan={2}>
                      Total ({filteredPartshopStores.length} toko)
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {filteredPartshopStores.reduce((s, r) => s + r.txCount, 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">-</td>
                    <td className="px-4 py-3 text-right font-mono">
                      {filteredPartshopStores.reduce((s, r) => s + r.totalQty, 0).toLocaleString()} unit
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-accent">
                      {formatCurrency(filteredPartshopStores.reduce((s, r) => s + r.totalRevenue, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">-</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          ) : viewMode === 'part_sales' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3 w-12 text-center">#</th>
                  <th className="px-4 py-3 min-w-[260px]">
                    <ExcelColumnFilter
                      title="Detail Nama Part & SKU"
                      options={partSalesSkuOptions}
                      selectedValues={partSalesSkuFilter}
                      onChange={setPartSalesSkuFilter}
                      sortDir={partSalesSortKey === 'namaPanjang' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('namaPanjang', dir)}
                    />
                  </th>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ExcelColumnFilter
                        title="Brand"
                        options={partSalesBrandOptions}
                        selectedValues={partSalesBrandFilter}
                        onChange={setPartSalesBrandFilter}
                        sortDir={partSalesSortKey === 'brand' ? partSalesSortDir : null}
                        onSort={(dir) => handlePartSalesSort('brand', dir)}
                      />
                      <ExcelColumnFilter
                        title="Kategori"
                        options={partSalesCatOptions}
                        selectedValues={partSalesCatFilter}
                        onChange={setPartSalesCatFilter}
                      />
                    </div>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Transaksi"
                      align="end"
                      numericSort
                      sortDir={partSalesSortKey === 'txCount' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('txCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Toko Terjual"
                      align="end"
                      numericSort
                      sortDir={partSalesSortKey === 'storeCount' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('storeCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Qty Terjual"
                      align="end"
                      numericSort
                      sortDir={partSalesSortKey === 'totalQty' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('totalQty', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Total Revenue"
                      align="end"
                      numericSort
                      sortDir={partSalesSortKey === 'totalRevenue' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('totalRevenue', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Avg Harga"
                      align="end"
                      numericSort
                      sortDir={partSalesSortKey === 'avgPrice' ? partSalesSortDir : null}
                      onSort={(dir) => handlePartSalesSort('avgPrice', dir)}
                      className="ml-auto"
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredPartSales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-14 text-center text-muted-foreground">
                      Belum ada data penjualan part AFTER MARKET / OEM pada periode terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredPartSales.slice(0, visiblePartSalesCount).map((p, idx) => (
                    <tr
                      key={p.kodeProduk}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => setSelectedPartSale(p)}
                    >
                      <td className="px-4 py-3 text-center font-mono text-xs text-muted-foreground font-semibold">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 min-w-[260px]">
                        <div className="font-semibold text-foreground whitespace-normal break-words">
                          {p.namaPanjang}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono mt-0.5">{p.kodeProduk}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase">
                          {p.brand || '-'}
                        </Badge>
                        <div className="text-[11px] text-muted-foreground mt-1">{p.category || '-'}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {p.txCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {p.storeCount.toLocaleString()} toko
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                        {p.totalQty.toLocaleString()} unit
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-accent">
                        {formatCurrency(p.totalRevenue)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {formatCurrency(Math.round(p.avgPrice))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {filteredPartSales.length > visiblePartSalesCount && (
              <div className="flex items-center justify-center gap-2 py-3 px-4 border-t bg-muted/10">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVisiblePartSalesCount((c) => c + 100)}
                >
                  Tampilkan 100 lagi ({filteredPartSales.length - visiblePartSalesCount} tersisa)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setVisiblePartSalesCount(filteredPartSales.length)}
                >
                  Tampilkan Semua ({filteredPartSales.length})
                </Button>
              </div>
            )}
          </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3 w-12 text-center">#</th>
                  <th className="px-4 py-3 min-w-[220px]">
                    <ExcelColumnFilter
                      title="Model Kendaraan"
                      options={vehicleModelOptions}
                      selectedValues={vehicleModelFilter}
                      onChange={setVehicleModelFilter}
                      sortDir={vehicleSortKey === 'model' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('model', dir)}
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="SKU Terjual"
                      align="end"
                      numericSort
                      sortDir={vehicleSortKey === 'skuCount' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('skuCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Transaksi"
                      align="end"
                      numericSort
                      sortDir={vehicleSortKey === 'txCount' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('txCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Toko Terjual"
                      align="end"
                      numericSort
                      sortDir={vehicleSortKey === 'storeCount' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('storeCount', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Total Qty Terjual"
                      align="end"
                      numericSort
                      sortDir={vehicleSortKey === 'totalQty' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('totalQty', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Total Revenue"
                      align="end"
                      numericSort
                      sortDir={vehicleSortKey === 'totalRevenue' ? vehicleSortDir : null}
                      onSort={(dir) => handleVehicleSort('totalRevenue', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">Kontribusi Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredVehicleModels.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-14 text-center text-muted-foreground">
                      Belum ada data model kendaraan pada periode terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredVehicleModels.map((v, idx) => {
                    const share = totalVehicleQty > 0 ? (v.totalQty / totalVehicleQty) * 100 : 0;
                    return (
                      <tr
                        key={v.model}
                        className="hover:bg-muted/30 transition-colors cursor-pointer"
                        onClick={() => setSelectedVehicleModel(v)}
                      >
                        <td className="px-4 py-3 text-center font-mono text-xs text-muted-foreground font-semibold">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-semibold text-foreground">
                            <Car className="w-4 h-4 text-accent shrink-0" />
                            <span>{v.model}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {v.skuCount.toLocaleString()} SKU
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {v.txCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {v.storeCount.toLocaleString()} toko
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                          {v.totalQty.toLocaleString()} unit
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-accent">
                          {formatCurrency(v.totalRevenue)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden hidden sm:block">
                              <div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(share, 100)}%` }} />
                            </div>
                            <span className="font-mono text-xs">{share.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Penjualan per Part Dialog */}
      <Dialog
        open={!!selectedPartSale}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedPartSale(null);
            setPartSaleDetailSearch('');
            setPartSaleDetailTab('vehicles');
          }
        }}
      >
        <DialogContent className="max-w-4xl max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Car className="w-5 h-5 text-accent" />
              Detail Penjualan Part &amp; Kendaraan
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono font-semibold text-foreground">{selectedPartSale?.kodeProduk}</span> — {selectedPartSale?.namaPanjang}
            </DialogDescription>
          </DialogHeader>

          {selectedPartSale && (() => {
            const { specs, transactions, uniqueVehicles, vehiclesPerStore } = selectedPartSaleVehicleData;
            const q = partSaleDetailSearch.trim().toLowerCase();
            const filteredTx = q
              ? transactions.filter(
                  (tx) =>
                    (tx.noPolisi || '').toLowerCase().includes(q) ||
                    (tx.customer || '').toLowerCase().includes(q) ||
                    (tx.namaToko || '').toLowerCase().includes(q) ||
                    (tx.nomorTransaksi || '').toLowerCase().includes(q) ||
                    (tx.tanggal || '').toLowerCase().includes(q)
                )
              : transactions;

            return (
              <div className="flex flex-col gap-3 flex-1 min-h-0">
                {/* Info Kendaraan & Ringkasan Part */}
                <div className="rounded-xl border bg-muted/20 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground mr-1">Kompatibilitas Kendaraan:</span>
                    {specs.models.length > 0 ? (
                      specs.models.map((m) => (
                        <Badge key={m} variant="outline" className="text-[11px] border-accent/40 bg-accent/10 text-accent font-semibold gap-1">
                          <Car className="w-3 h-3" />
                          {m}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="outline" className="text-[11px] text-muted-foreground">Umum / Tidak spesifik</Badge>
                    )}
                    {specs.yearRange && (
                      <Badge variant="secondary" className="text-[11px] font-mono">
                        Tahun: {specs.yearRange}
                      </Badge>
                    )}
                    {specs.positions.map((pos) => (
                      <Badge key={pos} variant="secondary" className="text-[11px]">
                        Posisi: {pos}
                      </Badge>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg border bg-background/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Kendaraan (No. Polisi)</div>
                      <div className="font-bold font-mono text-foreground mt-0.5">
                        {uniqueVehicles > 0 ? `${uniqueVehicles.toLocaleString()} unit` : `${selectedPartSale.txCount.toLocaleString()} transaksi`}
                      </div>
                    </div>
                    <div className="rounded-lg border bg-background/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Total Qty Terjual</div>
                      <div className="font-bold font-mono text-foreground mt-0.5">
                        {selectedPartSale.totalQty.toLocaleString()} unit ({selectedPartSale.storeCount} toko)
                      </div>
                    </div>
                    <div className="rounded-lg border bg-background/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Total Revenue</div>
                      <div className="font-bold font-mono text-accent mt-0.5">{formatCurrency(selectedPartSale.totalRevenue)}</div>
                    </div>
                    <div className="rounded-lg border bg-background/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Harga Rata-rata / Unit</div>
                      <div className="font-bold font-mono text-foreground mt-0.5">{formatCurrency(Math.round(selectedPartSale.avgPrice))}</div>
                    </div>
                  </div>
                </div>

                <Tabs
                  value={partSaleDetailTab}
                  onValueChange={(v) => setPartSaleDetailTab(v as 'vehicles' | 'stores')}
                  className="flex flex-col flex-1 min-h-0"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <TabsList className="h-8 w-fit">
                      <TabsTrigger value="vehicles" className="text-xs px-3 h-7">
                        Data Kendaraan &amp; Transaksi ({transactions.length})
                      </TabsTrigger>
                      <TabsTrigger value="stores" className="text-xs px-3 h-7">
                        Per Toko ({selectedPartSale.stores.length})
                      </TabsTrigger>
                    </TabsList>
                    {partSaleDetailTab === 'vehicles' && (
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          value={partSaleDetailSearch}
                          onChange={(e) => setPartSaleDetailSearch(e.target.value)}
                          placeholder="Cari nopol, customer, toko..."
                          className="pl-8 h-8 text-xs"
                        />
                      </div>
                    )}
                  </div>

                  <TabsContent value="vehicles" className="mt-2 flex-1 min-h-0 flex flex-col">
                    <div className="border rounded-xl overflow-auto flex-1 shadow-sm">
                      <table className="w-full text-xs text-left border-collapse min-w-[640px]">
                        <thead className="sticky top-0 bg-muted z-10">
                          <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                            <th className="px-3 py-2.5">No. Polisi &amp; Customer</th>
                            <th className="px-3 py-2.5">Tanggal / No. Transaksi</th>
                            <th className="px-3 py-2.5">Toko</th>
                            <th className="px-3 py-2.5 text-right">Qty</th>
                            <th className="px-3 py-2.5 text-right">Harga / Unit</th>
                            <th className="px-3 py-2.5 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {filteredTx.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                                Tidak ada data transaksi kendaraan yang cocok.
                              </td>
                            </tr>
                          ) : (
                            filteredTx.map((tx, idx) => {
                              const unitPrice = tx.hargaJualNormal > 0 ? tx.hargaJualNormal : (tx.qty > 0 ? Math.round(tx.subtotal / tx.qty) : 0);
                              return (
                                <tr key={`${tx.nomorTransaksi}-${tx.kodeToko}-${idx}`} className="hover:bg-muted/30">
                                  <td className="px-3 py-2.5">
                                    {tx.noPolisi ? (
                                      <Badge variant="outline" className="font-mono text-[11px] font-bold px-2 py-0 bg-background">
                                        {tx.noPolisi.toUpperCase()}
                                      </Badge>
                                    ) : (
                                      <span className="text-muted-foreground italic text-[11px]">Tanpa No. Polisi</span>
                                    )}
                                    {tx.customer && (
                                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-[200px]" title={tx.customer}>
                                        {tx.customer}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <div className="font-mono text-xs">{tx.tanggal || '-'}</div>
                                    <div className="text-[10px] text-muted-foreground font-mono">{tx.nomorTransaksi || '-'}</div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-medium">{tx.namaToko || tx.kodeToko}</div>
                                    <div className="text-[10px] text-muted-foreground font-mono">{tx.kodeToko}</div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap">
                                    {tx.qty.toLocaleString()} unit
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                    {unitPrice > 0 ? formatCurrency(unitPrice) : '-'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono font-bold text-accent whitespace-nowrap">
                                    {formatCurrency(tx.subtotal)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </TabsContent>

                  <TabsContent value="stores" className="mt-2 flex-1 min-h-0 flex flex-col">
                    <div className="border rounded-xl overflow-auto flex-1 shadow-sm">
                      <table className="w-full text-xs sm:text-sm text-left border-collapse">
                        <thead className="sticky top-0 bg-muted z-10">
                          <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                            <th className="px-4 py-3">Toko</th>
                            <th className="px-4 py-3 text-right">Kendaraan (Nopol)</th>
                            <th className="px-4 py-3 text-right">Qty Terjual</th>
                            <th className="px-4 py-3 text-right">Total Revenue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {selectedPartSale.stores.map((st) => (
                            <tr key={st.kodeToko} className="hover:bg-muted/30">
                              <td className="px-4 py-3">
                                <div className="font-semibold">{st.namaToko}</div>
                                <div className="text-[10px] text-muted-foreground font-mono">{st.kodeToko}</div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono">
                                {(vehiclesPerStore.get(st.kodeToko) || 0) > 0
                                  ? `${vehiclesPerStore.get(st.kodeToko)} unit`
                                  : '-'}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-bold">{st.qty.toLocaleString()} unit</td>
                              <td className="px-4 py-3 text-right font-mono font-bold text-accent">{formatCurrency(st.revenue)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Detail Part per Model Kendaraan Dialog */}
      <Dialog open={!!selectedVehicleModel} onOpenChange={(open) => !open && setSelectedVehicleModel(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Car className="w-5 h-5 text-accent" />
              Daftar Part Terjual — {selectedVehicleModel?.model}
            </DialogTitle>
            <DialogDescription>
              Total: <strong>{selectedVehicleModel?.totalQty.toLocaleString()} unit</strong> ({formatCurrency(selectedVehicleModel?.totalRevenue || 0)}) across {selectedVehicleModel?.skuCount} SKU
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 border rounded-xl overflow-auto flex-1 shadow-sm">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-muted z-10">
                <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3">Part / SKU</th>
                  <th className="px-4 py-3">Brand / Kategori</th>
                  <th className="px-4 py-3 text-right">Qty Terjual</th>
                  <th className="px-4 py-3 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedVehicleModel?.parts.map((p) => (
                  <tr key={p.kodeProduk} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="font-bold font-mono text-xs">{p.kodeProduk}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{p.namaPanjang}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase">{p.brand}</Badge>
                      <div className="text-[11px] text-muted-foreground mt-1">{p.category || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{p.qty.toLocaleString()} unit</td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div className="font-bold text-accent">{formatCurrency(p.revenue)}</div>
                      {p.qty > 0 && (
                        <div className="text-[10.5px] text-muted-foreground">
                          @ {formatCurrency(Math.round(p.revenue / p.qty))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Penjualan Partshop Toko Dialog */}
      <Dialog open={!!selectedStoreDetail} onOpenChange={(open) => !open && setSelectedStoreDetail(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Store className="w-5 h-5 text-accent" />
              Detail Penjualan Partshop — {selectedStoreDetail?.namaToko}
            </DialogTitle>
            <DialogDescription>
              {selectedStoreDetail?.kodeToko} · {selectedStoreDetail?.namaCabang} · Total:{' '}
              <strong>{selectedStoreDetail?.totalQty.toLocaleString()} unit</strong> ({formatCurrency(selectedStoreDetail?.totalRevenue || 0)})
            </DialogDescription>
          </DialogHeader>

          {selectedStoreDetail && (() => {
            const q = storeDetailSearch.trim().toLowerCase();
            const items = q
              ? selectedStoreDetail.items.filter(
                  (it) =>
                    it.kodeProduk.toLowerCase().includes(q) ||
                    it.namaPanjang.toLowerCase().includes(q) ||
                    it.brand.toLowerCase().includes(q) ||
                    it.category.toLowerCase().includes(q)
                )
              : selectedStoreDetail.items;

            return (
              <>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={storeDetailSearch}
                      onChange={(e) => setStoreDetailSearch(e.target.value)}
                      placeholder="Cari SKU, nama part, brand, kategori..."
                      className="pl-9 h-9"
                    />
                  </div>
                  <div className="text-xs text-muted-foreground font-medium">
                    {items.length} dari {selectedStoreDetail.items.length} SKU terjual
                  </div>
                </div>

                <div className="mt-2 border rounded-xl overflow-auto flex-1 shadow-sm">
                  <table className="w-full text-xs sm:text-sm text-left border-collapse">
                    <thead className="sticky top-0 bg-muted z-10">
                      <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                        <th className="px-4 py-3">Part / SKU</th>
                        <th className="px-4 py-3">Brand / Kategori</th>
                        <th className="px-4 py-3 text-right">Qty Terjual</th>
                        <th className="px-4 py-3 text-right">Total Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {items.map((it) => (
                        <tr key={it.kodeProduk} className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <div className="font-bold font-mono text-xs">{it.kodeProduk}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">{it.namaPanjang}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase">
                              {it.brand}
                            </Badge>
                            <div className="text-[11px] text-muted-foreground mt-1">{it.category || '-'}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold">
                            {it.qty.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            <div className="font-bold text-accent">{formatCurrency(it.revenue)}</div>
                            {it.qty > 0 && (
                              <div className="text-[10.5px] text-muted-foreground">
                                @ {formatCurrency(Math.round(it.revenue / it.qty))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Per-store detail dialog */}
      <Dialog open={!!selectedSku} onOpenChange={(open) => !open && setSelectedSku(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Store className="w-5 h-5 text-accent" />
              Detail Stok & Penjualan per Toko
            </DialogTitle>
            <DialogDescription className="text-foreground/80 font-medium">
              {selectedSku?.kodeProduk} - {selectedSku?.namaPanjang}
              {((selectedSku?.sellingPrice ?? 0) > 0 || (selectedSku?.hpp ?? 0) > 0) && (
                <span className="block text-xs text-muted-foreground mt-1 font-mono">
                  {(selectedSku?.sellingPrice ?? 0) > 0 && (
                    <>Harga Jual: <strong className="text-accent">{formatCurrency(selectedSku!.sellingPrice!)}</strong></>
                  )}
                  {(selectedSku?.sellingPrice ?? 0) > 0 && (selectedSku?.hpp ?? 0) > 0 && ' · '}
                  {(selectedSku?.hpp ?? 0) > 0 && (
                    <>HPP: <strong className="text-foreground">{formatCurrency(selectedSku!.hpp!)}</strong></>
                  )}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 border rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="bg-muted text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3">Kode / Nama Toko</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Stok (SOH)</th>
                  <th className="px-4 py-3 text-right">Penjualan Qty (Periode)</th>
                  <th className="px-4 py-3 text-right">Nilai Stok (HPP)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedSku?.storeDetails.map((store) => {
                  const badge = MOVING_LABELS[store.movingClass];
                  return (
                    <tr
                      key={store.kodeToko}
                      className={cn(
                        'hover:bg-muted/30 transition-colors',
                        store.soh === 0 && store.salesQty === 0 ? 'opacity-40 grayscale' : ''
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold">{store.namaToko}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">{store.kodeToko}</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 font-bold uppercase', badge.color)}>
                          {badge.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold">
                        {store.soh.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-accent font-semibold">
                        {store.salesQty.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrency(store.stockValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
