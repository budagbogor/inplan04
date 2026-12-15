import { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Package,
  Boxes,
  DollarSign,
  TrendingUp,
  Store,
  Search,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  getSalesDataWithHistory,
  getSkuSummaries,
  formatCurrency,
  getUploadedFiles,
} from '@/lib/dataStore';
import {
  filterByActiveStores,
  isBrandGroupEnabled,
  setBrandGroupEnabled,
  isSpecialBrand,
  normalizeBrandName,
  SPECIAL_BRAND_GROUPS,
  type SpecialBrandGroup,
} from '@/lib/orderSettings';
import type { SkuSummary, SalesRecord, SOHRecord } from '@/lib/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type BrandTab = 'ALL' | 'AFTER MARKET' | 'OEM';
type SortKey = 'kodeProduk' | 'brand' | 'avgMonthlySales' | 'totalSoh' | 'totalQtySold' | 'stockValue';

const MOVING_LABELS: Record<SkuSummary['movingClass'], { label: string; color: string }> = {
  very_fast: { label: 'Very Fast', color: 'bg-blue-500/10 text-blue-600 border-blue-200' },
  fast: { label: 'Fast', color: 'bg-green-500/10 text-green-600 border-green-200' },
  medium: { label: 'Medium', color: 'bg-yellow-500/10 text-yellow-600 border-yellow-200' },
  slow: { label: 'Slow', color: 'bg-orange-500/10 text-orange-600 border-orange-200' },
  dead: { label: 'Dead', color: 'bg-red-500/10 text-red-600 border-red-200' },
};

export default function AfterMarketOemPage() {
  const [rawSales, setRawSales] = useState<SalesRecord[]>([]);
  const [rawSoh, setRawSoh] = useState<SOHRecord[]>([]);
  const [salesHistoryPeriods, setSalesHistoryPeriods] = useState<string[]>([]);
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<string[]>([]);
  const [selectedStore, setSelectedStore] = useState<string>('all');
  const [brandTab, setBrandTab] = useState<BrandTab>('ALL');
  const [loading, setLoading] = useState(true);

  const [afterMarketEnabled, setAfterMarketEnabled] = useState(() => isBrandGroupEnabled('AFTER MARKET'));
  const [oemEnabled, setOemEnabled] = useState(() => isBrandGroupEnabled('OEM'));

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

  const [selectedSku, setSelectedSku] = useState<SkuSummary | null>(null);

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
      getSOHDataForPeriods(selectedPeriods),
    ])
      .then(([salesRes, soh]) => {
        // Tetap tampilkan AFTER MARKET & OEM di menu khusus ini meskipun dinonaktifkan di tampilan aplikasi umum
        const activeSales = filterByActiveStores(salesRes.sales, undefined, {
          ignoreBrands: [...SPECIAL_BRAND_GROUPS],
        }).filter((r) => isSpecialBrand(r.brand));
        const activeSoh = filterByActiveStores(soh, undefined, {
          ignoreBrands: [...SPECIAL_BRAND_GROUPS],
        }).filter((r) => isSpecialBrand(r.brand));

        setRawSales(activeSales);
        setRawSoh(activeSoh);
        setSalesHistoryPeriods(salesRes.usedPeriods);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [selectedPeriods, availablePeriods.length]);

  const handleToggleBrandGroup = (group: SpecialBrandGroup, enabled: boolean) => {
    setBrandGroupEnabled(group, enabled);
    if (group === 'AFTER MARKET') setAfterMarketEnabled(enabled);
    else setOemEnabled(enabled);

    toast.success(
      enabled
        ? `Brand ${group} diaktifkan di seluruh tampilan aplikasi.`
        : `Brand ${group} dinonaktifkan dari tampilan aplikasi umum (tetap tersedia di menu ini).`
    );
  };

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
    return getSkuSummaries(scopedSales, scopedSoh);
  }, [rawSales, rawSoh, selectedStore]);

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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground animate-pulse">Memuat data After Market & OEM...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-10">
      <PageHeader
        title="Part After Market & OEM"
        description="Menu khusus untuk mengelola dan menganalisa part golongan AFTER MARKET & OEM"
      >
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end w-full sm:w-auto mt-2 sm:mt-0">
          {storeOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap hidden sm:inline">Toko:</span>
              <Select value={selectedStore} onValueChange={setSelectedStore}>
                <SelectTrigger className="w-[200px] h-9 bg-background/80">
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
            <div className="flex items-center gap-2">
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

      {/* Kontrol Visibilitas Golongan Part di Aplikasi Umum */}
      <Card className="border-border/50 bg-card/80 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Wrench className="w-4 h-4 text-accent" />
            Pengaturan Tampilan Golongan Part di Aplikasi
          </CardTitle>
          <CardDescription className="text-xs">
            Aktifkan atau nonaktifkan brand <strong>AFTER MARKET</strong> dan <strong>OEM</strong> pada Dashboard, Moving Stock, Analisa, Pencarian, dan Perhitungan Order. Menu ini tetap menampilkan datanya meskipun dinonaktifkan di halaman lain.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0">
          <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', afterMarketEnabled ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
                {afterMarketEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-sm font-semibold">Brand AFTER MARKET</div>
                <div className="text-[11px] text-muted-foreground">
                  {afterMarketEnabled ? 'Aktif — Ditampilkan di seluruh halaman' : 'Nonaktif — Disembunyikan dari halaman umum'}
                </div>
              </div>
            </div>
            <Switch
              checked={afterMarketEnabled}
              onCheckedChange={(checked) => handleToggleBrandGroup('AFTER MARKET', checked)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', oemEnabled ? 'bg-blue-500/15 text-blue-600' : 'bg-muted text-muted-foreground')}>
                {oemEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-sm font-semibold">Brand OEM</div>
                <div className="text-[11px] text-muted-foreground">
                  {oemEnabled ? 'Aktif — Ditampilkan di seluruh halaman' : 'Nonaktif — Disembunyikan dari halaman umum'}
                </div>
              </div>
            </div>
            <Switch
              checked={oemEnabled}
              onCheckedChange={(checked) => handleToggleBrandGroup('OEM', checked)}
            />
          </div>
        </CardContent>
      </Card>

      {/* KPI Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-border/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total SKU</span>
            <Package className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold mt-1">{kpis.totalSkus.toLocaleString()}</div>
          <div className="text-[11px] text-muted-foreground mt-1">
            VF: {kpis.counts.very_fast} · F: {kpis.counts.fast} · M: {kpis.counts.medium} · S: {kpis.counts.slow} · D: {kpis.counts.dead}
          </div>
        </Card>
        <Card className="p-4 border-border/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Stok (SOH)</span>
            <Boxes className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold mt-1">{kpis.totalSoh.toLocaleString()}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Unit tersedia di toko</div>
        </Card>
        <Card className="p-4 border-border/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Nilai Stok (HPP)</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold mt-1">{formatCurrency(kpis.totalValue)}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Total valuasi stok</div>
        </Card>
        <Card className="p-4 border-border/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Penjualan</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold mt-1">{kpis.totalQtySold.toLocaleString()} unit</div>
          <div className="text-[11px] text-muted-foreground mt-1">{formatCurrency(kpis.totalRevenue)}</div>
        </Card>
      </div>

      {/* Daftar SKU */}
      <Card className="border-border/40 shadow-md overflow-hidden">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-bold">Daftar Part After Market & OEM</CardTitle>
              <CardDescription className="text-xs">
                Klik header kolom untuk filter bergaya Excel atau klik baris untuk detail stok per toko
                {salesHistoryPeriods.length > 1 && (
                  <span className="ml-2 text-accent font-medium">
                    • Basis sales: {salesHistoryPeriods.length} bulan ({[...salesHistoryPeriods].reverse().join(', ')})
                  </span>
                )}
              </CardDescription>
            </div>
            <Tabs value={brandTab} onValueChange={(v) => setBrandTab(v as BrandTab)}>
              <TabsList>
                <TabsTrigger value="ALL">Semua ({skuSummaries.length})</TabsTrigger>
                <TabsTrigger value="AFTER MARKET">
                  AFTER MARKET ({skuSummaries.filter((s) => normalizeBrandName(s.brand) === 'AFTER MARKET').length})
                </TabsTrigger>
                <TabsTrigger value="OEM">
                  OEM ({skuSummaries.filter((s) => normalizeBrandName(s.brand) === 'OEM').length})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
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
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3 min-w-[240px]">
                    <div className="flex items-center gap-2 flex-wrap">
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
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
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
                  <th className="px-4 py-3 text-center">
                    <ExcelColumnFilter
                      title="Status"
                      options={movingOptions}
                      selectedValues={movingFilter}
                      onChange={setMovingFilter}
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Avg Sales/Bln"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'avgMonthlySales' ? sortDir : null}
                      onSort={(dir) => handleSort('avgMonthlySales', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Total SOH"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'totalSoh' ? sortDir : null}
                      onSort={(dir) => handleSort('totalSoh', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 text-right">
                    <ExcelColumnFilter
                      title="Nilai Stok"
                      align="end"
                      numericSort
                      sortDir={sortKey === 'stockValue' ? sortDir : null}
                      onSort={(dir) => handleSort('stockValue', dir)}
                      className="ml-auto"
                    />
                  </th>
                  <th className="px-4 py-3 min-w-[260px]">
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
                  filteredSkus.map((sku) => {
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
                        <td className="px-4 py-3 min-w-[240px]">
                          <div className="font-bold font-mono text-xs">{sku.kodeProduk}</div>
                          <div className="text-xs text-muted-foreground mt-0.5 whitespace-normal break-words">
                            {sku.namaPanjang}
                          </div>
                          {sku.tagProduk && (
                            <Badge variant="outline" className="mt-1 text-[10px] py-0 px-1.5">
                              Tag: {sku.tagProduk}
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase">
                            {sku.brand || '-'}
                          </Badge>
                          <div className="text-[11px] text-muted-foreground mt-1">{sku.category || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 font-bold uppercase', badge.color)}>
                            {badge.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-accent">
                          {sku.avgMonthlySales.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold">
                          {sku.totalSoh.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs">
                          {formatCurrency(totalValue)}
                        </td>
                        <td className="px-4 py-3">
                          {activeStores.length === 0 ? (
                            <span className="text-xs text-muted-foreground italic">Tidak ada stok di toko</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {activeStores.map((st) => (
                                <span
                                  key={st.kodeToko}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/60 border border-border/50 text-[11px]"
                                >
                                  <span className="font-medium text-foreground">{st.namaToko || st.kodeToko}</span>
                                  <span className="text-muted-foreground font-mono">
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
          </div>
        </CardContent>
      </Card>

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
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 border rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="bg-muted text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                  <th className="px-4 py-3">Kode / Nama Toko</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Stok (SOH)</th>
                  <th className="px-4 py-3 text-right">Penjualan Qty</th>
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
