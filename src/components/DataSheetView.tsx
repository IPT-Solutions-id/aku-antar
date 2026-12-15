import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  ParsedSheetData,
  ParsedSheetRow,
  SheetColumnDef,
  SheetTabMeta,
} from '../types/sheet';
import {
  extractSheetColumnOptions,
  filterSheetRows,
  generateParsedSheetCsv,
  maskSheetCellValue,
} from '../utils/sheetLogic';
import { buildWhatsAppUrl } from '../utils/talentLogic';
import { DataSheetDetailDrawer } from './DataSheetDetailDrawer';
import { SearchableDropdown } from './SearchableDropdown';
import { SelectField } from './SelectField';

interface DataSheetViewProps {
  tabs: SheetTabMeta[];
  activeSheetName: string | null;
  spreadsheetUrl: string;
  sheetData: ParsedSheetData | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  onSelectSheet: (sheetName: string) => void;
  onSyncSheets: () => void;
  onRetry: () => void;
  onShowToast: (message: string) => void;
}

export function DataSheetView({
  tabs,
  activeSheetName,
  spreadsheetUrl,
  sheetData,
  loading,
  syncing,
  error,
  onSelectSheet,
  onSyncSheets,
  onRetry,
  onShowToast,
}: DataSheetViewProps) {
  const [search, setSearch] = useState('');
  const [primaryFilter, setPrimaryFilter] = useState('Semua');
  const [secondaryFilter, setSecondaryFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [qualityFilter, setQualityFilter] = useState<'Semua' | 'Valid' | 'Perlu Cek'>('Semua');
  const [showFullSensitive, setShowFullSensitive] = useState(true);
  const [showAllColumns, setShowAllColumns] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedRow, setSelectedRow] = useState<ParsedSheetRow | null>(null);

  // Reset filters & page when switching sheet tab
  useEffect(() => {
    setSearch('');
    setPrimaryFilter('Semua');
    setSecondaryFilter('Semua');
    setStatusFilter('Semua');
    setQualityFilter('Semua');
    setShowAllColumns(false);
    setPage(1);
    setSelectedRow(null);
  }, [activeSheetName]);

  const primaryFilterOptions = useMemo(() => {
    if (!sheetData?.filterColumnKey) return [];
    return extractSheetColumnOptions(sheetData.rows, sheetData.filterColumnKey);
  }, [sheetData]);

  const secondaryFilterOptions = useMemo(() => {
    if (!sheetData?.secondaryFilterColumnKey) return [];
    return extractSheetColumnOptions(
      sheetData.rows,
      sheetData.secondaryFilterColumnKey,
    );
  }, [sheetData]);

  const statusFilterOptions = useMemo(() => {
    if (!sheetData?.statusColumnKey) return [];
    return extractSheetColumnOptions(
      sheetData.rows,
      sheetData.statusColumnKey,
      true,
    );
  }, [sheetData]);

  const filteredRows = useMemo(() => {
    if (!sheetData) return [];
    return filterSheetRows(sheetData.rows, {
      search,
      primaryFilterKey: sheetData.filterColumnKey,
      primaryFilterValue: primaryFilter,
      secondaryFilterKey: sheetData.secondaryFilterColumnKey,
      secondaryFilterValue: secondaryFilter,
      statusFilterKey: sheetData.statusColumnKey,
      statusFilterValue: statusFilter,
      qualityFilter,
    });
  }, [
    sheetData,
    search,
    primaryFilter,
    secondaryFilter,
    statusFilter,
    qualityFilter,
  ]);

  // Reset to page 1 when filter changes
  useEffect(() => {
    setPage(1);
  }, [search, primaryFilter, secondaryFilter, statusFilter, qualityFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const visibleColumns: SheetColumnDef[] = useMemo(() => {
    if (!sheetData) return [];
    if (showAllColumns || sheetData.columns.length <= 10) {
      return sheetData.columns;
    }
    return sheetData.primaryColumnIndices
      .map((idx) => sheetData.columns[idx])
      .filter(Boolean);
  }, [sheetData, showAllColumns]);

  const hasSensitiveColumns = useMemo(
    () => Boolean(sheetData?.columns.some((c) => c.sensitive)),
    [sheetData],
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    primaryFilter !== 'Semua' ||
    secondaryFilter !== 'Semua' ||
    statusFilter !== 'Semua' ||
    qualityFilter !== 'Semua';

  const handleResetFilters = () => {
    setSearch('');
    setPrimaryFilter('Semua');
    setSecondaryFilter('Semua');
    setStatusFilter('Semua');
    setQualityFilter('Semua');
  };

  const handleExportCsv = () => {
    if (!sheetData) return;
    const csv = generateParsedSheetCsv(sheetData, filteredRows);
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = sheetData.meta.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.setAttribute('download', `sheet-${slug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onShowToast(
      `Berhasil mengekspor ${filteredRows.length} baris dari sheet ${sheetData.meta.label}.`,
    );
  };

  const formatSyncedTime = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const renderCellContent = (col: SheetColumnDef, rawVal: string, row: ParsedSheetRow) => {
    const val = rawVal.trim();
    if (!val) {
      return <span className="text-slate-300">-</span>;
    }

    if (col.kind === 'url' || /^https?:\/\//i.test(val)) {
      return (
        <a
          href={val}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-[3px] border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-[#6E2B8B] whitespace-nowrap"
        >
          <span>Buka Link</span>
          <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
        </a>
      );
    }

    const canMaskCell =
      col.sensitive && col.kind !== 'nik' && col.kind !== 'phone';
    const displayVal =
      canMaskCell && !showFullSensitive
        ? maskSheetCellValue(val, col.kind)
        : val;

    if (col.kind === 'phone') {
      const waUrl = buildWhatsAppUrl(val);
      return (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-mono text-slate-700 tabular-nums">
            {displayVal}
          </span>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Chat WhatsApp (${val})`}
              className="inline-flex items-center gap-0.5 rounded-[3px] border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-2.5 w-2.5 text-emerald-600" />
              <span>WA</span>
            </a>
          )}
        </div>
      );
    }

    if (col.kind === 'status') {
      const upper = val.toUpperCase();
      const tone =
        upper.includes('ON BOARD') || upper === 'AKTIF' || upper === 'AMAN'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : upper.includes('PENDING') || upper.includes('WARNING')
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : 'border-slate-200 bg-slate-100 text-slate-700';

      return (
        <span
          className={`inline-block rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${tone}`}
        >
          {val}
        </span>
      );
    }

    if (col.kind === 'nik' || col.kind === 'rekening') {
      const hasNikIssue =
        col.kind === 'nik' &&
        (row.anomalies.includes('nik_sci') ||
          row.anomalies.includes('nik_invalid') ||
          row.anomalies.includes('duplicate_nik'));
      return (
        <span
          className={`font-mono tabular-nums whitespace-nowrap ${
            hasNikIssue ? 'text-amber-700 font-semibold' : 'text-slate-700'
          }`}
        >
          {displayVal}
        </span>
      );
    }

    if (col.kind === 'numeric' || col.kind === 'date') {
      return (
        <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap">
          {displayVal}
        </span>
      );
    }

    return (
      <span className="text-slate-800 line-clamp-2" title={val}>
        {displayVal}
      </span>
    );
  };

  if (loading && !sheetData) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-5 w-56 rounded bg-slate-100 animate-pulse" />
          <div className="h-3.5 w-80 rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-10 w-full rounded bg-slate-100 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error && !sheetData) {
    return (
      <div className="rounded-md border border-red-200 bg-white p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-900">
          Gagal Memuat Data Sheet
        </p>
        <p className="text-xs text-slate-600 max-w-md mx-auto">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded bg-[#6E2B8B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B2174]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Coba Muat Ulang</span>
        </button>
      </div>
    );
  }

  if (!sheetData) {
    return (
      <div className="rounded-md border border-slate-200 bg-white p-10 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-900">
          Pilih Sub-Menu Sheet di Sidebar
        </p>
        <p className="text-xs text-slate-500">
          Pilih salah satu tab di bawah menu Data Sheet untuk menampilkan datanya.
        </p>
      </div>
    );
  }

  const startRowDisplay =
    filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRowDisplay = Math.min(safePage * pageSize, filteredRows.length);

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <section className="rounded-md border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              {sheetData.meta.label}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{sheetData.meta.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {sheetData.meta.rowCount.toLocaleString('id-ID')} baris
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {sheetData.meta.colCount} kolom
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sinkron: {formatSyncedTime(sheetData.syncedAt)} (
                {sheetData.source === 'google-sheet'
                  ? 'Google Sheet Live'
                  : sheetData.source === 'cache'
                    ? 'Cache Lokal'
                    : 'Salinan CSV'}
                )
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tabs.length > 0 && (
              <SelectField
                aria-label="Pilih sub-menu sheet"
                value={activeSheetName || sheetData.meta.name}
                onChange={(e) => onSelectSheet(e.target.value)}
                className="w-[215px]"
                selectClassName="font-medium"
              >
                {tabs.map((tab) => (
                  <option key={tab.name} value={tab.name}>
                    {tab.label} ({tab.rowCount})
                  </option>
                ))}
              </SelectField>
            )}

            {hasSensitiveColumns && (
              <button
                type="button"
                onClick={() => setShowFullSensitive((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {showFullSensitive ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                    <span>Samarkan Rekening</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 text-slate-500" />
                    <span>Tampilkan Rekening</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>

            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
              <span>Buka Sheet</span>
            </a>

            <button
              type="button"
              disabled={syncing}
              onClick={onSyncSheets}
              className="inline-flex items-center gap-1.5 rounded bg-[#6E2B8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5B2174] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
              <span>{syncing ? 'Menyinkronkan...' : 'Sync Sheet'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Extracted Pre-Header KPI Cards or Recruitment Summary */}
      {(sheetData.kpis.length > 0 || sheetData.meta.isRecruitment) && (
        <section
          className={`grid gap-3 ${
            sheetData.kpis.length === 1
              ? 'grid-cols-1'
              : sheetData.kpis.length === 2
                ? 'grid-cols-2'
                : sheetData.kpis.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {sheetData.kpis.length > 0 ? (
            sheetData.kpis.slice(0, 4).map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-md border border-slate-200 bg-white p-3.5"
              >
                <p className="text-[11px] font-medium text-slate-500 truncate">
                  {kpi.label}
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums truncate">
                  {kpi.value}
                </p>
              </div>
            ))
          ) : (
            <>
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Pelamar
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {sheetData.meta.rowCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Data Valid
                </p>
                <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                  {(
                    sheetData.meta.rowCount - sheetData.meta.issueCount
                  ).toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Perlu Cek (E+15 / Duplikat)
                </p>
                <p className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                  {sheetData.meta.issueCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Sebaran HUB
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {primaryFilterOptions.length.toLocaleString('id-ID')}
                </p>
              </div>
            </>
          )}
        </section>
      )}

      {/* Search & Filter Controls */}
      <section className="rounded-md border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Cari di ${sheetData.meta.label}...`}
              aria-label={`Cari data di sheet ${sheetData.meta.label}`}
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#6E2B8B] focus:outline-none focus:ring-2 focus:ring-[#6E2B8B]/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sheetData.filterColumnKey &&
              primaryFilterOptions.length > 1 &&
              (primaryFilterOptions.length > 12 ? (
                <SearchableDropdown
                  ariaLabel={`Filter ${sheetData.filterColumnKey}`}
                  value={primaryFilter}
                  onChange={setPrimaryFilter}
                  options={primaryFilterOptions}
                  allOption={{
                    value: 'Semua',
                    label: `Semua ${sheetData.filterColumnKey}`,
                  }}
                  searchPlaceholder={`Cari ${sheetData.filterColumnKey}...`}
                  className="w-[195px]"
                />
              ) : (
                <SelectField
                  aria-label={`Filter ${sheetData.filterColumnKey}`}
                  value={primaryFilter}
                  onChange={(e) => setPrimaryFilter(e.target.value)}
                  className="max-w-[195px]"
                >
                  <option value="Semua">
                    Semua {sheetData.filterColumnKey}
                  </option>
                  {primaryFilterOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </SelectField>
              ))}

            {sheetData.secondaryFilterColumnKey &&
              secondaryFilterOptions.length > 1 &&
              (secondaryFilterOptions.length > 12 ? (
                <SearchableDropdown
                  ariaLabel={`Filter ${sheetData.secondaryFilterColumnKey}`}
                  value={secondaryFilter}
                  onChange={setSecondaryFilter}
                  options={secondaryFilterOptions}
                  allOption={{
                    value: 'Semua',
                    label: `Semua ${sheetData.secondaryFilterColumnKey}`,
                  }}
                  searchPlaceholder={`Cari ${sheetData.secondaryFilterColumnKey}...`}
                  className="w-[185px]"
                />
              ) : (
                <SelectField
                  aria-label={`Filter ${sheetData.secondaryFilterColumnKey}`}
                  value={secondaryFilter}
                  onChange={(e) => setSecondaryFilter(e.target.value)}
                  className="max-w-[185px]"
                >
                  <option value="Semua">
                    Semua {sheetData.secondaryFilterColumnKey}
                  </option>
                  {secondaryFilterOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </SelectField>
              ))}

            {sheetData.statusColumnKey && statusFilterOptions.length > 1 && (
              <SelectField
                aria-label="Filter Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="max-w-[165px]"
              >
                <option value="Semua">Semua Status</option>
                {statusFilterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </SelectField>
            )}

            {(sheetData.meta.issueCount > 0 || sheetData.meta.isRecruitment) && (
              <SelectField
                aria-label="Filter Kualitas Data"
                value={qualityFilter}
                onChange={(e) =>
                  setQualityFilter(
                    e.target.value as 'Semua' | 'Valid' | 'Perlu Cek',
                  )
                }
                className="max-w-[175px]"
              >
                <option value="Semua">Semua Kualitas Data</option>
                <option value="Valid">Data Valid</option>
                <option value="Perlu Cek">
                  Perlu Cek ({sheetData.meta.issueCount})
                </option>
              </SelectField>
            )}

            {sheetData.columns.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllColumns((prev) => !prev)}
                className={`h-9 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  showAllColumns
                    ? 'border-[#6E2B8B] bg-[#6E2B8B]/10 text-[#6E2B8B]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showAllColumns
                  ? `Ringkas (${sheetData.primaryColumnIndices.length} Kolom)`
                  : `Semua Kolom (${sheetData.columns.length})`}
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Data Table */}
      <section className="rounded-md border border-slate-200 bg-white overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              Tidak ada baris data yang cocok
            </p>
            <p className="text-xs text-slate-500">
              Ubah kata kunci pencarian atau reset filter untuk melihat seluruh data di sheet ini.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="max-h-[580px] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-20 bg-slate-50">
                  <tr className="bg-slate-50 text-[11px] font-semibold text-slate-500 tracking-wide shadow-[inset_0_-1px_0_#e2e8f0]">
                    <th className="sticky top-0 left-0 z-20 bg-slate-50 py-2.5 pl-4 pr-2.5 border-r border-slate-200/80 shadow-[inset_0_-1px_0_#e2e8f0] w-12 tabular-nums">
                      #
                    </th>
                    {visibleColumns.map((col, idx) => (
                      <th
                        key={col.key}
                        className={`sticky top-0 z-10 bg-slate-50 py-2.5 px-2.5 whitespace-nowrap shadow-[inset_0_-1px_0_#e2e8f0] ${
                          col.kind === 'numeric' ? 'text-right' : ''
                        } ${idx === 0 ? 'min-w-[115px]' : ''}`}
                      >
                        {col.label}
                      </th>
                    ))}
                    {sheetData.meta.issueCount > 0 && (
                      <th className="sticky top-0 z-10 bg-slate-50 py-2.5 px-2.5 whitespace-nowrap shadow-[inset_0_-1px_0_#e2e8f0]">
                        Catatan
                      </th>
                    )}
                    <th className="sticky top-0 z-10 bg-slate-50 py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap shadow-[inset_0_-1px_0_#e2e8f0]">
                      Detail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {paginatedRows.map((row, rowIdx) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRow(row)}
                      className="group hover:bg-slate-50/80 transition-colors cursor-pointer align-top"
                    >
                      <td
                        title={`Baris spreadsheet #${row.rowNumber}`}
                        className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 py-2.5 pl-4 pr-2.5 border-r border-slate-100 font-mono text-[11px] text-slate-400 tabular-nums"
                      >
                        {(safePage - 1) * pageSize + rowIdx + 1}
                      </td>
                      {visibleColumns.map((col) => (
                        <td
                          key={col.key}
                          className={`py-2.5 px-2.5 max-w-[240px] ${
                            col.kind === 'numeric' ? 'text-right' : ''
                          }`}
                        >
                          {renderCellContent(
                            col,
                            row.cells[col.index] || '',
                            row,
                          )}
                        </td>
                      ))}
                      {sheetData.meta.issueCount > 0 && (
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          {row.anomalyLabels.length > 0 ? (
                            <span
                              title={row.anomalyLabels.join(', ')}
                              className="inline-flex items-center gap-1 rounded-[3px] border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                            >
                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                              <span>{row.anomalyLabels[0]}</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Valid
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRow(row);
                          }}
                          aria-label={`Lihat detail baris ${row.rowNumber}`}
                          className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#6E2B8B]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2.5">
                <span className="tabular-nums">
                  Menampilkan {startRowDisplay}–{endRowDisplay} dari{' '}
                  {filteredRows.length.toLocaleString('id-ID')} baris
                </span>
                <SelectField
                  size="sm"
                  aria-label="Jumlah baris per halaman"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="w-[95px]"
                >
                  <option value={25}>25 / hal</option>
                  <option value={50}>50 / hal</option>
                  <option value={100}>100 / hal</option>
                </SelectField>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <span className="px-2 font-mono text-xs text-slate-700 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <DataSheetDetailDrawer
        sheet={sheetData}
        row={selectedRow}
        showFullSensitive={showFullSensitive}
        onClose={() => setSelectedRow(null)}
      />
    </div>
  );
}
