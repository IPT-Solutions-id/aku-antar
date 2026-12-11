export type SheetCategory =
  | 'Pelamar Regional'
  | 'Operasional & Talent Pool'
  | 'Gaji & Invoice'
  | 'Laporan & Rekap';

export type SheetColumnKind =
  | 'text'
  | 'numeric'
  | 'nik'
  | 'phone'
  | 'rekening'
  | 'bank'
  | 'status'
  | 'url'
  | 'date'
  | 'hub';

export type SheetRowAnomaly =
  | 'nik_sci'
  | 'nik_invalid'
  | 'duplicate_nik'
  | 'swapped_rekening'
  | 'dummy_row';

export interface SheetTabMeta {
  name: string;
  label: string;
  category: SheetCategory;
  rowCount: number;
  colCount: number;
  isRecruitment: boolean;
  issueCount: number;
}

export interface SheetKpiItem {
  label: string;
  value: string;
}

export interface SheetColumnDef {
  index: number;
  key: string;
  label: string;
  rawHeader: string;
  kind: SheetColumnKind;
  sensitive: boolean;
}

export interface ParsedSheetRow {
  id: string;
  rowNumber: number;
  cells: string[];
  record: Record<string, string>;
  anomalies: SheetRowAnomaly[];
  anomalyLabels: string[];
}

export interface ParsedSheetData {
  meta: SheetTabMeta;
  kpis: SheetKpiItem[];
  columns: SheetColumnDef[];
  primaryColumnIndices: number[];
  rows: ParsedSheetRow[];
  filterColumnKey: string | null;
  secondaryFilterColumnKey: string | null;
  statusColumnKey: string | null;
  syncedAt: string;
  source: 'google-sheet' | 'cache' | 'fallback-csv';
}

export interface SheetTabsResponse {
  spreadsheetId: string;
  spreadsheetUrl: string;
  syncedAt: string;
  source: 'google-sheet' | 'cache' | 'fallback-csv';
  tabs: SheetTabMeta[];
}
