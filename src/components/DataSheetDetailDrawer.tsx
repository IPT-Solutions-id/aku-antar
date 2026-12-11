import {
  AlertTriangle,
  ExternalLink,
  MessageCircle,
  X,
} from 'lucide-react';
import type { ParsedSheetData, ParsedSheetRow } from '../types/sheet';
import { maskSheetCellValue } from '../utils/sheetLogic';
import { buildWhatsAppUrl } from '../utils/talentLogic';

interface DataSheetDetailDrawerProps {
  sheet: ParsedSheetData | null;
  row: ParsedSheetRow | null;
  showFullSensitive: boolean;
  onClose: () => void;
}

export function DataSheetDetailDrawer({
  sheet,
  row,
  showFullSensitive,
  onClose,
}: DataSheetDetailDrawerProps) {
  if (!sheet || !row) {
    return null;
  }

  const titleColumn =
    sheet.columns.find((c) =>
      ['nama lengkap', 'nama karyawan', 'nama kandidat', 'nama', 'wilayah operasional', 'region'].includes(
        c.label.toLowerCase(),
      ),
    ) || sheet.columns[1] || sheet.columns[0];

  const displayTitle =
    (titleColumn ? row.cells[titleColumn.index] : '') ||
    `Baris #${row.rowNumber}`;

  const docEntries = sheet.columns
    .map((col, idx) => ({ col, val: (row.cells[idx] || '').trim() }))
    .filter(
      ({ col, val }) =>
        val.length > 0 &&
        (col.kind === 'url' || /^https?:\/\//i.test(val)),
    );

  const regularEntries = sheet.columns
    .map((col, idx) => ({ col, val: (row.cells[idx] || '').trim() }))
    .filter(
      ({ col, val }) =>
        val.length > 0 &&
        col.kind !== 'url' &&
        !/^https?:\/\//i.test(val),
    );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail baris ${displayTitle}`}
    >
      <div
        className="fixed inset-0 bg-slate-900/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white border-l border-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 truncate">
              {sheet.meta.label} · Baris #{row.rowNumber}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 truncate">
              {displayTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail baris"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {row.anomalyLabels.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>Catatan Pemeriksaan Data</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                {row.anomalyLabels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>
          )}

          {docEntries.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 border-b border-slate-100 pb-1.5">
                Tautan Dokumen & Foto
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {docEntries.map(({ col, val }) => (
                  <a
                    key={col.key}
                    href={val}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#6E2B8B] transition-colors"
                  >
                    <span className="truncate">{col.label}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 border-b border-slate-100 pb-1.5">
              Rincian Lengkap ({regularEntries.length} kolom terisi)
            </h3>
            <dl className="divide-y divide-slate-100 text-xs">
              {regularEntries.map(({ col, val }) => {
                const canMask =
                  col.sensitive && col.kind !== 'nik' && col.kind !== 'phone';
                const shownVal =
                  canMask && !showFullSensitive
                    ? maskSheetCellValue(val, col.kind)
                    : val;
                const waUrl =
                  col.kind === 'phone' ? buildWhatsAppUrl(val) : null;

                return (
                  <div
                    key={col.key}
                    className="py-2.5 flex items-start justify-between gap-4"
                  >
                    <dt className="text-slate-500 shrink-0 max-w-[44%]">
                      {col.label}
                    </dt>
                    <dd className="text-right font-medium text-slate-900 break-words min-w-0">
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        <span
                          className={
                            col.kind === 'nik' ||
                            col.kind === 'rekening' ||
                            col.kind === 'phone' ||
                            col.kind === 'numeric' ||
                            col.kind === 'date'
                              ? 'font-mono tabular-nums'
                              : ''
                          }
                        >
                          {shownVal}
                        </span>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-[3px] border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3 w-3 text-emerald-600" />
                            <span>WA</span>
                          </a>
                        )}
                      </div>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-5 py-3.5 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
