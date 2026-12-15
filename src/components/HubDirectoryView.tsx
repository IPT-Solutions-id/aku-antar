import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Download,
  MapPin,
  Search,
  Truck,
  X,
} from 'lucide-react';
import {
  ANTARAJA_HUB_DIRECTORY,
  type AntarajaHubRecord,
} from '../data/antarajaHubs';
import {
  computeHubDirectorySummary,
  filterHubDirectory,
  getDistinctHubFieldValues,
  isValidStagingCode,
} from '../utils/hubDirectoryLogic';
import { formatCsvCell } from '../utils/talentLogic';
import { SelectField } from './SelectField';

interface HubDirectoryViewProps {
  onOpenKurirAttendance?: (stagingCode: string) => void;
}

export function HubDirectoryView({
  onOpenKurirAttendance,
}: HubDirectoryViewProps) {
  const [search, setSearch] = useState('');
  const [wilayahFilter, setWilayahFilter] = useState('Semua');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [hubFilter, setHubFilter] = useState('Semua');
  const [onlyValidStaging, setOnlyValidStaging] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const summary = useMemo(
    () => computeHubDirectorySummary(ANTARAJA_HUB_DIRECTORY),
    [],
  );

  const distinct = useMemo(
    () => getDistinctHubFieldValues(ANTARAJA_HUB_DIRECTORY),
    [],
  );

  const filteredRows = useMemo(
    () =>
      filterHubDirectory(ANTARAJA_HUB_DIRECTORY, {
        search,
        wilayah: wilayahFilter,
        type: typeFilter,
        hub: hubFilter,
        onlyWithStagingCode: onlyValidStaging,
      }),
    [search, wilayahFilter, typeFilter, hubFilter, onlyValidStaging],
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    wilayahFilter !== 'Semua' ||
    typeFilter !== 'Semua' ||
    hubFilter !== 'Semua' ||
    onlyValidStaging;

  const handleReset = () => {
    setSearch('');
    setWilayahFilter('Semua');
    setTypeFilter('Semua');
    setHubFilter('Semua');
    setOnlyValidStaging(false);
  };

  const handleCopyAddress = async (row: AntarajaHubRecord) => {
    const text = `${row.stagingPoint}${isValidStagingCode(row.stagingCode) ? ` (${row.stagingCode})` : ''} — ${row.alamat}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(row.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === row.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'No',
      'Wilayah',
      'Type',
      'HUB',
      'Staging Point',
      'Staging Code',
      'Region',
      'Area',
      'Alamat',
    ];
    const lines = [
      headers.map(formatCsvCell).join(','),
      ...filteredRows.map((row) =>
        [
          String(row.no),
          row.wilayah,
          row.type,
          row.hub,
          row.stagingPoint,
          row.stagingCode,
          row.region,
          row.area,
          row.alamat,
        ]
          .map(formatCsvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'daftar-hub-staging-antaraja.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Total Titik Lokasi
            </span>
            <MapPin className="h-4 w-4 text-[#6E2B8B] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              data-testid="hub-dir-total-locations"
              className="text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {summary.totalLocations}
            </span>
            <span className="text-xs text-slate-500">Titik Nasional</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Staging Code Aktif
            </span>
            <Truck className="h-4 w-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              data-testid="hub-dir-total-staging"
              className="text-2xl font-bold font-mono text-emerald-700 tabular-nums"
            >
              {summary.totalStagingCodes}
            </span>
            <span className="text-xs text-slate-500">
              Tersedia di Absen Kurir
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              HUB Induk
            </span>
            <Building2 className="h-4 w-4 text-sky-600 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {summary.totalParentHubs}
            </span>
            <span className="text-xs text-slate-500">Kode HUB Utama</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Cakupan Wilayah
            </span>
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {summary.totalWilayah}
            </span>
            <span className="text-xs text-slate-500">Area Operasional</span>
          </div>
        </div>
      </div>

      {/* Wilayah Quick Filter Grid */}
      <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Cakupan Wilayah HUB &amp; Staging Point ANTARAJA
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih wilayah di bawah untuk menyaring daftar titik operasional
              secara cepat.
            </p>
          </div>
          {wilayahFilter !== 'Semua' && (
            <button
              type="button"
              onClick={() => setWilayahFilter('Semua')}
              className="text-xs font-semibold text-[#6E2B8B] hover:underline"
            >
              Tampilkan Semua Wilayah
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {summary.byWilayah.map((item) => {
            const active = wilayahFilter === item.wilayah;
            return (
              <button
                key={item.wilayah}
                type="button"
                onClick={() =>
                  setWilayahFilter((prev) =>
                    prev === item.wilayah ? 'Semua' : item.wilayah,
                  )
                }
                className={`rounded border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#6E2B8B] bg-[#6E2B8B]/5'
                    : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
                }`}
              >
                <p
                  className={`text-[11px] font-bold truncate ${
                    active ? 'text-[#6E2B8B]' : 'text-slate-800'
                  }`}
                >
                  {item.wilayah}
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                  {item.total} titik · {item.stagingCount} kode
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Toolbar & Master Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="border-b border-slate-200 p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Cari Staging Code, Staging Point, Area, atau Alamat"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Staging Code (KEMB0), Staging Point, Area, atau Alamat..."
                className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#6E2B8B] focus:outline-none focus:ring-2 focus:ring-[#6E2B8B]/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SelectField
                aria-label="Filter wilayah Hub"
                value={wilayahFilter}
                onChange={(e) => setWilayahFilter(e.target.value)}
                className="w-[155px]"
              >
                <option value="Semua">Semua Wilayah</option>
                {distinct.wilayahs.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </SelectField>

              <SelectField
                aria-label="Filter tipe lokasi Hub"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-[135px]"
              >
                <option value="Semua">Semua Type</option>
                {distinct.types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SelectField>

              <SelectField
                aria-label="Filter kode HUB induk"
                value={hubFilter}
                onChange={(e) => setHubFilter(e.target.value)}
                mono
                className="w-[130px]"
              >
                <option value="Semua">Semua HUB</option>
                {distinct.parentHubs.map((h) => (
                  <option key={h} value={h}>
                    HUB: {h}
                  </option>
                ))}
              </SelectField>

              <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 cursor-pointer select-none hover:border-slate-300">
                <input
                  type="checkbox"
                  checked={onlyValidStaging}
                  onChange={(e) => setOnlyValidStaging(e.target.checked)}
                  className="rounded border-slate-300 text-[#6E2B8B] focus:ring-[#6E2B8B]"
                />
                <span>Punya Staging Code</span>
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Menampilkan{' '}
              <strong className="font-mono text-slate-900">
                {filteredRows.length}
              </strong>{' '}
              dari{' '}
              <strong className="font-mono text-slate-900">
                {ANTARAJA_HUB_DIRECTORY.length}
              </strong>{' '}
              lokasi Hub &amp; Staging Point
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-2.5 w-10">No</th>
                <th className="py-2.5 px-2.5 w-28">Wilayah</th>
                <th className="py-2.5 px-2 w-16">Type</th>
                <th className="py-2.5 px-2 w-16">HUB</th>
                <th className="py-2.5 px-2.5 w-36">Staging Point</th>
                <th className="py-2.5 px-2.5 w-24">Staging Code</th>
                <th className="py-2.5 px-2.5 w-36">Area</th>
                <th className="py-2.5 px-2.5">Alamat</th>
                <th className="py-2.5 px-2.5 text-right w-40">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-10 px-4 text-center text-slate-500"
                  >
                    Tidak ada lokasi Hub atau Staging Point yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const validStaging = isValidStagingCode(row.stagingCode);
                  const isCopied = copiedId === row.id;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2.5 px-2.5 font-mono text-slate-500 tabular-nums">
                        {row.no}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-slate-800">
                        <span className="block">{row.wilayah}</span>
                        <span className="block text-[10px] font-normal text-slate-400 mt-0.5">
                          {row.region}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">
                        {row.type}
                      </td>
                      <td className="py-2.5 px-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {row.hub}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-slate-900">
                        {row.stagingPoint}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                        {validStaging ? (
                          <span className="font-bold text-[#6E2B8B]">
                            {row.stagingCode}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-700">
                        {row.area}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-600 leading-relaxed">
                        {row.alamat}
                      </td>
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyAddress(row)}
                            title="Salin Alamat Hub"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-700">
                                  Tersalin
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                          {validStaging && onOpenKurirAttendance && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenKurirAttendance(row.stagingCode)
                              }
                              title={`Buat atau lihat Absen Kurir ${row.stagingCode}`}
                              className="inline-flex items-center gap-1 rounded bg-[#6E2B8B]/10 px-2 py-1 text-[11px] font-semibold text-[#6E2B8B] hover:bg-[#6E2B8B] hover:text-white transition-colors"
                            >
                              <span>Absen Kurir</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
