import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableDropdownProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allOption?: { value: string; label: string };
  placeholder?: string;
  searchPlaceholder?: string;
  variant?: 'toolbar' | 'form';
  mono?: boolean;
  allowCustomValue?: boolean;
  className?: string;
  menuAlign?: 'left' | 'right';
  menuPlacement?: 'bottom' | 'top';
}

export const SearchableDropdown: React.FC<SearchableDropdownProps> = ({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  allOption,
  placeholder = 'Pilih opsi...',
  searchPlaceholder = 'Cari...',
  variant = 'toolbar',
  mono = false,
  allowCustomValue = false,
  className = '',
  menuAlign = 'left',
  menuPlacement = 'bottom',
}) => {
  const generatedId = useId();
  const listboxId = `listbox-${generatedId}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const items: Array<{
      value: string;
      label: string;
      isAll?: boolean;
      isCustom?: boolean;
    }> = [];

    if (
      allOption &&
      (!normalizedQuery ||
        allOption.label.toLowerCase().includes(normalizedQuery) ||
        allOption.value.toLowerCase().includes(normalizedQuery))
    ) {
      items.push({
        value: allOption.value,
        label: allOption.label,
        isAll: true,
      });
    }

    for (const opt of options) {
      if (!normalizedQuery || opt.toLowerCase().includes(normalizedQuery)) {
        items.push({ value: opt, label: opt });
      }
    }

    const trimmedQuery = query.trim();
    if (
      allowCustomValue &&
      trimmedQuery &&
      !options.some((opt) => opt.toLowerCase() === trimmedQuery.toLowerCase()) &&
      (!allOption || allOption.value.toLowerCase() !== trimmedQuery.toLowerCase())
    ) {
      items.push({
        value: trimmedQuery,
        label: `Gunakan "${trimmedQuery}"`,
        isCustom: true,
      });
    }

    return items;
  }, [allOption, allowCustomValue, normalizedQuery, options, query]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery('');
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedLabel = useMemo(() => {
    if (allOption && value === allOption.value) {
      return allOption.label;
    }
    return value || placeholder;
  }, [allOption, placeholder, value]);

  const isPlaceholder = !value && !(allOption && value === allOption.value);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length,
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length === 0
          ? 0
          : (prev - 1 + filteredItems.length) % filteredItems.length,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = filteredItems[activeIndex] ?? filteredItems[0];
      if (chosen) {
        handleSelect(chosen.value);
      }
    }
  };

  const borderCls =
    variant === 'form'
      ? 'border-slate-300 text-slate-900'
      : 'border-slate-200 text-slate-700';

  return (
    <div ref={containerRef} className={`relative max-w-full ${className}`.trim()}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={() => {
          setOpen((prev) => {
            if (prev) setQuery('');
            return !prev;
          });
        }}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-white px-3 text-xs transition-colors hover:border-slate-300 focus:border-[#6E2B8B] focus:outline-none focus:ring-2 focus:ring-[#6E2B8B]/15 ${borderCls} ${
          open ? 'border-[#6E2B8B] ring-2 ring-[#6E2B8B]/15' : ''
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate text-left ${
            isPlaceholder
              ? 'text-slate-400'
              : mono
                ? 'font-mono font-medium text-slate-900'
                : 'font-medium text-slate-800'
          }`}
        >
          {selectedLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#6E2B8B]' : 'text-slate-400'
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-40 min-w-full w-max max-w-[min(320px,calc(100vw-2rem))] rounded-md border border-slate-200 bg-white shadow-lg ${
            menuPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${menuAlign === 'right' ? 'right-0' : 'left-0'}`}
        >
          <div className="border-b border-slate-100 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 w-full rounded border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#6E2B8B] focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Hapus pencarian dropdown"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-50"
          >
            {filteredItems.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-slate-400">
                Tidak ada hasil cocok
              </li>
            ) : (
              filteredItems.map((item, idx) => {
                const isSelected = value === item.value;
                const isHighlighted = idx === activeIndex;
                return (
                  <li
                    key={`${item.isAll ? 'all' : item.isCustom ? 'custom' : 'opt'}-${item.value}`}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(item.value)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#6E2B8B]/10 font-semibold text-[#6E2B8B]'
                          : isHighlighted
                            ? 'bg-slate-50 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`truncate ${
                          mono && !item.isAll && !item.isCustom
                            ? 'font-mono tracking-wide'
                            : ''
                        }`}
                      >
                        {item.label}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#6E2B8B]" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {options.length > 15 && (
            <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-400 tabular-nums">
              {filteredItems.filter((item) => !item.isAll && !item.isCustom).length}{' '}
              dari {options.length} opsi
            </div>
          )}
        </div>
      )}
    </div>
  );
};
