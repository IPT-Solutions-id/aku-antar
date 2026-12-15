import * as XLSX from 'xlsx';
import type {
  ParsedSheetData,
  ParsedSheetRow,
  SheetCategory,
  SheetColumnDef,
  SheetColumnKind,
  SheetKpiItem,
  SheetRowAnomaly,
  SheetTabMeta,
} from '../types/sheet.js';
import { formatCsvCell } from './talentLogic.js';

export const SPREADSHEET_ID = '1cU12XOXJWwZDhB595_M3pqmPMh0O3006WwmeOU6fNxE';
export const SPREADSHEET_EDIT_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit?usp=drivesdk`;
export const SPREADSHEET_EXPORT_XLSX_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=xlsx`;

const EXCLUDED_SHEET_NAMES = new Set([
  'form responses 2',
  'form responses 8',
  'sheet5',
  'sheet17',
]);

const RECRUITMENT_SHEET_NAMES = new Set([
  'jabodetabek',
  'jatim dan jateng',
  'kalimantan',
  'sumatera',
  'ibt',
  'bali',
]);

const HEADER_LABEL_FIXES: Record<string, string> = {
  'penampatan hub': 'Penempatan HUB',
  'tangga berakhir stnk': 'Tanggal Berakhir STNK',
  'nomor alternatif lainya': 'Nomor Alternatif Lainnya',
  'apakah anda ada pengalaman sebagai kurir paket ?': 'Pengalaman Kurir',
  'apakah sebelumnya sudah pernah bergabung di anteraja?': 'Pernah di ANTERAJA',
  'mendapatkan informasi lowongan dari mana ?': 'Sumber Info Lowongan',
  'status hubungan dengan kontak darurat': 'Hubungan Kontak Darurat',
  'nomor telepon kontak darurat': 'No. Telp Kontak Darurat',
  'upload foto stnk tampak depan': 'Foto STNK Depan',
  'upload foto stnk tampak belakang': 'Foto STNK Belakang',
  'upload foto ktp': 'Foto KTP',
  'upload foto sim': 'Foto SIM',
};

const HEADER_KEYWORDS = [
  'timestamp',
  'tanggal',
  'date',
  'nik',
  'ktp',
  'nama',
  'email',
  'no hp',
  'no telp',
  'whatsapp',
  'region',
  'regional',
  'hub',
  'penempatan',
  'penampatan',
  'bank',
  'rekening',
  'posisi',
  'position',
  'allocation',
  'alokasi',
  'absensi',
  'vendor',
  'status',
  'keterangan',
  'daerah',
  'recruitment',
];

export function getSheetCategory(sheetName: string): SheetCategory {
  const lower = sheetName.trim().toLowerCase();
  if (RECRUITMENT_SHEET_NAMES.has(lower)) {
    return 'Pelamar Regional';
  }
  if (lower.includes('gaji') || lower === 'sheet17') {
    return 'Gaji & Invoice';
  }
  if (
    lower.includes('dashboard') ||
    lower.includes('ringkasan') ||
    lower.includes('report') ||
    lower.includes('recap') ||
    lower.includes('monitoring') ||
    lower === 'sheet9'
  ) {
    return 'Laporan & Rekap';
  }
  return 'Operasional & Talent Pool';
}

export function formatSheetLabel(sheetName: string): string {
  return sheetName.trim().replace(/\s+/g, ' ');
}

export function normalizeHeaderLabel(rawHeader: string, colIdx: number): string {
  const clean = rawHeader.trim().replace(/\s+/g, ' ');
  if (!clean) {
    return `Kolom ${colIdx + 1}`;
  }
  if (colIdx === 0 && clean.toLowerCase() === 'n') {
    return 'Timestamp';
  }
  const fixed = HEADER_LABEL_FIXES[clean.toLowerCase()];
  return fixed ?? clean;
}

export function detectColumnKind(label: string, sampleValues: string[]): SheetColumnKind {
  const lower = label.toLowerCase();

  if (lower.includes('nik') || lower === 'no ktp' || lower === 'nomor ktp') {
    return 'nik';
  }
  if (
    lower.includes('rekening') ||
    lower.includes('no rek') ||
    lower === 'no rekening'
  ) {
    return lower.includes('nama') || lower.includes('pemilik') ? 'text' : 'rekening';
  }
  if (lower === 'bank' || lower.includes('nama bank') || lower.includes('jenis bank')) {
    return 'bank';
  }
  if (
    lower.includes('whatsapp') ||
    lower.includes('no hp') ||
    lower.includes('no telp') ||
    lower.includes('telepon') ||
    lower.includes('nomor wa') ||
    lower.includes('nomor alternatif')
  ) {
    return 'phone';
  }
  if (
    lower.includes('upload') ||
    lower.includes('foto') ||
    sampleValues.some((v) => /^https?:\/\//i.test(v))
  ) {
    return 'url';
  }
  if (lower === 'keterangan' || lower === 'status') {
    return 'status';
  }
  if (lower.includes('hub') || lower.includes('penempatan') || lower === 'location') {
    return 'hub';
  }
  if (
    lower.includes('timestamp') ||
    lower.includes('tanggal') ||
    lower === 'date'
  ) {
    return 'date';
  }
  if (
    lower === 'no' ||
    lower === 'usia' ||
    lower.includes('total') ||
    lower.includes('jumlah') ||
    lower.includes('alokasi') ||
    lower.includes('allocation') ||
    lower.includes('absensi') ||
    lower.includes('paid') ||
    lower.includes('gap') ||
    lower.includes('selisih') ||
    lower.includes('fulfillment') ||
    lower.includes('salary') ||
    lower.includes('take home') ||
    lower.includes('manfee') ||
    lower.includes('ppn') ||
    lower.includes('invoice') ||
    lower.includes('rate') ||
    lower.includes('pickup') ||
    lower.includes('delivery') ||
    lower.includes('kode pos')
  ) {
    return 'numeric';
  }
  return 'text';
}

export function isSensitiveColumn(label: string, kind: SheetColumnKind): boolean {
  if (kind === 'rekening') {
    return true;
  }
  const lower = label.toLowerCase();
  return lower.includes('npwp') || lower.includes('nomor sim');
}

export function maskSheetCellValue(value: string, kind: SheetColumnKind): string {
  const clean = value.trim();
  if (!clean) return clean;
  if (kind === 'nik' || kind === 'rekening' || kind === 'phone') {
    if (clean.length <= 4) return clean;
    const maskedLen = Math.min(clean.length - 4, 8);
    return `${'•'.repeat(maskedLen)}${clean.slice(-4)}`;
  }
  if (clean.length <= 4) return clean;
  return `${'•'.repeat(Math.min(clean.length - 4, 6))}${clean.slice(-4)}`;
}

function scoreHeaderRow(row: string[]): number {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length < 3) return -1;

  const uniqueCount = new Set(nonEmpty.map((c) => c.toLowerCase())).size;
  let score = nonEmpty.length * 2 + uniqueCount;

  for (const cell of nonEmpty) {
    const lower = cell.toLowerCase();
    if (/^https?:\/\//i.test(cell)) score -= 8;
    if (/^\d{6,}$/.test(cell)) score -= 6;
    if (/e\+\d+$/i.test(cell)) score -= 6;
    if (HEADER_KEYWORDS.some((kw) => lower === kw || lower.includes(kw))) {
      score += 5;
    }
    if (lower === 'asd') {
      score -= 10;
    }
  }

  return score;
}

function detectHeaderRowIndex(rows: string[][]): number {
  const scanLimit = Math.min(rows.length, 15);
  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < scanLimit; i++) {
    const score = scoreHeaderRow(rows[i] || []);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore > 0 ? bestIdx : 0;
}

function extractPreHeaderKpis(rows: string[][], headerIdx: number): SheetKpiItem[] {
  if (headerIdx < 2) return [];
  const kpis: SheetKpiItem[] = [];
  const seenLabels = new Set<string>();

  for (let r = 0; r < headerIdx - 1; r++) {
    const labelRow = rows[r] || [];
    const valueRow = rows[r + 1] || [];
    const maxCols = Math.max(labelRow.length, valueRow.length);

    for (let c = 0; c < maxCols; c++) {
      const label = (labelRow[c] || '').trim();
      const val = (valueRow[c] || '').trim();
      if (!label || !val) continue;
      if (label.length > 45 || val.length > 45) continue;
      const looksLikeMetric =
        /\d/.test(val) && !/^https?:\/\//i.test(val) && !/^total\s+/i.test(val);
      const looksLikeLabel =
        !/^\d+$/.test(label) && /[a-zA-Z]/.test(label) && label === label.toUpperCase();
      if (looksLikeMetric && looksLikeLabel && !seenLabels.has(label)) {
        seenLabels.add(label);
        kpis.push({ label, value: val });
      }
    }
  }

  return kpis.slice(0, 6);
}

function isRowRepeatedHeader(row: string[], headerCells: string[]): boolean {
  let matches = 0;
  let comparable = 0;
  for (let i = 0; i < Math.min(row.length, headerCells.length); i++) {
    const h = headerCells[i].trim().toLowerCase();
    const v = row[i].trim().toLowerCase();
    if (!h) continue;
    comparable++;
    if (h === v) matches++;
  }
  return comparable >= 3 && matches >= Math.ceil(comparable * 0.6);
}

function choosePrimaryColumnIndices(
  columns: SheetColumnDef[],
  isRecruitment: boolean,
): number[] {
  if (columns.length <= 10) {
    return columns.map((_, idx) => idx);
  }

  if (isRecruitment) {
    const priorityMatchers: ((col: SheetColumnDef) => boolean)[] = [
      (c) => c.label.toLowerCase().includes('timestamp'),
      (c) => c.label.toLowerCase().includes('nama lengkap'),
      (c) => c.label.toLowerCase() === 'nik ktp' || c.kind === 'nik',
      (c) => c.label.toLowerCase().includes('whatsapp'),
      (c) => c.label.toLowerCase().includes('penempatan hub'),
      (c) => c.label.toLowerCase().includes('referensi recruitment'),
      (c) => c.label.toLowerCase() === 'keterangan',
    ];

    const picked: number[] = [];
    for (const match of priorityMatchers) {
      const idx = columns.findIndex((c, i) => !picked.includes(i) && match(c));
      if (idx !== -1) picked.push(idx);
    }

    if (picked.length >= 5) {
      return picked;
    }
  }

  return columns.slice(0, 7).map((_, idx) => idx);
}

function findColumnKey(
  columns: SheetColumnDef[],
  candidates: string[],
): string | null {
  for (const cand of candidates) {
    const found = columns.find(
      (c) =>
        c.label.toLowerCase() === cand.toLowerCase() ||
        c.rawHeader.toLowerCase() === cand.toLowerCase(),
    );
    if (found) return found.key;
  }
  return null;
}

function detectRowAnomalies(
  record: Record<string, string>,
  nikKey: string | null,
  nameKey: string | null,
  rekKey: string | null,
  rekOwnerKey: string | null,
  nikCounts: Map<string, number>,
): { anomalies: SheetRowAnomaly[]; anomalyLabels: string[] } {
  const anomalies: SheetRowAnomaly[] = [];
  const anomalyLabels: string[] = [];

  const nik = nikKey ? (record[nikKey] || '').trim() : '';
  const nama = nameKey ? (record[nameKey] || '').trim() : '';
  const rek = rekKey ? (record[rekKey] || '').trim() : '';
  const rekOwner = rekOwnerKey ? (record[rekOwnerKey] || '').trim() : '';

  if (
    nameKey &&
    (!nama ||
      /^(test|ya|iya|ok)$/i.test(nama) ||
      /@/.test(nama) ||
      /^\d{6,}$/.test(nama))
  ) {
    anomalies.push('dummy_row');
    anomalyLabels.push('Nama Tidak Valid / Dummy');
  }

  if (nik) {
    if (/e\+\d+/i.test(nik)) {
      anomalies.push('nik_sci');
      anomalyLabels.push('NIK Format E+15 (Terpotong)');
    } else if (!/^\d{16}$/.test(nik)) {
      anomalies.push('nik_invalid');
      anomalyLabels.push('NIK Bukan 16 Digit');
    } else if ((nikCounts.get(nik) || 0) > 1) {
      anomalies.push('duplicate_nik');
      anomalyLabels.push('NIK Duplikat');
    }
  }

  if (rek && rekOwner && !/\d/.test(rek) && /\d{5,}/.test(rekOwner)) {
    anomalies.push('swapped_rekening');
    anomalyLabels.push('Rekening & Pemilik Tertukar');
  }

  return { anomalies, anomalyLabels };
}

export function shouldIncludeSheet(
  sheetName: string,
  rawRows: string[][],
): boolean {
  const lower = sheetName.trim().toLowerCase();
  if (EXCLUDED_SHEET_NAMES.has(lower)) {
    return false;
  }

  const nonEmptyRows = rawRows.filter((r) =>
    r.some((c) => String(c ?? '').trim() !== ''),
  );
  if (nonEmptyRows.length < 2) {
    return false;
  }

  const headerIdx = detectHeaderRowIndex(rawRows);
  const headerRow = rawRows[headerIdx] || [];
  const validHeaderCount = headerRow
    .map((h) => h.trim())
    .filter((h) => h.length > 0 && h.toLowerCase() !== 'asd').length;

  if (validHeaderCount < 2) {
    return false;
  }

  const dataAfterHeader = rawRows
    .slice(headerIdx + 1)
    .filter((r) => r.some((c) => String(c ?? '').trim() !== ''));

  return dataAfterHeader.length > 0;
}

export function parseRawGridSheet(
  sheetName: string,
  rawRows: string[][],
  syncedAt: string,
  source: ParsedSheetData['source'],
): ParsedSheetData {
  const trimmedRows = rawRows.map((row) =>
    row.map((cell) => String(cell ?? '').trim()),
  );
  const headerIdx = detectHeaderRowIndex(trimmedRows);
  const kpis = extractPreHeaderKpis(trimmedRows, headerIdx);
  const rawHeaderRow = trimmedRows[headerIdx] || [];

  const bodyCandidateRows = trimmedRows
    .slice(headerIdx + 1)
    .filter((row) => row.some((c) => c !== ''))
    .filter((row) => !isRowRepeatedHeader(row, rawHeaderRow));

  const maxColCount = Math.max(
    rawHeaderRow.length,
    ...bodyCandidateRows.map((r) => r.length),
    0,
  );

  // Keep columns that either have a non-empty, non-dummy header or meaningful body data
  const keptColIndices: number[] = [];
  for (let c = 0; c < maxColCount; c++) {
    const rawH = (rawHeaderRow[c] || '').trim();
    const isDummyHeader = /^column\s*\d+$/i.test(rawH);
    const hasAnyBody = bodyCandidateRows.some((r) => (r[c] || '').trim() !== '');
    if ((rawH && !isDummyHeader) || hasAnyBody) {
      if (!rawH && !hasAnyBody) continue;
      if (isDummyHeader && !hasAnyBody) continue;
      keptColIndices.push(c);
    }
  }

  const keptCount = keptColIndices.length;
  const filteredBodyRows = bodyCandidateRows.filter((rawRow) => {
    if (keptCount < 5) return true;
    const nonEmptyCells = keptColIndices
      .map((origIdx) => (rawRow[origIdx] || '').trim())
      .filter(Boolean);
    if (
      nonEmptyCells.length === 1 &&
      nonEmptyCells[0].length <= 2 &&
      !/\d/.test(nonEmptyCells[0])
    ) {
      return false;
    }
    return true;
  });

  const usedKeys = new Map<string, number>();
  const columns: SheetColumnDef[] = keptColIndices.map((origIdx, colPos) => {
    const rawHeader = (rawHeaderRow[origIdx] || '').trim();
    const sampleValues = filteredBodyRows
      .slice(0, 20)
      .map((r) => (r[origIdx] || '').trim())
      .filter(Boolean);
    const inferredDateHeader =
      !rawHeader &&
      origIdx === 0 &&
      sampleValues.some((v) =>
        /^\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s|$)|^\d{4}-\d{2}-\d{2}/.test(v),
      );
    const label = inferredDateHeader
      ? 'Tanggal'
      : normalizeHeaderLabel(rawHeader, origIdx);
    const seen = usedKeys.get(label) || 0;
    usedKeys.set(label, seen + 1);
    const uniqueKey = seen > 0 ? `${label} (${seen + 1})` : label;
    const kind = detectColumnKind(label, sampleValues);
    const sensitive = isSensitiveColumn(label, kind);

    return {
      index: colPos,
      key: uniqueKey,
      label: seen > 0 ? `${label} (${seen + 1})` : label,
      rawHeader: rawHeader || (inferredDateHeader ? 'Tanggal' : `Kolom ${origIdx + 1}`),
      kind,
      sensitive,
    };
  });

  const isRecruitment = RECRUITMENT_SHEET_NAMES.has(sheetName.trim().toLowerCase());

  const nikKey = findColumnKey(columns, ['NIK KTP', 'NIK', 'No KTP', 'Nomor  KTP', 'Nomor KTP', 'NIK ( ID KTP)']);
  const nameKey = findColumnKey(columns, ['Nama Lengkap', 'Nama Karyawan', 'Nama Kandidat', 'Nama']);
  const rekKey = findColumnKey(columns, ['Nomor Rekening', 'No Rekening']);
  const rekOwnerKey = findColumnKey(columns, ['Nama Pemilik Rekening', 'Nama Rekening']);

  const nikCounts = new Map<string, number>();
  if (nikKey) {
    const nikCol = columns.find((c) => c.key === nikKey);
    if (nikCol) {
      const origColIdx = keptColIndices[nikCol.index];
      for (const r of filteredBodyRows) {
        const val = (r[origColIdx] || '').trim();
        if (/^\d{16}$/.test(val)) {
          nikCounts.set(val, (nikCounts.get(val) || 0) + 1);
        }
      }
    }
  }

  let issueCount = 0;
  const rows: ParsedSheetRow[] = filteredBodyRows.map((rawRow, rowIdx) => {
    const cells = keptColIndices.map((origIdx) => (rawRow[origIdx] || '').trim());
    const record: Record<string, string> = {};
    columns.forEach((col, i) => {
      record[col.key] = cells[i] ?? '';
    });

    const { anomalies, anomalyLabels } = detectRowAnomalies(
      record,
      nikKey,
      nameKey,
      rekKey,
      rekOwnerKey,
      nikCounts,
    );
    if (anomalies.length > 0) {
      issueCount += 1;
    }

    return {
      id: `${sheetName.trim()}-${rowIdx + 1}`,
      rowNumber: headerIdx + rowIdx + 2,
      cells,
      record,
      anomalies,
      anomalyLabels,
    };
  });

  const primaryColumnIndices = choosePrimaryColumnIndices(columns, isRecruitment);

  const filterColumnKey = findColumnKey(columns, [
    'Penempatan HUB',
    'Regional',
    'Region',
    'Wilayah Operasional',
    'Penempatan',
    'Staging/HUB Point',
    'Location',
    'DAERAH',
  ]);
  const secondaryFilterColumnKey = findColumnKey(columns, [
    'Referensi Recruitment',
    'Position',
    'Posisi',
    'Bank',
    'Nama Bank',
    'Type Kendaraan',
  ]);
  const statusColumnKey = findColumnKey(columns, ['KETERANGAN', 'Status']);

  const meta: SheetTabMeta = {
    name: sheetName,
    label: formatSheetLabel(sheetName),
    category: getSheetCategory(sheetName),
    rowCount: rows.length,
    colCount: columns.length,
    isRecruitment,
    issueCount,
  };

  return {
    meta,
    kpis,
    columns,
    primaryColumnIndices,
    rows,
    filterColumnKey,
    secondaryFilterColumnKey,
    statusColumnKey,
    syncedAt,
    source,
  };
}

export function parseWorkbookBuffer(
  buffer: Buffer,
  syncedAt: string,
  source: ParsedSheetData['source'] = 'google-sheet',
): { tabs: SheetTabMeta[]; sheetsByName: Record<string, ParsedSheetData> } {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const tabs: SheetTabMeta[] = [];
  const sheetsByName: Record<string, ParsedSheetData> = {};

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    const rawRows = XLSX.utils.sheet_to_json<string[]>(worksheet, {
      header: 1,
      defval: '',
      raw: false,
    });

    if (!shouldIncludeSheet(sheetName, rawRows)) {
      continue;
    }

    const parsed = parseRawGridSheet(sheetName, rawRows, syncedAt, source);
    if (parsed.rows.length === 0) {
      continue;
    }

    tabs.push(parsed.meta);
    sheetsByName[sheetName] = parsed;
  }

  return { tabs, sheetsByName };
}

export function parseCsvBufferAsSheet(
  sheetName: string,
  csvText: string,
  syncedAt: string,
  source: ParsedSheetData['source'] = 'fallback-csv',
): ParsedSheetData {
  const workbook = XLSX.read(csvText, { type: 'string' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<string[]>(firstSheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  return parseRawGridSheet(sheetName, rawRows, syncedAt, source);
}

export function filterSheetRows(
  rows: ParsedSheetRow[],
  options: {
    search: string;
    primaryFilterKey: string | null;
    primaryFilterValue: string;
    secondaryFilterKey: string | null;
    secondaryFilterValue: string;
    statusFilterKey: string | null;
    statusFilterValue: string;
    qualityFilter: 'Semua' | 'Valid' | 'Perlu Cek';
  },
): ParsedSheetRow[] {
  const query = options.search.trim().toLowerCase();

  return rows.filter((row) => {
    if (
      options.primaryFilterKey &&
      options.primaryFilterValue !== 'Semua' &&
      (row.record[options.primaryFilterKey] || '') !== options.primaryFilterValue
    ) {
      return false;
    }

    if (
      options.secondaryFilterKey &&
      options.secondaryFilterValue !== 'Semua' &&
      (row.record[options.secondaryFilterKey] || '') !==
        options.secondaryFilterValue
    ) {
      return false;
    }

    if (options.statusFilterKey && options.statusFilterValue !== 'Semua') {
      const val = (row.record[options.statusFilterKey] || '').trim() || '(Kosong)';
      if (val !== options.statusFilterValue) {
        return false;
      }
    }

    if (options.qualityFilter === 'Valid' && row.anomalies.length > 0) {
      return false;
    }
    if (options.qualityFilter === 'Perlu Cek' && row.anomalies.length === 0) {
      return false;
    }

    if (query.length > 0) {
      const matched = row.cells.some((c) => c.toLowerCase().includes(query));
      if (!matched) {
        return false;
      }
    }

    return true;
  });
}

export function extractSheetColumnOptions(
  rows: ParsedSheetRow[],
  columnKey: string | null,
  includeEmptyLabel = false,
): string[] {
  if (!columnKey) return [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const raw = (row.record[columnKey] || '').trim();
    const val = raw || (includeEmptyLabel ? '(Kosong)' : '');
    if (!val) continue;
    counts.set(val, (counts.get(val) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
    .map(([key]) => key);
}

export function generateParsedSheetCsv(sheet: ParsedSheetData, rows: ParsedSheetRow[]): string {
  const headers = sheet.columns.map((c) => c.label);
  const body = rows.map((row) =>
    row.cells.map((cell) => formatCsvCell(cell)).join(','),
  );
  return [headers.map(formatCsvCell).join(','), ...body].join('\n');
}
