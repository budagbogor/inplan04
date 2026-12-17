import { useState, useMemo } from 'react';
import { Filter, ArrowUpAZ, ArrowDownZA, Check, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ExcelFilterOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface ExcelColumnFilterProps {
  title: string;
  options?: ExcelFilterOption[];
  selectedValues?: string[] | null; // null = semua terpilih (tidak difilter)
  onChange?: (values: string[] | null) => void;
  sortDir?: 'asc' | 'desc' | null;
  onSort?: (dir: 'asc' | 'desc' | null) => void;
  numericSort?: boolean;
  align?: 'start' | 'center' | 'end';
  className?: string;
}

export function ExcelColumnFilter({
  title,
  options,
  selectedValues = null,
  onChange,
  sortDir = null,
  onSort,
  numericSort = false,
  align = 'start',
  className,
}: ExcelColumnFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredOptions = useMemo(() => {
    if (!options) return [];
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  const isFilterActive = selectedValues !== null;
  const isAllSelected =
    selectedValues === null ||
    (options ? selectedValues.length === options.length : true);

  const toggleSelectAll = () => {
    if (!onChange || !options) return;
    if (isAllSelected) {
      onChange([]);
    } else {
      onChange(null);
    }
  };

  const toggleValue = (val: string) => {
    if (!onChange || !options) return;
    const currentSet = new Set(
      selectedValues === null ? options.map((o) => o.value) : selectedValues
    );
    if (currentSet.has(val)) {
      currentSet.delete(val);
    } else {
      currentSet.add(val);
    }
    if (currentSet.size === options.length) {
      onChange(null);
    } else {
      onChange(Array.from(currentSet));
    }
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex items-center gap-1.5 rounded px-1.5 py-1 -mx-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors hover:bg-background/80 hover:text-foreground',
            (isFilterActive || sortDir) && 'text-accent bg-accent/10',
            className
          )}
        >
          <span>{title}</span>
          <Filter
            className={cn(
              'w-3 h-3 shrink-0',
              isFilterActive ? 'text-accent fill-accent/20' : 'opacity-50'
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-[min(18rem,calc(100vw-2rem))] p-0 shadow-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        {onSort && (
          <div className="p-1.5 border-b bg-muted/20 flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => {
                onSort(sortDir === 'asc' ? null : 'asc');
                setOpen(false);
              }}
              className={cn(
                'flex items-center justify-between w-full px-2.5 py-1.5 text-xs rounded-md hover:bg-muted transition-colors',
                sortDir === 'asc' && 'bg-accent/10 text-accent font-semibold'
              )}
            >
              <span className="flex items-center gap-2">
                <ArrowUpAZ className="w-3.5 h-3.5" />
                {numericSort ? 'Urutkan Terkecil → Terbesar' : 'Urutkan A → Z'}
              </span>
              {sortDir === 'asc' && <Check className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                onSort(sortDir === 'desc' ? null : 'desc');
                setOpen(false);
              }}
              className={cn(
                'flex items-center justify-between w-full px-2.5 py-1.5 text-xs rounded-md hover:bg-muted transition-colors',
                sortDir === 'desc' && 'bg-accent/10 text-accent font-semibold'
              )}
            >
              <span className="flex items-center gap-2">
                <ArrowDownZA className="w-3.5 h-3.5" />
                {numericSort ? 'Urutkan Terbesar → Terkecil' : 'Urutkan Z → A'}
              </span>
              {sortDir === 'desc' && <Check className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {options && onChange && (
          <>
            <div className="p-2 border-b space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari item dalam daftar..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 px-1 py-0.5 text-xs font-semibold cursor-pointer select-none">
                <Checkbox
                  checked={isAllSelected}
                  onCheckedChange={toggleSelectAll}
                />
                <span>(Pilih Semua)</span>
                <span className="ml-auto text-[10px] text-muted-foreground font-normal">
                  {selectedValues === null ? options.length : selectedValues.length}/{options.length}
                </span>
              </label>
            </div>

            <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
              {filteredOptions.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Tidak ada item yang cocok.
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const checked =
                    selectedValues === null || selectedValues.includes(opt.value);
                  return (
                    <label
                      key={opt.value}
                      className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-muted/60 cursor-pointer text-xs select-none"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleValue(opt.value)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-foreground truncate">
                          {opt.label}
                        </div>
                        {opt.sublabel && (
                          <div className="text-[10px] text-muted-foreground line-clamp-1">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="p-2 border-t bg-muted/10 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                disabled={!isFilterActive}
                onClick={() => onChange(null)}
              >
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => setOpen(false)}
              >
                Tutup
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
