import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { 
  Zap, 
  TrendingUp, 
  Minus, 
  AlertTriangle, 
  Skull, 
  Search, 
  ArrowRight,
  ChevronDown,
  Box,
  BarChart3,
  Calendar,
  Store,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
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
import { getSOHDataForPeriods, getSalesDataWithHistory, getSkuSummaries, formatCurrency, getUploadedFiles } from '@/lib/dataStore';
import { filterByActiveStores } from '@/lib/orderSettings';
import type { SkuSummary, SalesRecord, SOHRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function MovingStockPage() {
  const [rawSales, setRawSales] = useState<SalesRecord[]>([]);
  const [rawSoh, setRawSoh] = useState<SOHRecord[]>([]);
  const [salesHistoryPeriods, setSalesHistoryPeriods] = useState<string[]>([]);
  const [selectedStore, setSelectedStore] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'very_fast' | 'fast' | 'medium' | 'slow' | 'dead'>('very_fast');
  const [selectedClassModal, setSelectedClassModal] = useState<'very_fast' | 'fast' | 'medium' | 'slow' | 'dead' | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalSkuFilter, setModalSkuFilter] = useState<string[] | null>(null);
  const [modalBrandFilter, setModalBrandFilter] = useState<string[] | null>(null);
  const [modalCategoryFilter, setModalCategoryFilter] = useState<string[] | null>(null);
  const [modalTagFilter, setModalTagFilter] = useState<string[] | null>(null);
  const [modalStoreFilter, setModalStoreFilter] = useState<string[] | null>(null);
  const [modalSortKey, setModalSortKey] = useState<'kodeProduk' | 'brand' | 'avgMonthlySales' | 'totalSoh' | 'stockValue' | null>(null);
  const [modalSortDir, setModalSortDir] = useState<'asc' | 'desc' | null>(null);
  const [selectedSku, setSelectedSku] = useState<SkuSummary | null>(null);
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<string[]>([]);

  useEffect(() => {
    // Load available periods first
    getUploadedFiles().then(files => {
      const periods = Array.from(new Set(files.map(f => f.period))).filter(Boolean).sort().reverse();
      setAvailablePeriods(periods);
      if (periods.length > 0 && selectedPeriods.length === 0) {
        setSelectedPeriods([periods[0]]);
      } else if (periods.length === 0) {
        setLoading(false);
      }
    });
  }, [selectedPeriods.length]);

  useEffect(() => {
    if (selectedPeriods.length === 0 && availablePeriods.length > 0) return; // Wait for initial period setting

    setLoading(true);
    Promise.all([getSalesDataWithHistory(selectedPeriods, 3), getSOHDataForPeriods(selectedPeriods)]).then(([salesRes, soh]) => {
      setRawSales(filterByActiveStores(salesRes.sales));
      setSalesHistoryPeriods(salesRes.usedPeriods);
      setRawSoh(filterByActiveStores(soh));
      setLoading(false);
    }).catch(err => {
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

  useEffect(() => {
    if (selectedStore !== 'all' && storeOptions.length > 0 && !storeOptions.some(s => s.kodeToko === selectedStore)) {
      setSelectedStore('all');
    }
  }, [storeOptions, selectedStore]);

  const skuSummaries = useMemo(() => {
    const scopedSales = selectedStore === 'all'
      ? rawSales
      : rawSales.filter(s => s.kodeToko === selectedStore);
    const scopedSoh = selectedStore === 'all'
      ? rawSoh
      : rawSoh.filter(s => s.kodeToko === selectedStore);
    return getSkuSummaries(scopedSales, scopedSoh);
  }, [rawSales, rawSoh, selectedStore]);

  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const stats = useMemo(() => {
    const total = skuSummaries.length;
    const getPercent = (count: number) => total > 0 ? (count / total) * 100 : 0;

    const data = {
      very_fast: { count: 0, value: 0 },
      fast: { count: 0, value: 0 },
      medium: { count: 0, value: 0 },
      slow: { count: 0, value: 0 },
      dead: { count: 0, value: 0 },
    };

    skuSummaries.forEach(s => {
      if (data[s.movingClass]) {
        data[s.movingClass].count++;
        // Sum total stock value across all stores for this SKU
        const skuValue = s.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
        data[s.movingClass].value += skuValue;
      }
    });

    const totalValue = Object.values(data).reduce((acc, curr) => acc + curr.value, 0);

    return {
      total,
      totalValue,
      veryFast: data.very_fast.count,
      veryFastValue: data.very_fast.value,
      fast: data.fast.count,
      fastValue: data.fast.value,
      medium: data.medium.count,
      mediumValue: data.medium.value,
      slow: data.slow.count,
      slowValue: data.slow.value,
      dead: data.dead.count,
      deadValue: data.dead.value,
      percents: {
        veryFast: getPercent(data.very_fast.count),
        fast: getPercent(data.fast.count),
        medium: getPercent(data.medium.count),
        slow: getPercent(data.slow.count),
        dead: getPercent(data.dead.count),
      },
      valuePercents: {
        veryFast: totalValue > 0 ? (data.very_fast.value / totalValue) * 100 : 0,
        fast: totalValue > 0 ? (data.fast.value / totalValue) * 100 : 0,
        medium: totalValue > 0 ? (data.medium.value / totalValue) * 100 : 0,
        slow: totalValue > 0 ? (data.slow.value / totalValue) * 100 : 0,
        dead: totalValue > 0 ? (data.dead.value / totalValue) * 100 : 0,
      }
    };
  }, [skuSummaries]);

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0 }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground animate-pulse">Menganalisa pergerakan stok...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-10">
      <PageHeader 
        title="Moving Stock Analysis" 
        description="Klasifikasi SKU berdasarkan tingkat pergerakan bulanan (Industry Standard)" 
      >
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end w-full sm:w-auto mt-2 sm:mt-0">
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
                  {storeOptions.map(store => (
                    <SelectItem key={store.kodeToko} value={store.kodeToko}>
                      {store.namaToko}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {availablePeriods.length > 0 && (
            <div className="flex items-center gap-2 mr-0 sm:mr-2">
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

      {/* Stats Overview */}
      <motion.div 
        variants={container}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4"
      >
        <StatCard 
          title="Very Fast" 
          count={stats.veryFast} 
          percent={stats.percents.veryFast}
          value={stats.veryFastValue}
          valuePercent={stats.valuePercents.veryFast}
          icon={Zap} 
          color="bg-blue-500" 
          description="> 10 unit / bln"
          variant="very_fast"
          isActive={activeTab === 'very_fast'}
          onClick={() => {
            setActiveTab('very_fast');
            setModalSearch('');
            setModalSkuFilter(null); setModalBrandFilter(null); setModalCategoryFilter(null); setModalTagFilter(null); setModalStoreFilter(null);
            setModalSortKey(null); setModalSortDir(null);
            setSelectedClassModal('very_fast');
          }}
        />
        <StatCard 
          title="Fast Moving" 
          count={stats.fast} 
          percent={stats.percents.fast}
          value={stats.fastValue}
          valuePercent={stats.valuePercents.fast}
          icon={TrendingUp} 
          color="bg-green-500" 
          description="4 - 10 unit / bln"
          variant="fast"
          isActive={activeTab === 'fast'}
          onClick={() => {
            setActiveTab('fast');
            setModalSearch('');
            setModalSkuFilter(null); setModalBrandFilter(null); setModalCategoryFilter(null); setModalTagFilter(null); setModalStoreFilter(null);
            setModalSortKey(null); setModalSortDir(null);
            setSelectedClassModal('fast');
          }}
        />
        <StatCard 
          title="Medium" 
          count={stats.medium} 
          percent={stats.percents.medium}
          value={stats.mediumValue}
          valuePercent={stats.valuePercents.medium}
          icon={Minus} 
          color="bg-yellow-500" 
          description="1 - 4 unit / bln"
          variant="medium"
          isActive={activeTab === 'medium'}
          onClick={() => {
            setActiveTab('medium');
            setModalSearch('');
            setModalSkuFilter(null); setModalBrandFilter(null); setModalCategoryFilter(null); setModalTagFilter(null); setModalStoreFilter(null);
            setModalSortKey(null); setModalSortDir(null);
            setSelectedClassModal('medium');
          }}
        />
        <StatCard 
          title="Slow Moving" 
          count={stats.slow} 
          percent={stats.percents.slow}
          value={stats.slowValue}
          valuePercent={stats.valuePercents.slow}
          icon={AlertTriangle} 
          color="bg-orange-500" 
          description="0.1 - 1 unit / bln"
          variant="slow"
          isActive={activeTab === 'slow'}
          onClick={() => {
            setActiveTab('slow');
            setModalSearch('');
            setModalSkuFilter(null); setModalBrandFilter(null); setModalCategoryFilter(null); setModalTagFilter(null); setModalStoreFilter(null);
            setModalSortKey(null); setModalSortDir(null);
            setSelectedClassModal('slow');
          }}
        />
        <StatCard 
          title="Dead Stock" 
          count={stats.dead} 
          percent={stats.percents.dead}
          value={stats.deadValue}
          valuePercent={stats.valuePercents.dead}
          icon={Skull} 
          color="bg-red-500" 
          description="0 sales / bln"
          variant="dead"
          isActive={activeTab === 'dead'}
          onClick={() => {
            setActiveTab('dead');
            setModalSearch('');
            setModalSkuFilter(null); setModalBrandFilter(null); setModalCategoryFilter(null); setModalTagFilter(null); setModalStoreFilter(null);
            setModalSortKey(null); setModalSortDir(null);
            setSelectedClassModal('dead');
          }}
        />
      </motion.div>

      {/* Main Content */}
      <Card className="border-border/40 shadow-xl glass-morphism overflow-hidden">
        <CardHeader className="pb-0 border-b border-border/10 bg-muted/30">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-2">
            <div>
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-accent" />
                Daftar SKU per Kriteria
              </CardTitle>
              <CardDescription>
                Pilih tab untuk melihat detail SKU masing-masing kriteria
                {salesHistoryPeriods.length > 1 && (
                  <span className="ml-2 text-xs text-accent font-medium">
                    • Basis kalkulasi: {salesHistoryPeriods.length} bulan data sales ({[...salesHistoryPeriods].reverse().join(', ')})
                  </span>
                )}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'very_fast' | 'fast' | 'medium' | 'slow' | 'dead')} className="w-full">
            <div className="px-3 sm:px-6 py-2 bg-muted/10 border-b border-border/10">
              <TabsList className="bg-transparent gap-2 h-auto p-0 border-none flex-wrap justify-start">
                <MovingTabTrigger value="very_fast" label="Very Fast" count={stats.veryFast} color="text-blue-500" />
                <MovingTabTrigger value="fast" label="Fast" count={stats.fast} color="text-green-500" />
                <MovingTabTrigger value="medium" label="Medium" count={stats.medium} color="text-yellow-500" />
                <MovingTabTrigger value="slow" label="Slow" count={stats.slow} color="text-orange-500" />
                <MovingTabTrigger value="dead" label="Dead Stock" count={stats.dead} color="text-red-500" />
              </TabsList>
            </div>

            {(['very_fast', 'fast', 'medium', 'slow', 'dead'] as const).map(type => (
              <TabsContent key={type} value={type} className="m-0">
                <StockTable 
                  skus={skuSummaries.filter(s => s.movingClass === type)} 
                  onRowClick={setSelectedSku}
                />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      {/* Classification Parts & Store Locations Dialog */}
      <Dialog open={!!selectedClassModal} onOpenChange={(open) => !open && setSelectedClassModal(null)}>
        <DialogContent className="sm:max-w-[95vw] max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Box className="w-5 h-5 text-accent" />
              Detail Part & Lokasi Toko —{' '}
              {selectedClassModal && <MovingStatusBadge variant={selectedClassModal} />}
            </DialogTitle>
            <DialogDescription>
              Menampilkan seluruh data part beserta lokasi toko yang memiliki stok atau penjualan pada klasifikasi ini.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const classSkus = selectedClassModal
              ? skuSummaries.filter(s => s.movingClass === selectedClassModal)
              : [];

            const skuOptions = classSkus
              .map(s => ({ value: s.kodeProduk, label: s.kodeProduk, sublabel: s.namaPanjang }))
              .sort((a, b) => a.label.localeCompare(b.label));

            const brandOptions = Array.from(new Set(classSkus.map(s => s.brand || '-')))
              .sort((a, b) => a.localeCompare(b))
              .map(b => ({ value: b, label: b }));

            const categoryOptions = Array.from(new Set(classSkus.map(s => s.category || '-')))
              .sort((a, b) => a.localeCompare(b))
              .map(c => ({ value: c, label: c }));

            const tagOptions = Array.from(new Set(classSkus.map(s => s.tagProduk || '-')))
              .sort((a, b) => a.localeCompare(b))
              .map(t => ({ value: t, label: t === '-' ? 'Tanpa Tag' : `Tag ${t}` }));

            const storeMapModal = new Map<string, string>();
            for (const sku of classSkus) {
              for (const d of sku.storeDetails) {
                if ((d.soh > 0 || d.salesQty > 0) && !storeMapModal.has(d.kodeToko)) {
                  storeMapModal.set(d.kodeToko, d.namaToko || d.kodeToko);
                }
              }
            }
            const storeFilterOptions = Array.from(storeMapModal.entries())
              .map(([kodeToko, namaToko]) => ({ value: kodeToko, label: namaToko, sublabel: kodeToko }))
              .sort((a, b) => a.label.localeCompare(b.label));

            const q = modalSearch.trim().toLowerCase();
            const filtered = classSkus.filter(s => {
              if (modalSkuFilter && !modalSkuFilter.includes(s.kodeProduk)) return false;
              if (modalBrandFilter && !modalBrandFilter.includes(s.brand || '-')) return false;
              if (modalCategoryFilter && !modalCategoryFilter.includes(s.category || '-')) return false;
              if (modalTagFilter && !modalTagFilter.includes(s.tagProduk || '-')) return false;
              if (modalStoreFilter) {
                const hasMatchStore = s.storeDetails.some(
                  d => (d.soh > 0 || d.salesQty > 0) && modalStoreFilter.includes(d.kodeToko)
                );
                if (!hasMatchStore) return false;
              }
              if (!q) return true;
              return (
                s.kodeProduk.toLowerCase().includes(q) ||
                s.namaPanjang.toLowerCase().includes(q) ||
                s.brand.toLowerCase().includes(q) ||
                s.category.toLowerCase().includes(q) ||
                s.storeDetails.some(d => (d.soh > 0 || d.salesQty > 0) && (d.namaToko.toLowerCase().includes(q) || d.kodeToko.toLowerCase().includes(q)))
              );
            });

            const filteredModalSkus = modalSortKey && modalSortDir
              ? [...filtered].sort((a, b) => {
                  let cmp = 0;
                  if (modalSortKey === 'kodeProduk') cmp = a.kodeProduk.localeCompare(b.kodeProduk);
                  else if (modalSortKey === 'brand') cmp = (a.brand || '').localeCompare(b.brand || '') || (a.category || '').localeCompare(b.category || '');
                  else if (modalSortKey === 'avgMonthlySales') cmp = a.avgMonthlySales - b.avgMonthlySales;
                  else if (modalSortKey === 'totalSoh') cmp = a.totalSoh - b.totalSoh;
                  else if (modalSortKey === 'stockValue') {
                    const valA = a.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
                    const valB = b.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);
                    cmp = valA - valB;
                  }
                  return modalSortDir === 'asc' ? cmp : -cmp;
                })
              : filtered;

            const hasAnyModalFilter =
              modalSearch !== '' ||
              modalSkuFilter !== null ||
              modalBrandFilter !== null ||
              modalCategoryFilter !== null ||
              modalTagFilter !== null ||
              modalStoreFilter !== null ||
              modalSortKey !== null;

            const handleModalSort = (key: 'kodeProduk' | 'brand' | 'avgMonthlySales' | 'totalSoh' | 'stockValue', dir: 'asc' | 'desc' | null) => {
              if (!dir) {
                setModalSortKey(null);
                setModalSortDir(null);
              } else {
                setModalSortKey(key);
                setModalSortDir(dir);
              }
            };

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={modalSearch}
                        onChange={(e) => setModalSearch(e.target.value)}
                        placeholder="Cari SKU, nama part, brand, atau nama toko..."
                        className="pl-9 h-9"
                      />
                    </div>
                    {hasAnyModalFilter && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setModalSearch('');
                          setModalSkuFilter(null);
                          setModalBrandFilter(null);
                          setModalCategoryFilter(null);
                          setModalTagFilter(null);
                          setModalStoreFilter(null);
                          setModalSortKey(null);
                          setModalSortDir(null);
                        }}
                      >
                        <X className="w-3.5 h-3.5 mr-1" />
                        Reset Filter
                      </Button>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground font-medium">
                    Menampilkan <span className="font-bold text-foreground">{filteredModalSkus.length}</span> dari {classSkus.length} SKU
                  </div>
                </div>

                <div className="mt-2 border rounded-xl overflow-auto flex-1 shadow-sm">
                  <table className="w-full text-xs sm:text-sm text-left border-collapse">
                    <thead className="sticky top-0 bg-muted z-10">
                      <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                        <th className="px-4 py-3 min-w-[240px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ExcelColumnFilter
                              title="Part / SKU"
                              options={skuOptions}
                              selectedValues={modalSkuFilter}
                              onChange={setModalSkuFilter}
                              sortDir={modalSortKey === 'kodeProduk' ? modalSortDir : null}
                              onSort={(dir) => handleModalSort('kodeProduk', dir)}
                            />
                            <ExcelColumnFilter
                              title="Tag"
                              options={tagOptions}
                              selectedValues={modalTagFilter}
                              onChange={setModalTagFilter}
                            />
                          </div>
                        </th>
                        <th className="px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ExcelColumnFilter
                              title="Brand"
                              options={brandOptions}
                              selectedValues={modalBrandFilter}
                              onChange={setModalBrandFilter}
                              sortDir={modalSortKey === 'brand' ? modalSortDir : null}
                              onSort={(dir) => handleModalSort('brand', dir)}
                            />
                            <ExcelColumnFilter
                              title="Kategori"
                              options={categoryOptions}
                              selectedValues={modalCategoryFilter}
                              onChange={setModalCategoryFilter}
                            />
                          </div>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <ExcelColumnFilter
                            title="Avg Sales/Bln"
                            align="end"
                            numericSort
                            sortDir={modalSortKey === 'avgMonthlySales' ? modalSortDir : null}
                            onSort={(dir) => handleModalSort('avgMonthlySales', dir)}
                            className="ml-auto"
                          />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <ExcelColumnFilter
                            title="Total SOH"
                            align="end"
                            numericSort
                            sortDir={modalSortKey === 'totalSoh' ? modalSortDir : null}
                            onSort={(dir) => handleModalSort('totalSoh', dir)}
                            className="ml-auto"
                          />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <ExcelColumnFilter
                            title="Nilai Stok"
                            align="end"
                            numericSort
                            sortDir={modalSortKey === 'stockValue' ? modalSortDir : null}
                            onSort={(dir) => handleModalSort('stockValue', dir)}
                            className="ml-auto"
                          />
                        </th>
                        <th className="px-4 py-3 min-w-[280px]">
                          <ExcelColumnFilter
                            title="Lokasi Toko (SOH / Sales)"
                            options={storeFilterOptions}
                            selectedValues={modalStoreFilter}
                            onChange={setModalStoreFilter}
                            align="end"
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredModalSkus.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                            Tidak ada data part yang cocok.
                          </td>
                        </tr>
                      ) : filteredModalSkus.map((sku) => {
                        const activeStores = sku.storeDetails
                          .filter(d => d.soh > 0 || d.salesQty > 0)
                          .sort((a, b) => b.soh - a.soh || b.salesQty - a.salesQty);
                        const totalValue = sku.storeDetails.reduce((acc, d) => acc + d.stockValue, 0);

                        return (
                          <tr
                            key={sku.kodeProduk}
                            className="hover:bg-muted/30 transition-colors align-top cursor-pointer"
                            onClick={() => setSelectedSku(sku)}
                          >
                            <td className="px-4 py-3 min-w-[240px]">
                              <div className="font-bold font-mono text-xs">{sku.kodeProduk}</div>
                              <div className="text-xs text-muted-foreground mt-0.5 whitespace-normal break-words">{sku.namaPanjang}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {sku.tagProduk && (
                                  <Badge variant="outline" className="text-[10px] py-0 px-1.5">Tag: {sku.tagProduk}</Badge>
                                )}
                                {(sku.sellingPrice ?? 0) > 0 && (
                                  <span className="text-[10.5px] font-mono font-semibold text-accent">
                                    Harga: {formatCurrency(sku.sellingPrice!)}
                                  </span>
                                )}
                                {(sku.hpp ?? 0) > 0 && (
                                  <span className="text-[10.5px] font-mono text-muted-foreground">
                                    HPP: {formatCurrency(sku.hpp!)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-semibold text-xs">{sku.brand || '-'}</div>
                              <div className="text-[11px] text-muted-foreground">{sku.category || '-'}</div>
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
                                  {activeStores.map(st => (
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
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Store List Dialog */}
      <Dialog open={!!selectedSku} onOpenChange={(open) => !open && setSelectedSku(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Store className="w-5 h-5 text-accent" />
              Detail Stok & Penjualan per Toko
            </DialogTitle>
            <DialogDescription className="text-foreground/80 font-medium">
              {selectedSku?.kodeProduk} - {selectedSku?.namaPanjang}
              {selectedSku && (
                <span className="block text-xs text-muted-foreground mt-1">
                  Avg Sales/Bln: <strong className="text-foreground">{selectedSku.avgMonthlySales.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong>
                  {' · '}Total Qty Terjual: <strong className="text-foreground">{selectedSku.totalQtySold.toLocaleString()}</strong>
                  {' · '}Total SOH: <strong className="text-foreground">{selectedSku.totalSoh.toLocaleString()}</strong>
                  {(selectedSku.sellingPrice ?? 0) > 0 && (
                    <>
                      {' · '}Harga Jual: <strong className="text-accent font-mono">{formatCurrency(selectedSku.sellingPrice!)}</strong>
                    </>
                  )}
                  {(selectedSku.hpp ?? 0) > 0 && (
                    <>
                      {' · '}HPP: <strong className="text-foreground font-mono">{formatCurrency(selectedSku.hpp!)}</strong>
                    </>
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
                  <th className="px-4 py-3 text-center">Status di Toko</th>
                  <th className="px-4 py-3 text-right">Stok (SOH)</th>
                  <th className="px-4 py-3 text-right">Penjualan Qty</th>
                  <th className="px-4 py-3 text-right">Avg Sales / Bln</th>
                  <th className="px-4 py-3 text-right">Nilai Stok (HPP)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedSku?.storeDetails.map((store) => (
                  <tr 
                    key={store.kodeToko} 
                    className={cn(
                      "hover:bg-muted/30 transition-colors",
                      (store.soh === 0 && store.salesQty === 0) ? "opacity-40 grayscale" : ""
                    )}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold">{store.namaToko}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{store.kodeToko}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <MovingStatusBadge variant={store.movingClass} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {store.soh.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-accent font-semibold">
                      {store.salesQty.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {(store.avgMonthlySales ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {formatCurrency(store.stockValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ title, count, percent, value, valuePercent, icon: Icon, color, description, variant, isActive, onClick }: { 
  title: string; 
  count: number; 
  percent: number;
  value: number;
  valuePercent: number;
  icon: React.ElementType; 
  color: string;
  description: string;
  variant: string;
  isActive?: boolean;
  onClick?: () => void;
}) {
  const gradientClass = {
    very_fast: "from-blue-500/20 to-blue-600/5 border-blue-500/30",
    fast: "from-green-500/20 to-green-600/5 border-green-500/30",
    medium: "from-yellow-500/20 to-yellow-600/5 border-yellow-500/30",
    slow: "from-orange-500/20 to-orange-600/5 border-orange-500/30",
    dead: "from-red-500/20 to-red-600/5 border-red-500/30",
  }[variant as 'very_fast'] || "from-accent/20 to-accent/5";

  const iconColor = {
    very_fast: "text-blue-500",
    fast: "text-green-500",
    medium: "text-yellow-500",
    slow: "text-orange-500",
    dead: "text-red-500",
  }[variant as 'very_fast'] || "text-accent";

  return (
    <motion.div
      variants={{ hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1 } }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={cn(
        "relative rounded-2xl border p-5 bg-gradient-to-br shadow-lg overflow-hidden group cursor-pointer transition-all",
        gradientClass,
        isActive && "ring-2 ring-accent/70 ring-offset-2 ring-offset-background"
      )}
    >
      <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity rotate-12">
        <Icon size={120} />
      </div>
      <div className="flex items-start justify-between">
        <div className={cn("p-2.5 rounded-xl bg-background/50 shadow-sm", iconColor)}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
          <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full bg-background/50 shadow-sm", iconColor)}>
            {percent.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-2xl font-bold tracking-tight">{count.toLocaleString()}</span>
          <span className="text-xs font-medium text-muted-foreground">SKUs</span>
        </div>
        <div className="mt-2 space-y-0.5">
          <p className="text-[10px] uppercase tracking-wider font-semibold opacity-60">{description}</p>
          <p className={cn("text-xs font-bold font-mono", iconColor)}>
            {formatCurrency(value)}
            <span className="ml-1 opacity-70">({valuePercent.toFixed(1)}%)</span>
          </p>
        </div>
      </div>
    </motion.div>
  );
}

function MovingTabTrigger({ value, label, count, color }: { value: string; label: string; count: number; color: string }) {
  return (
    <TabsTrigger 
      value={value} 
      className="data-[state=active]:bg-background/80 data-[state=active]:shadow-sm px-4 py-2 rounded-lg transition-all group border border-transparent data-[state=active]:border-border/50"
    >
      <div className="flex items-center gap-2">
        <span className={cn("text-sm font-semibold", color)}>{label}</span>
        <Badge variant="secondary" className="px-1.5 h-5 min-w-[1.25rem] flex items-center justify-center text-[10px] font-bold">
          {count}
        </Badge>
      </div>
    </TabsTrigger>
  );
}

type SortKey = 'kodeProduk' | 'brand' | 'storeCount' | 'avgMonthlySales' | 'totalSoh';

function StockTable({ skus, onRowClick }: { skus: SkuSummary[]; onRowClick: (sku: SkuSummary) => void }) {
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [colDetailFilter, setColDetailFilter] = useState('');
  const [colBrandCatFilter, setColBrandCatFilter] = useState('');
  const [colStoreFilter, setColStoreFilter] = useState<string>('all');
  const [colSalesFilter, setColSalesFilter] = useState<string>('all');
  const [colSohFilter, setColSohFilter] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(100);

  useEffect(() => {
    setVisibleCount(100);
  }, [skus, sortKey, sortDir, colDetailFilter, colBrandCatFilter, colStoreFilter, colSalesFilter, colSohFilter]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (sortDir === 'desc') setSortDir('asc');
      else setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir(key === 'kodeProduk' || key === 'brand' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40 group-hover/th:opacity-100 transition-opacity" />;
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-accent" />
      : <ArrowDown className="w-3 h-3 text-accent" />;
  };

  const hasColumnFilters =
    colDetailFilter !== '' ||
    colBrandCatFilter !== '' ||
    colStoreFilter !== 'all' ||
    colSalesFilter !== 'all' ||
    colSohFilter !== 'all';

  const resetColumnFilters = () => {
    setColDetailFilter('');
    setColBrandCatFilter('');
    setColStoreFilter('all');
    setColSalesFilter('all');
    setColSohFilter('all');
  };

  const processedSkus = useMemo(() => {
    const qDetail = colDetailFilter.trim().toLowerCase();
    const qBrandCat = colBrandCatFilter.trim().toLowerCase();

    const filtered = skus.filter(s => {
      if (qDetail && !s.kodeProduk.toLowerCase().includes(qDetail) && !s.namaPanjang.toLowerCase().includes(qDetail)) {
        return false;
      }
      if (qBrandCat && !s.brand.toLowerCase().includes(qBrandCat) && !s.category.toLowerCase().includes(qBrandCat)) {
        return false;
      }
      if (colStoreFilter !== 'all') {
        if (colStoreFilter === '0' && s.storeCount !== 0) return false;
        if (colStoreFilter === '1-5' && (s.storeCount < 1 || s.storeCount > 5)) return false;
        if (colStoreFilter === '6-15' && (s.storeCount < 6 || s.storeCount > 15)) return false;
        if (colStoreFilter === '>15' && s.storeCount <= 15) return false;
      }
      if (colSalesFilter !== 'all') {
        if (colSalesFilter === '0' && s.avgMonthlySales !== 0) return false;
        if (colSalesFilter === '0.1-1' && (s.avgMonthlySales <= 0 || s.avgMonthlySales >= 1)) return false;
        if (colSalesFilter === '1-4' && (s.avgMonthlySales < 1 || s.avgMonthlySales >= 4)) return false;
        if (colSalesFilter === '4-10' && (s.avgMonthlySales < 4 || s.avgMonthlySales >= 10)) return false;
        if (colSalesFilter === '>=10' && s.avgMonthlySales < 10) return false;
      }
      if (colSohFilter !== 'all') {
        if (colSohFilter === '0' && s.totalSoh !== 0) return false;
        if (colSohFilter === '>0' && s.totalSoh <= 0) return false;
        if (colSohFilter === '>=10' && s.totalSoh < 10) return false;
        if (colSohFilter === '>=50' && s.totalSoh < 50) return false;
      }
      return true;
    });

    if (!sortKey) return filtered;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'kodeProduk') cmp = a.kodeProduk.localeCompare(b.kodeProduk);
      else if (sortKey === 'brand') cmp = a.brand.localeCompare(b.brand) || a.category.localeCompare(b.category);
      else if (sortKey === 'storeCount') cmp = a.storeCount - b.storeCount;
      else if (sortKey === 'avgMonthlySales') cmp = a.avgMonthlySales - b.avgMonthlySales;
      else if (sortKey === 'totalSoh') cmp = a.totalSoh - b.totalSoh;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [skus, sortKey, sortDir, colDetailFilter, colBrandCatFilter, colStoreFilter, colSalesFilter, colSohFilter]);

  if (skus.length === 0) {
    return (
      <div className="py-20 text-center flex flex-col items-center gap-3">
        <div className="p-4 bg-muted/20 rounded-full">
          <Box className="w-10 h-10 text-muted-foreground/30" />
        </div>
        <p className="text-muted-foreground">Tidak ada SKU di kriteria ini.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-muted/30 border-b border-border/10">
            <th className="px-6 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <button type="button" onClick={() => toggleSort('kodeProduk')} className="group/th flex items-center gap-1.5 hover:text-foreground transition-colors">
                <span>Detail Barang</span>
                {renderSortIcon('kodeProduk')}
              </button>
            </th>
            <th className="px-6 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <button type="button" onClick={() => toggleSort('brand')} className="group/th flex items-center gap-1.5 hover:text-foreground transition-colors">
                <span>Brand / Kategori</span>
                {renderSortIcon('brand')}
              </button>
            </th>
            <th className="px-6 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-center">
              <button type="button" onClick={() => toggleSort('storeCount')} className="group/th inline-flex items-center justify-center gap-1.5 hover:text-foreground transition-colors">
                <span>Toko Menyediakan</span>
                {renderSortIcon('storeCount')}
              </button>
            </th>
            <th className="px-6 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right">
              <button type="button" onClick={() => toggleSort('avgMonthlySales')} className="group/th inline-flex items-center justify-end gap-1.5 hover:text-foreground transition-colors ml-auto">
                <span>Avg / Toko / Bln</span>
                {renderSortIcon('avgMonthlySales')}
              </button>
            </th>
            <th className="px-6 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right">
              <button type="button" onClick={() => toggleSort('totalSoh')} className="group/th inline-flex items-center justify-end gap-1.5 hover:text-foreground transition-colors ml-auto">
                <span>Total SOH</span>
                {renderSortIcon('totalSoh')}
              </button>
            </th>
          </tr>
          <tr className="bg-muted/15 border-b border-border/10">
            <th className="px-6 pb-2.5 pt-1 font-normal">
              <Input
                value={colDetailFilter}
                onChange={(e) => setColDetailFilter(e.target.value)}
                placeholder="Filter SKU / nama..."
                className="h-7 text-xs bg-background/70 px-2"
              />
            </th>
            <th className="px-6 pb-2.5 pt-1 font-normal">
              <Input
                value={colBrandCatFilter}
                onChange={(e) => setColBrandCatFilter(e.target.value)}
                placeholder="Filter brand / kategori..."
                className="h-7 text-xs bg-background/70 px-2"
              />
            </th>
            <th className="px-6 pb-2.5 pt-1 font-normal">
              <Select value={colStoreFilter} onValueChange={setColStoreFilter}>
                <SelectTrigger className="h-7 text-xs bg-background/70 w-[120px] mx-auto">
                  <SelectValue placeholder="Semua" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Toko</SelectItem>
                  <SelectItem value="0">0 toko</SelectItem>
                  <SelectItem value="1-5">1 - 5 toko</SelectItem>
                  <SelectItem value="6-15">6 - 15 toko</SelectItem>
                  <SelectItem value=">15">&gt; 15 toko</SelectItem>
                </SelectContent>
              </Select>
            </th>
            <th className="px-6 pb-2.5 pt-1 font-normal">
              <Select value={colSalesFilter} onValueChange={setColSalesFilter}>
                <SelectTrigger className="h-7 text-xs bg-background/70 w-[125px] ml-auto">
                  <SelectValue placeholder="Semua" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Sales</SelectItem>
                  <SelectItem value=">=10">&ge; 10 / bln</SelectItem>
                  <SelectItem value="4-10">4 - 9.9 / bln</SelectItem>
                  <SelectItem value="1-4">1 - 3.9 / bln</SelectItem>
                  <SelectItem value="0.1-1">0.1 - 0.9 / bln</SelectItem>
                  <SelectItem value="0">0 / bln</SelectItem>
                </SelectContent>
              </Select>
            </th>
            <th className="px-6 pb-2.5 pt-1 font-normal">
              <div className="flex items-center justify-end gap-1.5">
                <Select value={colSohFilter} onValueChange={setColSohFilter}>
                  <SelectTrigger className="h-7 text-xs bg-background/70 w-[115px]">
                    <SelectValue placeholder="Semua" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua SOH</SelectItem>
                    <SelectItem value=">0">Ada Stok (&gt; 0)</SelectItem>
                    <SelectItem value="0">Kosong (0)</SelectItem>
                    <SelectItem value=">=10">&ge; 10 unit</SelectItem>
                    <SelectItem value=">=50">&ge; 50 unit</SelectItem>
                  </SelectContent>
                </Select>
                {hasColumnFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetColumnFilters}
                    title="Reset filter kolom"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/10">
          {processedSkus.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-6 py-12 text-center text-sm text-muted-foreground">
                Tidak ada SKU yang cocok dengan filter kolom.{' '}
                <button type="button" onClick={resetColumnFilters} className="text-accent underline ml-1">
                  Reset filter
                </button>
              </td>
            </tr>
          ) : processedSkus.slice(0, visibleCount).map((s) => (
            <tr 
              key={s.kodeProduk} 
              className="hover:bg-muted/20 transition-colors group cursor-pointer"
              onClick={() => onRowClick(s)}
            >
              <td className="px-6 py-4">
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm group-hover:text-accent transition-colors">{s.kodeProduk}</span>
                    <MovingStatusBadge variant={s.movingClass} />
                  </div>
                  <span className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{s.namaPanjang}</span>
                  {((s.sellingPrice ?? 0) > 0 || (s.hpp ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono">
                      {(s.sellingPrice ?? 0) > 0 && (
                        <span className="text-accent font-semibold">Harga: {formatCurrency(s.sellingPrice!)}</span>
                      )}
                      {(s.hpp ?? 0) > 0 && (
                        <span className="text-muted-foreground">HPP: {formatCurrency(s.hpp!)}</span>
                      )}
                    </div>
                  )}
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <Badge variant="outline" className="w-fit text-[10px] py-0 px-1 bg-muted/30 border-border/40 uppercase">
                    {s.brand}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground/80">{s.category}</span>
                </div>
              </td>
              <td className="px-6 py-4 text-center">
                <div className="flex flex-col items-center justify-center gap-1">
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-bold">{s.storeCount}</span>
                    <span className="text-[10px] text-muted-foreground">toko</span>
                  </div>
                </div>
              </td>
              <td className="px-6 py-4 text-right">
                <div className="flex flex-col items-end">
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-sm font-bold text-accent">{s.avgMonthlySales.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                    <ArrowRight className="w-3 h-3 text-muted-foreground/30" />
                  </div>
                  {s.storeCount > 1 && s.totalMonthlySales !== undefined && (
                    <span className="text-[10px] text-muted-foreground">
                      Total: {s.totalMonthlySales.toLocaleString(undefined, { maximumFractionDigits: 1 })}/bln
                    </span>
                  )}
                </div>
              </td>
              <td className="px-6 py-4 text-right font-mono font-medium text-sm">
                {s.totalSoh.toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {processedSkus.length > visibleCount && (
        <div className="flex items-center justify-center gap-2 py-3 px-4 border-t bg-muted/10">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVisibleCount((c) => c + 100)}
          >
            Tampilkan 100 lagi ({processedSkus.length - visibleCount} tersisa)
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setVisibleCount(processedSkus.length)}
          >
            Tampilkan Semua ({processedSkus.length})
          </Button>
        </div>
      )}
    </div>
  );
}

function MovingStatusBadge({ variant }: { variant: 'very_fast' | 'fast' | 'medium' | 'slow' | 'dead' }) {
  const configs = {
    very_fast: { label: 'Very Fast', color: 'bg-blue-500/10 text-blue-600 border-blue-200' },
    fast: { label: 'Fast', color: 'bg-green-500/10 text-green-600 border-green-200' },
    medium: { label: 'Medium', color: 'bg-yellow-500/10 text-yellow-600 border-yellow-200' },
    slow: { label: 'Slow', color: 'bg-orange-500/10 text-orange-600 border-orange-200' },
    dead: { label: 'Dead', color: 'bg-red-500/10 text-red-600 border-red-200' },
  };

  const config = configs[variant];
  return (
    <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0 h-5 font-bold uppercase whitespace-nowrap", config.color)}>
      {config.label}
    </Badge>
  );
}
