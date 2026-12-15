import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatPeriodLabel(period: string, short = false): string {
  const [year, month] = period.split('-');
  const idx = parseInt(month, 10) - 1;
  const list = short ? MONTH_SHORT : MONTH_NAMES;
  return `${list[idx] ?? month} ${year}`;
}

export function formatSelectedPeriodsLabel(selected: string[], available: string[]): string {
  if (available.length > 0 && selected.length === available.length) {
    return 'All Periode';
  }
  if (selected.length === 0) {
    return 'Pilih Periode';
  }
  if (selected.length === 1) {
    return formatPeriodLabel(selected[0]);
  }
  if (selected.length <= 2) {
    return [...selected]
      .sort()
      .map((p) => formatPeriodLabel(p, true))
      .join(', ');
  }
  return `${selected.length} Bulan Dipilih`;
}

interface PeriodMultiSelectProps {
  availablePeriods: string[];
  selectedPeriods: string[];
  onChange: (periods: string[]) => void;
  className?: string;
}

export function PeriodMultiSelect({
  availablePeriods,
  selectedPeriods,
  onChange,
  className,
}: PeriodMultiSelectProps) {
  const [open, setOpen] = useState(false);

  if (availablePeriods.length === 0) return null;

  const isAllSelected = selectedPeriods.length === availablePeriods.length;

  const handleToggleAll = () => {
    if (isAllSelected) {
      // Keep the newest period selected when unchecking All so view doesn't become empty
      onChange([availablePeriods[0]]);
    } else {
      onChange([...availablePeriods]);
    }
  };

  const handleTogglePeriod = (period: string) => {
    const exists = selectedPeriods.includes(period);
    if (exists) {
      // Prevent deselecting the very last period
      if (selectedPeriods.length === 1) return;
      onChange(selectedPeriods.filter((p) => p !== period));
    } else {
      onChange([...selectedPeriods, period].sort().reverse());
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            'h-8 min-w-[160px] justify-between gap-2 bg-card px-3 text-xs font-normal border-muted-foreground/20',
            className
          )}
        >
          <span className="truncate">{formatSelectedPeriodsLabel(selectedPeriods, availablePeriods)}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[210px] p-1.5">
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleToggleAll}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs font-medium hover:bg-accent/50 transition-colors text-left"
          >
            <Checkbox checked={isAllSelected} className="pointer-events-none" />
            <span>All (Semua Bulan)</span>
          </button>
          <div className="my-1 h-px bg-border" />
          <div className="max-h-[240px] overflow-y-auto space-y-0.5">
            {availablePeriods.map((period) => {
              const checked = selectedPeriods.includes(period);
              return (
                <button
                  key={period}
                  type="button"
                  onClick={() => handleTogglePeriod(period)}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-accent/50 transition-colors text-left"
                >
                  <Checkbox checked={checked} className="pointer-events-none" />
                  <span>{formatPeriodLabel(period)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
