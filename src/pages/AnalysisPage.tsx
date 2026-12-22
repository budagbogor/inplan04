import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Activity, AlertTriangle, TrendingDown, Package, BarChart3,
  ChevronDown, ChevronUp, Search, Gauge, ShieldCheck, PackageX,
  LayoutGrid, Calendar, TrendingUp, ShieldAlert, ChevronRight, Brain, Sparkles, Loader2, Send, X
} from 'lucide-react';
import { getInventoryAnalysis, type AIAnalysisResult } from '@/lib/aiAgent';
import { AIGraphics } from '@/components/AIGraphics';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/PageHeader';
import { StatCard } from '@/components/StatCard';
import { getSOHDataForPeriods, getSalesDataWithHistory, getSkuSummaries, formatCurrency, formatNumber, getUploadedFiles } from '@/lib/dataStore';
import { PeriodMultiSelect, formatSelectedPeriodsLabel } from '@/components/PeriodMultiSelect';
import { ExcelColumnFilter } from '@/components/ExcelColumnFilter';
import { filterByActiveStores, getOrderSettings } from '@/lib/orderSettings';
import { calculateStoreOrders } from '@/lib/storeOrders';
import type { SOHRecord, StoreOrderSummary, SkuSummary, SalesRecord, UploadedFile } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/* ─── Types ─── */
interface StoreHealth {
  kodeToko: string;
  namaToko: string;
  namaCabang: string;
  totalSku: number;
  totalQty: number;
  totalValue: number;
  nonMovingCount: number;
  nonMovingQty: number;
  nonMovingValue: number;
  nonMovingPercent: number;
  overstockCount: number;
  overstockQty: number;
  overstockValue: number;
  stockEfficiency: number;
  avgDsi: number;
  avgSkuDsi: number;
  totalCogs: number;
  dsiPeriodDays: number;
  dsiMethod: 'cogs' | 'unit' | 'soh';
  tagBreakdown: { tag: string; count: number; qty: number; value: number }[];
}

interface NationalHealth {
  totalSku: number;
  totalQty: number;
  totalValue: number;
  nonMovingCount: number;
  nonMovingQty: number;
  nonMovingValue: number;
  nonMovingPercent: number;
  overstockCount: number;
  overstockQty: number;
  overstockValue: number;
  stockEfficiency: number;
  avgDsi: number;
  avgSkuDsi: number;
  totalCogs: number;
  dsiPeriodDays: number;
  dsiMethod: 'cogs' | 'unit' | 'soh';
  zeroSohStoreCount: number;
  storeCount: number;
  criticalOrderItems: number;
  tagBreakdown: { tag: string; count: number; qty: number; value: number }[];
  stores: StoreHealth[];
}

/* ─── Analysis Logic ─── */
function analyzeHealth(soh: SOHRecord[], orderSummaries: StoreOrderSummary[], sales: SalesRecord[]): NationalHealth {
  const storeMap = new Map<string, SOHRecord[]>();
  for (const r of soh) {
    if (!storeMap.has(r.kodeToko)) storeMap.set(r.kodeToko, []);
    storeMap.get(r.kodeToko)!.push(r);
  }

  // Hitung periode hari & total COGS (HPP × Qty) per toko dan nasional untuk DSI standar industri
  const salesPeriodsCount = new Set(sales.map(s => s.period).filter(Boolean)).size;
  const uniqueDatesCount = new Set(sales.map(s => s.tanggal).filter(Boolean)).size;
  const dsiPeriodDays = salesPeriodsCount > 0
    ? Math.max(uniqueDatesCount, salesPeriodsCount * 30)
    : Math.max(uniqueDatesCount, 30);

  const cogsByStore = new Map<string, number>();
  for (const s of sales) {
    const lineCogs = s.qty * (s.hpp || 0);
    if (lineCogs > 0 && s.kodeToko) {
      cogsByStore.set(s.kodeToko, (cogsByStore.get(s.kodeToko) || 0) + lineCogs);
    }
  }

  const orderMap = new Map<string, StoreOrderSummary>();
  for (const o of orderSummaries) orderMap.set(o.kodeToko, o);

  const stores: StoreHealth[] = [];
  const nationalTagMap = new Map<string, { count: number; qty: number; value: number }>();

  let natTotalSku = 0, natTotalQty = 0, natTotalValue = 0;
  let natNmCount = 0, natNmQty = 0, natNmValue = 0;
  let natOsCount = 0, natOsQty = 0, natOsValue = 0;
  let natInefficientQty = 0;
  let natDsiSum = 0, natDsiCount = 0;
  let natDailySales = 0;
  let natMatchedCogs = 0;
  let zeroSohStoreCount = 0;
  let natCritical = 0;

  for (const [kodeToko, records] of storeMap) {
    const first = records[0];
    let totalQty = 0, totalValue = 0;
    let nmCount = 0, nmQty = 0, nmValue = 0;
    let osCount = 0, osQty = 0, osValue = 0;
    let storeInefficientQty = 0;
    let dsiSum = 0, dsiCount = 0;
    let storeDailySales = 0;
    const tagMap = new Map<string, { count: number; qty: number; value: number }>();

    for (const r of records) {
      totalQty += r.soh;
      totalValue += r.valueStock;

      // Non-moving: no sales across all periods
      const isNonMoving = r.avgSalesM3 === 0 && r.avgSalesM2 === 0 && r.avgSalesM1 === 0 && r.sales === 0 && r.avgDailySales === 0;

      // Overstock: SOH > maxStock (and maxStock defined)
      const isOverstock = r.maxStock > 0 && r.soh > r.maxStock;

      if (isNonMoving && r.soh > 0) {
        nmCount++;
        nmQty += r.soh;
        nmValue += r.valueStock;

        // Tag breakdown for non-moving
        const tag = r.tagProduk || 'Tanpa Tag';
        if (!tagMap.has(tag)) tagMap.set(tag, { count: 0, qty: 0, value: 0 });
        const t = tagMap.get(tag)!;
        t.count++;
        t.qty += r.soh;
        t.value += r.valueStock;

        if (!nationalTagMap.has(tag)) nationalTagMap.set(tag, { count: 0, qty: 0, value: 0 });
        const nt = nationalTagMap.get(tag)!;
        nt.count++;
        nt.qty += r.soh;
        nt.value += r.valueStock;
      }

      if (isOverstock) {
        osCount++;
        osQty += r.soh - r.maxStock;
        osValue += ((r.soh - r.maxStock) / Math.max(r.soh, 1)) * r.valueStock;
      }

      // Hitung kuantitas tidak efisien secara mutually exclusive agar tidak terjadi double-counting
      if (isNonMoving && r.soh > 0) {
        storeInefficientQty += r.soh;
      } else if (isOverstock) {
        storeInefficientQty += r.soh - r.maxStock;
      }

      if (r.dsi > 0) {
        dsiSum += r.dsi;
        dsiCount++;
      }

      const rowDailySales = r.avgDailySales > 0
        ? r.avgDailySales
        : (r.avgSalesM3 + r.avgSalesM2 + r.avgSalesM1) / 3 / 30;
      if (rowDailySales > 0) {
        storeDailySales += rowDailySales;
      }
    }

    const totalSku = records.length;
    // Stock Efficiency = (Total Stock - Inefficient Stock) / Total Stock × 100, dibatasi 0% - 100%
    const stockEfficiency = totalQty > 0
      ? Math.max(0, Math.min(100, ((totalQty - storeInefficientQty) / totalQty) * 100))
      : 0;

    // DSI Standar Industri: (Total Nilai Inventory / Total HPP Penjualan) × Hari Periode
    // Fallback berbasis unit: Total SOH / Total Avg Daily Sales
    const storeCogs = cogsByStore.get(kodeToko) || 0;
    let storeDsi = 0;
    let storeDsiMethod: 'cogs' | 'unit' | 'soh' = 'soh';
    if (storeCogs > 0 && totalValue > 0) {
      storeDsi = Math.round((totalValue / storeCogs) * dsiPeriodDays);
      storeDsiMethod = 'cogs';
    } else if (storeDailySales > 0 && totalQty > 0) {
      storeDsi = Math.round(totalQty / storeDailySales);
      storeDsiMethod = 'unit';
    } else if (dsiCount > 0) {
      storeDsi = Math.round(dsiSum / dsiCount);
      storeDsiMethod = 'soh';
    }

    const storeAvgSkuDsi = dsiCount > 0 ? Math.round(dsiSum / dsiCount) : 0;
    const storeOrder = orderMap.get(kodeToko);

    if (totalQty === 0 && totalValue === 0) {
      zeroSohStoreCount++;
    } else if (storeCogs > 0) {
      // Hanya sertakan COGS toko yang memiliki data SOH valid agar pembilang & penyebut DSI Nasional seimbang
      natMatchedCogs += storeCogs;
    }

    stores.push({
      kodeToko,
      namaToko: first.namaToko,
      namaCabang: first.namaCabang,
      totalSku,
      totalQty,
      totalValue,
      nonMovingCount: nmCount,
      nonMovingQty: nmQty,
      nonMovingValue: nmValue,
      nonMovingPercent: totalSku > 0 ? (nmCount / totalSku) * 100 : 0,
      overstockCount: osCount,
      overstockQty: osQty,
      overstockValue: Math.round(osValue),
      stockEfficiency: Math.round(stockEfficiency * 10) / 10,
      avgDsi: storeDsi,
      avgSkuDsi: storeAvgSkuDsi,
      totalCogs: Math.round(storeCogs),
      dsiPeriodDays,
      dsiMethod: storeDsiMethod,
      tagBreakdown: Array.from(tagMap.entries())
        .map(([tag, v]) => ({ tag, ...v }))
        .sort((a, b) => b.value - a.value),
    });

    natTotalSku += totalSku;
    natTotalQty += totalQty;
    natTotalValue += totalValue;
    natNmCount += nmCount;
    natNmQty += nmQty;
    natNmValue += nmValue;
    natOsCount += osCount;
    natOsQty += osQty;
    natOsValue += Math.round(osValue);
    natInefficientQty += storeInefficientQty;
    natDsiSum += dsiSum;
    natDsiCount += dsiCount;
    natDailySales += storeDailySales;
    natCritical += storeOrder?.criticalCount ?? 0;
  }

  const natEfficiency = natTotalQty > 0
    ? Math.max(0, Math.min(100, ((natTotalQty - natInefficientQty) / natTotalQty) * 100))
    : 0;

  const natAvgSkuDsi = natDsiCount > 0 ? Math.round(natDsiSum / natDsiCount) : 0;
  let natAvgDsi = 0;
  let natDsiMethod: 'cogs' | 'unit' | 'soh' = 'soh';
  if (natMatchedCogs > 0 && natTotalValue > 0) {
    natAvgDsi = Math.round((natTotalValue / natMatchedCogs) * dsiPeriodDays);
    natDsiMethod = 'cogs';
  } else if (natDailySales > 0 && natTotalQty > 0) {
    natAvgDsi = Math.round(natTotalQty / natDailySales);
    natDsiMethod = 'unit';
  } else if (natDsiCount > 0) {
    natAvgDsi = natAvgSkuDsi;
    natDsiMethod = 'soh';
  }

  stores.sort((a, b) => a.stockEfficiency - b.stockEfficiency);

  return {
    totalSku: natTotalSku,
    totalQty: natTotalQty,
    totalValue: natTotalValue,
    nonMovingCount: natNmCount,
    nonMovingQty: natNmQty,
    nonMovingValue: natNmValue,
    nonMovingPercent: natTotalSku > 0 ? (natNmCount / natTotalSku) * 100 : 0,
    overstockCount: natOsCount,
    overstockQty: natOsQty,
    overstockValue: natOsValue,
    stockEfficiency: Math.round(natEfficiency * 10) / 10,
    avgDsi: natAvgDsi,
    avgSkuDsi: natAvgSkuDsi,
    totalCogs: Math.round(natMatchedCogs),
    dsiPeriodDays,
    dsiMethod: natDsiMethod,
    zeroSohStoreCount,
    storeCount: stores.length,
    criticalOrderItems: natCritical,
    tagBreakdown: Array.from(nationalTagMap.entries())
      .map(([tag, v]) => ({ tag, ...v }))
      .sort((a, b) => b.value - a.value),
    stores,
  };
}

/* ─── Helpers ─── */
function efficiencyColor(val: number): string {
  if (val >= 80) return 'text-success';
  if (val >= 60) return 'text-warning';
  return 'text-destructive';
}

function efficiencyBg(val: number): string {
  if (val >= 80) return 'bg-success/10';
  if (val >= 60) return 'bg-warning/10';
  return 'bg-destructive/10';
}

/* ─── Component ─── */
export default function AnalysisPage() {
  const [salesData, setSalesData] = useState<SalesRecord[]>([]);
  const [sohData, setSohData] = useState<SOHRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedStore, setExpandedStore] = useState<string | null>(null);
  const [selectedSku, setSelectedSku] = useState<SkuSummary | null>(null);
  const [isWsExpanded, setIsWsExpanded] = useState(false);
  
  // AI Analysis States
  const [aiAnalysisResult, setAiAnalysisResult] = useState<AIAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedAiStore, setSelectedAiStore] = useState<string>('all');
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<string[]>([]);

  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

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
      setSalesData(filterByActiveStores(salesRes.sales));
      setSohData(soh);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, [selectedPeriods, availablePeriods.length]);

  const settings = useMemo(() => getOrderSettings(), []);
  
  const filteredSoh = useMemo(() => 
    filterByActiveStores(sohData), 
  [sohData]);

  const orderSummaries = useMemo(() => 
    calculateStoreOrders(filteredSoh, settings),
  [filteredSoh, settings]);

  const skuSummaries = useMemo(() => 
    getSkuSummaries(salesData, filteredSoh),
  [salesData, filteredSoh]);

  const health = useMemo(() => 
    analyzeHealth(filteredSoh, orderSummaries, salesData),
  [filteredSoh, orderSummaries, salesData]);

  const filteredStores = useMemo(() => {
    if (!searchTerm) return health.stores;
    const q = searchTerm.toLowerCase();
    return health.stores.filter(s =>
      s.namaToko.toLowerCase().includes(q) || s.kodeToko.toLowerCase().includes(q)
    );
  }, [health.stores, searchTerm]);

  const wsSkus = useMemo(() => {
    return skuSummaries.filter(s => {
      const tag = s.tagProduk?.toUpperCase();
      return tag === 'W' || tag === 'S';
    });
  }, [skuSummaries]);

  const isDataEmpty = sohData.length === 0;

  // Modal detail Non-Moving per Tag Produk
  const [selectedNonMovingTag, setSelectedNonMovingTag] = useState<string | null>(null);
  const [tagModalSearch, setTagModalSearch] = useState('');
  const [tagModalStoreFilter, setTagModalStoreFilter] = useState<string[] | null>(null);
  const [tagModalSkuFilter, setTagModalSkuFilter] = useState<string[] | null>(null);
  const [tagModalBrandFilter, setTagModalBrandFilter] = useState<string[] | null>(null);

  const nonMovingTagRecords = useMemo(() => {
    if (!selectedNonMovingTag) return [];
    return filteredSoh
      .filter((r) => {
        const isNonMoving = r.avgSalesM3 === 0 && r.avgSalesM2 === 0 && r.avgSalesM1 === 0 && r.sales === 0 && r.avgDailySales === 0;
        const tag = r.tagProduk || 'Tanpa Tag';
        return isNonMoving && r.soh > 0 && tag === selectedNonMovingTag;
      })
      .sort((a, b) => b.valueStock - a.valueStock || b.soh - a.soh);
  }, [filteredSoh, selectedNonMovingTag]);

  if (loading) return <div className="flex items-center justify-center min-h-[60vh] text-muted-foreground text-sm">Memuat data...</div>;

  if (sohData.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="p-4 rounded-2xl bg-accent/10 mb-4"><Activity className="w-10 h-10 text-accent" /></div>
        <h2 className="text-xl font-bold text-foreground">Belum Ada Data</h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-sm">Upload data SOH untuk melihat analisa kesehatan inventory</p>
      </div>
    );
  }

  const handleRunAiAnalysis = async () => {
    setIsAnalyzing(true);
    setAiAnalysisResult(null);
    try {
      const result = await getInventoryAnalysis({
        kodeToko: selectedAiStore === 'all' ? undefined : selectedAiStore,
        period: selectedPeriods[0]
      });
      setAiAnalysisResult(result);
      toast.success('Analisa Strategis Berhasil Dibuat');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat analisa');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const parseInline = (text: string) => {
    const boldParts = text.split(/(\*\*.*?\*\*)/g);
    return boldParts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-bold text-foreground">{part.slice(2, -2)}</strong>;
      }
      const italicParts = part.split(/(\*[^*]+\*)/g);
      return italicParts.map((subPart, j) => {
        if (subPart.startsWith('*') && subPart.endsWith('*') && subPart.length > 2) {
          return <em key={`${i}-${j}`} className="italic font-medium text-foreground/90">{subPart.slice(1, -1)}</em>;
        }
        return subPart;
      });
    });
  };

  // Improved Markdown-ish renderer for Analysis Page
  const renderAiContent = (content: string) => {
    return content.split('\n').map((line, i) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('### ')) {
        return <h3 key={i} className="text-lg font-bold text-foreground mt-6 mb-3 flex items-center gap-2 border-b pb-2">
          {parseInline(trimmed.replace('### ', ''))}
        </h3>;
      }
      if (trimmed.startsWith('## ')) {
        return <h2 key={i} className="text-xl font-extrabold text-primary mt-8 mb-4">
          {parseInline(trimmed.replace('## ', ''))}
        </h2>;
      }
      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        return <li key={i} className="ml-5 text-sm text-foreground/80 list-disc my-1.5 pl-1 leading-relaxed">
          {parseInline(trimmed.substring(2))}
        </li>;
      }
      if (trimmed.match(/^\d+\./)) {
        return <div key={i} className="ml-1 font-semibold text-sm text-foreground mt-5 mb-2">
          {parseInline(trimmed)}
        </div>;
      }
      if (trimmed === '') return <div key={i} className="h-3" />;
      return <p key={i} className="text-sm text-foreground/80 leading-relaxed mb-3">
        {parseInline(trimmed)}
      </p>;
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="hide-in-print-ai">
        <PageHeader title="Analisa Inventory" description="Kesehatan inventory nasional & per toko">
          <div className="flex items-center gap-2">
            {availablePeriods.length > 0 && (
              <div className="flex items-center gap-2 mr-2">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <PeriodMultiSelect
                  availablePeriods={availablePeriods}
                  selectedPeriods={selectedPeriods}
                  onChange={setSelectedPeriods}
                />
              </div>
            )}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Cari SKU atau Nama Produk..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 w-64 h-9 text-sm"
              />
            </div>
          </div>
        </PageHeader>
      </div>

      {/* ─── AI Strategic Insight Section (Full Width) ─── */}
      <section className="bg-card rounded-2xl border-2 border-primary/20 shadow-xl overflow-hidden futuristic-surface relative print:border-none print:shadow-none print:bg-transparent print:rounded-none">
        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none hide-in-print-ai">
          <Brain className="w-32 h-32 text-primary" />
        </div>
        
        <div className="p-5 sm:p-7 border-b bg-primary/5 flex flex-col sm:flex-row items-center justify-between gap-4 hide-in-print-ai">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/20">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground leading-none">AI Strategic Insight</h2>
              <p className="text-xs text-muted-foreground mt-1 tracking-wide">Analisa kritis mendalam berdasarkan praktik terbaik retail</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">Filter Toko:</span>
              <Select value={selectedAiStore} onValueChange={setSelectedAiStore}>
                <SelectTrigger className="w-full sm:w-[180px] h-9 text-xs bg-background">
                  <SelectValue placeholder="Pilih Toko" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">🌐 Seluruh Nasional</SelectItem>
                  {health.stores.map(s => (
                    <SelectItem key={s.kodeToko} value={s.kodeToko}>
                      🏠 {s.namaToko}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button 
              onClick={handleRunAiAnalysis} 
              disabled={isAnalyzing}
              className="gap-2 h-9 px-5 bg-primary hover:bg-primary/90 shadow-md shadow-primary/10"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menganalisa...
                </>
              ) : (
                <>
                  <Brain className="w-4 h-4" />
                  Generate Analisa Kritis
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="p-6 sm:p-8 min-h-[200px] relative print:p-0 print:m-0">
          {!aiAnalysisResult && !isAnalyzing ? (
            <div className="flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center text-muted-foreground/40">
                <Brain className="w-8 h-8" />
              </div>
              <div className="space-y-1 max-w-sm">
                <p className="text-sm font-semibold text-foreground">Analisa Strategis Siap Dibuat</p>
                <p className="text-xs text-muted-foreground">Klik tombol di atas untuk memulai analisa kritis terhadap data {selectedAiStore === 'all' ? 'Nasional' : health.stores.find(s => s.kodeToko === selectedAiStore)?.namaToko} periode {formatSelectedPeriodsLabel(selectedPeriods, availablePeriods)} dengan format Infografis Visual.</p>
              </div>
            </div>
          ) : isAnalyzing ? (
            <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-500">
              <div className="relative">
                <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                <Brain className="w-6 h-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
              </div>
              <p className="mt-4 text-sm font-medium text-primary animate-pulse">Menghubungkan ke AI Engine...</p>
              <p className="mt-1 text-xs text-muted-foreground">Mengevaluasi variabel modal kerja dan infografis stok...</p>
            </div>
          ) : (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6 text-foreground printable-ai-section"
            >
              <div className="bg-muted/30 rounded-3xl p-6 sm:p-8 border shadow-inner print:p-0 print:border-none print:bg-transparent print:shadow-none print:rounded-none">
                {/* INJECT AIGraphics INFOGRAPHIC HERE */}
                {aiAnalysisResult && <AIGraphics stats={aiAnalysisResult.stats} />}

                <div className="prose prose-sm max-w-none dark:prose-invert mt-6">
                  {renderAiContent(aiAnalysisResult?.markdown || '')}
                </div>
              </div>
              
              <div className="mt-6 flex justify-end hide-in-print-ai">
                <Button variant="ghost" size="sm" className="text-[10px] gap-1.5 text-muted-foreground uppercase tracking-widest" onClick={() => {
                  document.body.classList.add('print-ai-only');
                  window.print();
                  setTimeout(() => {
                    document.body.classList.remove('print-ai-only');
                  }, 500); // Remove class after print dialog is summoned
                }}>
                  <Send className="w-3 h-3" /> Cetak Laporan Strategis
                </Button>
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* ─── National Summary Cards ─── */}
      <div className="hide-in-print-ai space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <StatCard title="Stock Efficiency" value={`${health.stockEfficiency}%`} icon={Gauge} variant={health.stockEfficiency >= 80 ? 'success' : health.stockEfficiency >= 60 ? 'warning' : 'destructive'} />
        <StatCard title="Non-Moving SKU" value={`${health.nonMovingPercent.toFixed(1)}%`} subtitle={`${formatNumber(health.nonMovingCount)} item`} icon={PackageX} variant="warning" />
        <StatCard title="Nilai Non-Moving" value={formatCurrency(health.nonMovingValue)} subtitle={`${formatNumber(health.nonMovingQty)} pcs`} icon={TrendingDown} variant="destructive" />
        <StatCard title="Overstock SKU" value={formatNumber(health.overstockCount)} subtitle={formatCurrency(health.overstockValue)} icon={AlertTriangle} variant="warning" />
        <StatCard
          title="Avg DSI"
          value={`${health.avgDsi} hari`}
          subtitle={
            health.dsiMethod === 'cogs'
              ? `HPP (${health.dsiPeriodDays} hr)${health.avgDsi > 0 ? ` • ITO ${(365 / health.avgDsi).toFixed(1)}x/thn` : ''}${health.avgSkuDsi > 0 ? ` • Avg/SKU: ${health.avgSkuDsi} hr` : ''}`
              : health.dsiMethod === 'unit'
                ? `Rasio Unit${health.avgSkuDsi > 0 ? ` • Avg/SKU: ${health.avgSkuDsi} hr` : ''}`
                : 'Rata-rata DSI/SKU (SOH)'
          }
          icon={BarChart3}
          variant="accent"
        />
        <StatCard title="Critical Order" value={formatNumber(health.criticalOrderItems)} subtitle={`${health.storeCount} toko`} icon={ShieldCheck} variant="destructive" />
      </div>

      {health.zeroSohStoreCount > 0 && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 flex items-start gap-2.5 text-xs text-foreground">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Perhatian Kelengkapan Data SOH:</strong> Terdeteksi <strong>{health.zeroSohStoreCount} toko</strong> memiliki total stok (SOH) = 0 pada periode terpilih (kemungkinan file SOH wilayah tersebut perlu di-upload ulang). Untuk menjaga akurasi, penjualan (COGS) dari toko tersebut otomatis dikecualikan dari perhitungan <strong>DSI Nasional</strong>.
          </p>
        </div>
      )}


      {/* ─── Non-Moving by Tag ─── */}
      {health.tagBreakdown.length > 0 && (
        <div className="bg-card rounded-xl border shadow-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <PackageX className="w-4 h-4 text-warning" />
              <h3 className="text-sm font-semibold text-foreground">Non-Moving per Tag Produk</h3>
            </div>
            <span className="text-[11px] text-muted-foreground">Klik baris tag untuk melihat detail part &amp; toko</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50">
                  <th className="text-left px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Tag Produk</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Jumlah SKU</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Qty</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Nilai Inventory</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">% dari Total NM</th>
                </tr>
              </thead>
              <tbody>
                {health.tagBreakdown.map((t, i) => (
                  <tr
                    key={t.tag}
                    onClick={() => {
                      setTagModalSearch('');
                      setTagModalStoreFilter(null);
                      setTagModalSkuFilter(null);
                      setTagModalBrandFilter(null);
                      setSelectedNonMovingTag(t.tag);
                    }}
                    className={`border-t hover:bg-muted/40 transition-colors cursor-pointer group ${i % 2 === 0 ? '' : 'bg-muted/10'}`}
                  >
                    <td className="px-3 py-2 font-medium text-foreground text-xs">
                      <span className="inline-flex items-center gap-1.5 group-hover:text-accent transition-colors">
                        <span>{t.tag}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{formatNumber(t.count)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{formatNumber(t.qty)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{formatCurrency(t.value)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{health.nonMovingValue > 0 ? ((t.value / health.nonMovingValue) * 100).toFixed(1) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── W/S Tag SKU Analysis ─── */}
      {wsSkus.length > 0 && (
        <Collapsible open={isWsExpanded} onOpenChange={setIsWsExpanded} className="bg-card rounded-xl border shadow-card overflow-hidden">
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Penjualan SKU Tag W/S</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                  {wsSkus.length} SKU Tag W/S Terdeteksi
                </span>
                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", isWsExpanded && "rotate-180")} />
              </div>
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="p-4 pt-0">
              <div className="overflow-x-auto border rounded-xl overflow-hidden mt-2">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/50">
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">SKU / Nama Produk</th>
                      <th className="text-center px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Tag</th>
                      <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Toko Penjualan</th>
                      <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Total Qty Sold</th>
                      <th className="text-right px-3 py-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Total Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wsSkus.map((sku, i) => (
                      <tr 
                        key={sku.kodeProduk} 
                        className={`border-t hover:bg-muted/20 cursor-pointer transition-colors ${i % 2 === 0 ? '' : 'bg-muted/10'}`}
                        onClick={() => setSelectedSku(sku)}
                      >
                        <td className="px-3 py-2">
                          <p className="font-semibold text-foreground text-xs">{sku.namaPanjang}</p>
                          <p className="text-[10px] text-muted-foreground font-mono">{sku.kodeProduk}</p>
                        </td>
                        <td className="px-3 py-2 text-center text-xs font-bold text-primary">{sku.tagProduk}</td>
                        <td className="px-3 py-2 text-right font-mono text-xs">{sku.storeCount} toko</td>
                        <td className="px-3 py-2 text-right font-mono text-xs">{formatNumber(sku.totalQtySold)}</td>
                        <td className="px-3 py-2 text-right font-mono text-xs">{formatCurrency(sku.totalRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* ─── Stock Efficiency Formula ─── */}
      <div className="bg-card rounded-xl border shadow-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Gauge className="w-4 h-4 text-accent" />
          <h3 className="text-sm font-semibold text-foreground">Rumus Stock Efficiency</h3>
        </div>
        <div className="bg-muted/30 rounded-lg p-3 text-center">
          <p className="text-xs text-muted-foreground mb-1">S/E = (Total Stock − (Overstock + Non Moving Stock)) / Total Stock × 100%</p>
          <p className="text-lg font-bold font-mono">
            S/E = ({formatNumber(health.totalQty)} − ({formatNumber(health.overstockQty)} + {formatNumber(health.nonMovingQty)})) / {formatNumber(health.totalQty)} × 100% = <span className={efficiencyColor(health.stockEfficiency)}>{health.stockEfficiency}%</span>
          </p>
        </div>
      </div>

      {/* ─── Store List Dialog ─── */}
      <Dialog open={!!selectedSku} onOpenChange={(open) => !open && setSelectedSku(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex flex-col gap-1">
              <span>Detail Stok & Penjualan per Toko</span>
              <span className="text-xs font-normal text-muted-foreground">{selectedSku?.namaPanjang} ({selectedSku?.kodeProduk})</span>
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 max-h-[60vh] overflow-y-auto border rounded-lg">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card z-10">
                <tr className="bg-muted shadow-sm">
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase">Kode</th>
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase">Nama Toko</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase">Stok (SOH)</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase">Penjualan</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase">Nilai Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedSku?.storeDetails.map((store) => (
                  <tr key={store.kodeToko} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2 text-[10px] font-mono whitespace-nowrap">{store.kodeToko}</td>
                    <td className="px-3 py-2 text-xs font-medium">{store.namaToko}</td>
                    <td className={`px-3 py-2 text-right font-mono text-xs ${store.soh > 0 ? 'text-foreground' : 'text-muted-foreground/50'}`}>
                      {formatNumber(store.soh)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono text-xs ${store.salesQty > 0 ? 'text-primary font-bold' : 'text-muted-foreground/50'}`}>
                      {formatNumber(store.salesQty)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono text-xs ${store.stockValue > 0 ? 'text-foreground' : 'text-muted-foreground/50'}`}>
                      {formatCurrency(store.stockValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Per-Store Health ─── */}
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-sm font-semibold text-foreground">Kesehatan per Toko</h3>
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari toko..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
        </div>
      </div>

      <div className="space-y-3">
        {filteredStores.map((store, i) => {
          const isExpanded = expandedStore === store.kodeToko;
          return (
            <motion.div
              key={store.kodeToko}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.02, 0.3) }}
              className="bg-card rounded-xl border shadow-card overflow-hidden"
            >
              <button
                onClick={() => setExpandedStore(isExpanded ? null : store.kodeToko)}
                className="w-full flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-4 hover:bg-muted/30 transition-colors text-left gap-2 sm:gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-lg shrink-0 ${efficiencyBg(store.stockEfficiency)}`}>
                    <Gauge className={`w-4 sm:w-5 h-4 sm:h-5 ${efficiencyColor(store.stockEfficiency)}`} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-semibold text-foreground truncate">{store.namaToko}</h3>
                    <p className="text-[10px] text-muted-foreground font-mono">{store.kodeToko} • {store.namaCabang}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-5 shrink-0 pl-11 sm:pl-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-muted-foreground">Efisiensi</p>
                    <p className={`text-xs font-bold font-mono ${efficiencyColor(store.stockEfficiency)}`}>{store.stockEfficiency}%</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-muted-foreground">Non-Moving</p>
                    <p className="text-xs font-bold font-mono text-warning">{store.nonMovingPercent.toFixed(1)}%</p>
                    <p className="text-[10px] font-mono text-muted-foreground">{store.nonMovingCount} SKU</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-muted-foreground">Overstock</p>
                    <p className="text-xs font-bold font-mono text-destructive">{store.overstockCount} SKU</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-muted-foreground">DSI</p>
                    <p className="text-xs font-bold font-mono">{store.avgDsi} hari</p>
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </button>

              {isExpanded && (
                <div className="border-t p-3 sm:p-4 space-y-3">
                  {/* Store summary stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="bg-muted/30 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Total SKU</p>
                      <p className="text-sm font-bold font-mono">{formatNumber(store.totalSku)}</p>
                    </div>
                    <div className="bg-muted/30 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Total Qty</p>
                      <p className="text-sm font-bold font-mono">{formatNumber(store.totalQty)}</p>
                    </div>
                    <div className="bg-muted/30 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Nilai Inventory</p>
                      <p className="text-sm font-bold font-mono">{formatCurrency(store.totalValue)}</p>
                    </div>
                    <div className="bg-muted/30 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Nilai Non-Moving</p>
                      <p className="text-sm font-bold font-mono text-warning">{formatCurrency(store.nonMovingValue)}</p>
                    </div>
                  </div>

                  {/* Stock Efficiency & DSI detail */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="bg-muted/20 rounded-lg p-2.5 text-center">
                      <p className="text-[10px] text-muted-foreground">S/E = ({formatNumber(store.totalQty)} − ({formatNumber(store.overstockQty)} + {formatNumber(store.nonMovingQty)})) / {formatNumber(store.totalQty)} × 100%</p>
                      <p className={`text-sm font-bold font-mono ${efficiencyColor(store.stockEfficiency)}`}>= {store.stockEfficiency}%</p>
                    </div>
                    <div className="bg-accent/5 border border-accent/20 rounded-lg p-2.5 text-center">
                      <p className="text-[10px] text-muted-foreground">
                        {store.dsiMethod === 'cogs'
                          ? `DSI = (${formatCurrency(store.totalValue)} / ${formatCurrency(store.totalCogs)}) × ${store.dsiPeriodDays} hari`
                          : store.dsiMethod === 'unit'
                            ? 'DSI = Total SOH / Total Avg Daily Sales'
                            : 'DSI = Rata-rata kolom DSI SOH'}
                      </p>
                      <p className="text-sm font-bold font-mono text-accent">
                        = {store.avgDsi} hari
                        {store.avgDsi > 0 && (
                          <span className="text-[11px] font-normal text-muted-foreground ml-1.5">
                            (ITO ≈ {(365 / store.avgDsi).toFixed(1)}x/thn)
                          </span>
                        )}
                      </p>
                      {store.avgSkuDsi > 0 && store.dsiMethod !== 'soh' && (
                        <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                          Avg DSI/SKU (SOH): <span className="font-semibold text-foreground">{store.avgSkuDsi} hari</span> (indikator slow-moving rak)
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tag breakdown */}
                  {store.tagBreakdown.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Non-Moving per Tag</p>
                        <span className="text-[10px] text-muted-foreground">Klik baris tag untuk melihat detail part</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-muted/50">
                              <th className="text-left px-2 py-1.5 text-[10px] font-medium text-muted-foreground">Tag</th>
                              <th className="text-right px-2 py-1.5 text-[10px] font-medium text-muted-foreground">SKU</th>
                              <th className="text-right px-2 py-1.5 text-[10px] font-medium text-muted-foreground">Qty</th>
                              <th className="text-right px-2 py-1.5 text-[10px] font-medium text-muted-foreground">Nilai</th>
                            </tr>
                          </thead>
                          <tbody>
                            {store.tagBreakdown.map(t => (
                              <tr
                                key={t.tag}
                                onClick={() => {
                                  setTagModalSearch('');
                                  setTagModalSkuFilter(null);
                                  setTagModalBrandFilter(null);
                                  setTagModalStoreFilter([store.kodeToko]);
                                  setSelectedNonMovingTag(t.tag);
                                }}
                                className="border-t hover:bg-muted/40 transition-colors cursor-pointer group"
                              >
                                <td className="px-2 py-1.5 font-medium">
                                  <span className="inline-flex items-center gap-1 group-hover:text-accent transition-colors">
                                    <span>{t.tag}</span>
                                    <ChevronRight className="w-3 h-3 opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                                  </span>
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono">{t.count}</td>
                                <td className="px-2 py-1.5 text-right font-mono">{formatNumber(t.qty)}</td>
                                <td className="px-2 py-1.5 text-right font-mono">{formatCurrency(t.value)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
      </div>

      {/* Modal Detail Part & Toko Non-Moving per Tag */}
      <Dialog open={!!selectedNonMovingTag} onOpenChange={(open) => !open && setSelectedNonMovingTag(null)}>
        <DialogContent className="sm:max-w-[95vw] max-w-6xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <PackageX className="w-5 h-5 text-warning" />
              Detail Part &amp; Toko Non-Moving — Tag {selectedNonMovingTag}
            </DialogTitle>
            <DialogDescription>
              Daftar seluruh part berstatus non-moving beserta toko penyimpannya untuk Tag {selectedNonMovingTag}.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const skuOpts = Array.from(
              new Map(nonMovingTagRecords.map((r) => [r.kodeProduk, { value: r.kodeProduk, label: r.kodeProduk, sublabel: r.namaPanjang }])).values()
            ).sort((a, b) => a.label.localeCompare(b.label));

            const storeOpts = Array.from(
              new Map(nonMovingTagRecords.map((r) => [r.kodeToko, { value: r.kodeToko, label: r.namaToko || r.kodeToko, sublabel: r.kodeToko }])).values()
            ).sort((a, b) => a.label.localeCompare(b.label));

            const brandOpts = Array.from(new Set(nonMovingTagRecords.map((r) => r.brand || '-')))
              .sort((a, b) => a.localeCompare(b))
              .map((b) => ({ value: b, label: b }));

            const q = tagModalSearch.trim().toLowerCase();
            const filteredRows = nonMovingTagRecords.filter((r) => {
              if (tagModalSkuFilter && !tagModalSkuFilter.includes(r.kodeProduk)) return false;
              if (tagModalStoreFilter && !tagModalStoreFilter.includes(r.kodeToko)) return false;
              if (tagModalBrandFilter && !tagModalBrandFilter.includes(r.brand || '-')) return false;
              if (!q) return true;
              return (
                r.kodeProduk.toLowerCase().includes(q) ||
                r.namaPanjang.toLowerCase().includes(q) ||
                r.namaToko.toLowerCase().includes(q) ||
                r.kodeToko.toLowerCase().includes(q) ||
                r.brand.toLowerCase().includes(q) ||
                r.category.toLowerCase().includes(q)
              );
            });

            const totalModalQty = filteredRows.reduce((s, r) => s + r.soh, 0);
            const totalModalValue = filteredRows.reduce((s, r) => s + r.valueStock, 0);
            const hasModalFilter = tagModalSearch !== '' || tagModalSkuFilter !== null || tagModalStoreFilter !== null || tagModalBrandFilter !== null;

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={tagModalSearch}
                        onChange={(e) => setTagModalSearch(e.target.value)}
                        placeholder="Cari SKU, nama part, brand, atau nama toko..."
                        className="pl-9 h-9"
                      />
                    </div>
                    {hasModalFilter && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setTagModalSearch('');
                          setTagModalSkuFilter(null);
                          setTagModalStoreFilter(null);
                          setTagModalBrandFilter(null);
                        }}
                      >
                        <X className="w-3.5 h-3.5 mr-1" />
                        Reset Filter
                      </Button>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground font-medium">
                    <span className="font-bold text-foreground">{formatNumber(filteredRows.length)}</span> baris ·{' '}
                    <span className="font-bold text-foreground">{formatNumber(totalModalQty)}</span> unit ·{' '}
                    <span className="font-bold text-accent">{formatCurrency(totalModalValue)}</span>
                  </div>
                </div>

                <div className="mt-2 border rounded-xl overflow-auto flex-1 shadow-sm">
                  <table className="w-full text-xs sm:text-sm text-left border-collapse">
                    <thead className="sticky top-0 bg-muted z-10">
                      <tr className="text-muted-foreground border-b uppercase tracking-wider text-[10px] font-bold">
                        <th className="px-3 py-2.5 min-w-[200px]">
                          <ExcelColumnFilter
                            title="Part / SKU"
                            options={skuOpts}
                            selectedValues={tagModalSkuFilter}
                            onChange={setTagModalSkuFilter}
                          />
                        </th>
                        <th className="px-3 py-2.5">
                          <ExcelColumnFilter
                            title="Brand / Kategori"
                            options={brandOpts}
                            selectedValues={tagModalBrandFilter}
                            onChange={setTagModalBrandFilter}
                          />
                        </th>
                        <th className="px-3 py-2.5 min-w-[180px]">
                          <ExcelColumnFilter
                            title="Nama Toko"
                            options={storeOpts}
                            selectedValues={tagModalStoreFilter}
                            onChange={setTagModalStoreFilter}
                          />
                        </th>
                        <th className="px-3 py-2.5 text-right">Stok (SOH)</th>
                        <th className="px-3 py-2.5 text-right">Nilai Inventory</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                            Tidak ada data part non-moving yang cocok dengan filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((r, idx) => {
                          const unitHpp = r.soh > 0 && r.valueStock > 0 ? Math.round(r.valueStock / r.soh) : 0;
                          return (
                          <tr key={`${r.kodeProduk}-${r.kodeToko}-${idx}`} className="hover:bg-muted/30">
                            <td className="px-3 py-2.5">
                              <div className="font-bold font-mono text-xs">{r.kodeProduk}</div>
                              <div className="text-xs text-muted-foreground mt-0.5 whitespace-normal break-words">{r.namaPanjang}</div>
                              {unitHpp > 0 && (
                                <div className="text-[10.5px] font-mono text-muted-foreground mt-0.5">
                                  HPP/unit: <span className="font-semibold text-foreground">{formatCurrency(unitHpp)}</span>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-xs">{r.brand || '-'}</div>
                              <div className="text-[11px] text-muted-foreground">{r.category || '-'}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-xs">{r.namaToko}</div>
                              <div className="text-[10px] text-muted-foreground font-mono">{r.kodeToko}</div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold">{formatNumber(r.soh)}</td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-accent">{formatCurrency(r.valueStock)}</td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
