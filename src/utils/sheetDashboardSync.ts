import type { ParsedSheetData, ParsedSheetRow } from '../types/sheet.js';
import type {
  DailyPlacementMetric,
  ShiftAttendanceSession,
  ShiftAttendee,
  TalentPosition,
  TalentRecord,
  TalentStatus,
} from '../types/talent.js';

const LEGACY_DUMMY_TALENT_IDS = new Set(
  Array.from({ length: 18 }, (_, i) => `aku-ant-${String(i + 1).padStart(3, '0')}`),
);

const LEGACY_DUMMY_SESSION_IDS = new Set([
  'att-sess-kurir-1',
  'att-sess-kurir-2',
  'att-sess-dw-1',
  'att-sess-dw-2',
]);

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function isLegacyDummyTalentId(id: string): boolean {
  return LEGACY_DUMMY_TALENT_IDS.has(id.trim());
}

export function isLegacyDummySessionId(id: string): boolean {
  return LEGACY_DUMMY_SESSION_IDS.has(id.trim());
}

export function cleanCellValue(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|ERROR!|NUM!|NULL!)$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function isValidPersonName(name: string): boolean {
  const clean = cleanCellValue(name);
  if (clean.length < 2) return false;
  if (!/[a-zA-Z]/.test(clean)) return false;
  if (/^(test|testing|ya|iya|ok|oke|asd|none|null|-|\.+)$/i.test(clean)) {
    return false;
  }
  if (/^@/.test(clean) || /@.*\./.test(clean)) return false;
  if (/^\d+$/.test(clean)) return false;
  return true;
}

export function mapPositionToTalentPosition(rawPosition: string): TalentPosition {
  const lower = cleanCellValue(rawPosition).toLowerCase();
  if (!lower) return 'Kurir';
  if (
    lower.includes('sorter') ||
    lower === 'dw' ||
    /\bdw\b/.test(lower) ||
    lower.includes('daily worker') ||
    lower.includes('packing')
  ) {
    return 'DW';
  }
  return 'Kurir';
}

export function normalizeSpreadsheetDateToIso(rawDate: string): string | null {
  const clean = cleanCellValue(rawDate);
  if (!clean) return null;

  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const slashMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);

    // Google Sheets US export defaults to MM/DD/YYYY; fall back to DD/MM/YYYY if first > 12
    let month = first;
    let day = second;
    if (first > 12 && second <= 12) {
      day = first;
      month = second;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function formatShortIndoDateLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [, month, day] = parts;
  const monthLabel = SHORT_MONTHS_ID[month - 1] ?? String(month);
  return `${String(day).padStart(2, '0')} ${monthLabel}`;
}

export function extractTimeHm(rawDateTime: string): string {
  const clean = cleanCellValue(rawDateTime);
  const match = clean.match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export function normalizePhoneValue(rawPhone: string): string {
  const clean = cleanCellValue(rawPhone);
  if (!clean) return '';

  // Reject street addresses or descriptive text stored in mislabeled phone columns
  if (/[a-zA-Z]/.test(clean) && !/e\+\d+$/i.test(clean)) {
    return '';
  }

  let digits = clean;
  if (/^\d+(?:\.\d+)?e\+\d+$/i.test(clean)) {
    const expanded = Number(clean);
    if (Number.isFinite(expanded)) {
      digits = expanded.toFixed(0);
    }
  }
  digits = digits.replace(/\D/g, '');
  if (digits.length < 8) return '';

  if (digits.startsWith('62')) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith('8')) {
    digits = `0${digits}`;
  }
  return digits;
}

export function normalizeNikValue(rawNik: string): string {
  const clean = cleanCellValue(rawNik);
  if (!clean) return '';
  // Skip obvious date placeholders like 10-10-2025
  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(clean)) return '';
  if (/^\d{16}$/.test(clean.replace(/\s+/g, ''))) {
    return clean.replace(/\s+/g, '');
  }
  return clean;
}

export function normalizeBankValue(rawBank: string): string {
  const clean = cleanCellValue(rawBank);
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower === 'bca' || lower.includes('bank central asia')) return 'BCA';
  if (lower === 'bri' || lower.includes('rakyat indonesia')) return 'BRI';
  if (lower === 'bni' || lower.includes('negara indonesia')) return 'BNI';
  if (lower.includes('mandiri')) return 'Mandiri';
  if (lower.includes('cimb')) return 'CIMB Niaga';
  if (lower === 'bsi' || lower.includes('syariah indonesia')) return 'BSI';
  if (lower.includes('seabank') || lower.includes('sea bank')) return 'SeaBank';
  if (lower.includes('jago')) return 'Bank Jago';
  if (lower === 'btn' || lower.includes('tabungan negara')) return 'BTN';
  if (lower === 'bjb' || lower.includes('bank jabar')) return 'BJB';
  if (lower.includes('krom')) return 'Krom Bank';
  if (lower.includes('permata')) return 'Permata';
  if (lower.includes('danamon')) return 'Danamon';
  if (lower.includes('shopee')) return 'ShopeePay';
  if (lower === 'dana') return 'DANA';
  if (lower === 'ovo') return 'OVO';
  if (lower === 'gopay') return 'GoPay';
  return clean;
}

function findSheetByNames(
  sheetsByName: Record<string, ParsedSheetData>,
  candidates: string[],
): ParsedSheetData | null {
  for (const name of candidates) {
    if (sheetsByName[name]) return sheetsByName[name];
    const target = name.trim().toLowerCase();
    const matchedKey = Object.keys(sheetsByName).find(
      (k) => k.trim().toLowerCase() === target,
    );
    if (matchedKey) return sheetsByName[matchedKey];
  }
  return null;
}

function getField(row: ParsedSheetRow, keys: string[]): string {
  for (const key of keys) {
    const val = cleanCellValue(row.record[key]);
    if (val) return val;
    const target = key.trim().toLowerCase();
    const foundKey = Object.keys(row.record).find(
      (k) => k.trim().toLowerCase() === target,
    );
    if (foundKey) {
      const foundVal = cleanCellValue(row.record[foundKey]);
      if (foundVal) return foundVal;
    }
  }
  return '';
}

function parseNumericMetric(raw: string): number {
  const clean = cleanCellValue(raw).replace(/,/g, '');
  if (!clean) return 0;
  const num = Number(clean);
  return Number.isFinite(num) ? num : 0;
}

function aggregateDailySheetBuckets(
  sheet: ParsedSheetData | null,
  dateKeys: string[],
): Map<string, { kurirPlaced: number; dwPlaced: number; target: number }> {
  const byDate = new Map<
    string,
    { kurirPlaced: number; dwPlaced: number; target: number }
  >();
  if (!sheet || sheet.rows.length === 0) {
    return byDate;
  }

  for (const row of sheet.rows) {
    const isoDate = normalizeSpreadsheetDateToIso(getField(row, dateKeys));
    if (!isoDate) continue;

    const alloc = parseNumericMetric(getField(row, ['Allocation', 'Alokasi']));
    const absensi = parseNumericMetric(getField(row, ['Absensi']));
    const mappedPos = mapPositionToTalentPosition(
      getField(row, ['Position', 'Posisi']),
    );

    const bucket = byDate.get(isoDate) ?? {
      kurirPlaced: 0,
      dwPlaced: 0,
      target: 0,
    };
    bucket.target += alloc;
    if (mappedPos === 'DW') {
      bucket.dwPlaced += absensi;
    } else {
      bucket.kurirPlaced += absensi;
    }
    byDate.set(isoDate, bucket);
  }

  return byDate;
}

function buildDailyMetricsArray(
  byDate: Map<string, { kurirPlaced: number; dwPlaced: number; target: number }>,
): DailyPlacementMetric[] {
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => {
      const totalPlaced = bucket.kurirPlaced + bucket.dwPlaced;
      const fulfillmentRate =
        bucket.target > 0
          ? Math.round((totalPlaced / bucket.target) * 100)
          : 0;
      return {
        date,
        label: formatShortIndoDateLabel(date),
        kurirPlaced: bucket.kurirPlaced,
        dwPlaced: bucket.dwPlaced,
        totalPlaced,
        target: bucket.target,
        fulfillmentRate,
      };
    });
}

export function extractDailyMetricsFromSheet9(
  sheetsByName: Record<string, ParsedSheetData>,
): DailyPlacementMetric[] {
  const sheet9 = findSheetByNames(sheetsByName, ['Sheet9']);
  return buildDailyMetricsArray(aggregateDailySheetBuckets(sheet9, ['Date']));
}

export function extractDailyMetricsFromWorkbook(
  sheetsByName: Record<string, ParsedSheetData>,
): DailyPlacementMetric[] {
  const sheet9 = findSheetByNames(sheetsByName, ['Sheet9']);
  const recapMonitoring = findSheetByNames(sheetsByName, [
    'RECAP ALLOCATION MONITORING',
  ]);

  const mergedByDate = aggregateDailySheetBuckets(sheet9, ['Date']);
  const recapByDate = aggregateDailySheetBuckets(recapMonitoring, [
    'Tanggal',
    'Date',
    'Kolom 1',
  ]);

  for (const [date, bucket] of recapByDate.entries()) {
    mergedByDate.set(date, bucket);
  }

  return buildDailyMetricsArray(mergedByDate);
}

interface CandidateTalentDraft {
  namaLengkap: string;
  nik: string;
  noHp: string;
  alamatDomisili: string;
  noRekening: string;
  namaPenerima: string;
  jenisBank: string;
  posisi?: TalentPosition;
  penempatan: string;
  status: TalentStatus;
  tanggalPenempatan: string;
}

function makeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function mergeDraft(
  existing: CandidateTalentDraft,
  incoming: CandidateTalentDraft,
): CandidateTalentDraft {
  return {
    namaLengkap: existing.namaLengkap || incoming.namaLengkap,
    nik: existing.nik || incoming.nik,
    noHp: existing.noHp || incoming.noHp,
    alamatDomisili: existing.alamatDomisili || incoming.alamatDomisili,
    noRekening: existing.noRekening || incoming.noRekening,
    namaPenerima: existing.namaPenerima || incoming.namaPenerima,
    jenisBank: existing.jenisBank || incoming.jenisBank,
    posisi: existing.posisi ?? incoming.posisi,
    penempatan: existing.penempatan || incoming.penempatan,
    status: existing.status || incoming.status,
    tanggalPenempatan: existing.tanggalPenempatan || incoming.tanggalPenempatan,
  };
}

function inferGajiDate(row: ParsedSheetRow): string {
  const novCols = [
    ['16-Nov', '2026-11-16'],
    ['17-Nov', '2026-11-17'],
    ['18-Nov', '2026-11-18'],
    ['19-Nov', '2026-11-19'],
    ['20-Nov', '2026-11-20'],
    ['21-Nov', '2026-11-21'],
    ['22-Nov', '2026-11-22'],
  ] as const;

  for (const [col, iso] of novCols) {
    const val = cleanCellValue(row.record[col]);
    if (val && val !== '-' && val !== '0') {
      return iso;
    }
  }
  return '2026-11-16';
}

export function extractTalentsFromWorkbook(
  sheetsByName: Record<string, ParsedSheetData>,
): TalentRecord[] {
  const drafts: CandidateTalentDraft[] = [];

  // 1. GAJI MINGGU KE 3 NOV (Highest fidelity: Hub Point + Code + Posisi + Bank)
  const gajiSheet = findSheetByNames(sheetsByName, ['GAJI MINGGU KE 3 NOV']);
  if (gajiSheet) {
    for (const row of gajiSheet.rows) {
      const nama = getField(row, ['Nama Karyawan', 'Nama Lengkap', 'Nama']);
      if (!isValidPersonName(nama)) continue;

      const hubPoint = getField(row, ['Staging/HUB Point']);
      const hubCode = getField(row, ['Staging/HUB Code']);
      const regional = getField(row, ['Regional', 'Region']);
      const penempatan = hubPoint
        ? hubCode && !hubPoint.includes(hubCode)
          ? `${hubPoint} (${hubCode})`
          : hubPoint
        : hubCode || regional || '-';

      const namaRek = getField(row, ['Nama Rekening', 'Nama Pemilik Rekening']);
      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['NIK KTP', 'NIK'])),
        noHp: normalizePhoneValue(getField(row, ['No Hp', 'No HP'])),
        alamatDomisili: '',
        noRekening: getField(row, ['No Rekening', 'Nomor Rekening']),
        namaPenerima: namaRek || nama,
        jenisBank: normalizeBankValue(getField(row, ['Bank', 'Nama Bank'])),
        posisi: mapPositionToTalentPosition(getField(row, ['Posisi', 'Position'])),
        penempatan,
        status: 'Aktif',
        tanggalPenempatan: inferGajiDate(row),
      });
    }
  }

  // 2. DATABASE YANG SUDAH BEKERJA
  const workedSheet = findSheetByNames(sheetsByName, ['DATABASE YANG SUDAH BEKERJA']);
  if (workedSheet) {
    for (const row of workedSheet.rows) {
      const nama = getField(row, ['Nama Lengkap', 'Nama']);
      if (!isValidPersonName(nama)) continue;

      const phonePrimary = normalizePhoneValue(
        getField(row, ['Nomor Whatsapp Aktif', 'No Hp']),
      );
      const phoneAlt = normalizePhoneValue(
        getField(row, ['Nomor Alternatif Lainnya']),
      );
      const namaRek = getField(row, ['Nama Pemilik Rekening', 'Nama Rekening']);

      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['NIK KTP', 'NIK'])),
        noHp: phonePrimary || phoneAlt,
        alamatDomisili: getField(row, ['Alamat Domisili Sekarang']),
        noRekening: getField(row, ['Nomor Rekening', 'No Rekening']),
        namaPenerima: namaRek || nama,
        jenisBank: normalizeBankValue(getField(row, ['Bank', 'Nama Bank'])),
        penempatan: getField(row, ['Penempatan HUB', 'Penampatan HUB', 'Kolom 23']),
        status: 'Aktif',
        tanggalPenempatan:
          normalizeSpreadsheetDateToIso(getField(row, ['Timestamp', 'Tanggal'])) ??
          '',
      });
    }
  }

  // 3. SUNTER DAN HALIM
  const sunterSheet = findSheetByNames(sheetsByName, [
    'SUNTER DAN HALIM ',
    'SUNTER DAN HALIM',
  ]);
  if (sunterSheet) {
    for (const row of sunterSheet.rows) {
      const nama = getField(row, ['Nama Lengkap', 'Nama']);
      if (!isValidPersonName(nama)) continue;

      const namaRek = getField(row, ['Nama Pemilik Rekening', 'Nama Rekening']);
      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['NIK ( ID KTP)', 'NIK KTP', 'NIK'])),
        noHp: normalizePhoneValue(getField(row, ['No Telp ( WA )', 'No Hp'])),
        alamatDomisili: '',
        noRekening: getField(row, ['No Rekening', 'Nomor Rekening']),
        namaPenerima: namaRek || nama,
        jenisBank: normalizeBankValue(getField(row, ['Nama Bank', 'Bank'])),
        penempatan: getField(row, ['Penempatan HUB']),
        status: 'Aktif',
        tanggalPenempatan:
          normalizeSpreadsheetDateToIso(getField(row, ['Timestamp'])) ?? '',
      });
    }
  }

  // 4. Sheet11
  const sheet11 = findSheetByNames(sheetsByName, ['Sheet11']);
  if (sheet11) {
    for (const row of sheet11.rows) {
      const nama = getField(row, ['Nama Karyawan', 'Nama Lengkap', 'Nama']);
      if (!isValidPersonName(nama)) continue;

      const namaRek = getField(row, ['Nama Rekening', 'Nama Pemilik Rekening']);
      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['NIK KTP', 'NIK'])),
        noHp: normalizePhoneValue(getField(row, ['No Hp', 'No HP'])),
        alamatDomisili: '',
        noRekening: getField(row, ['No Rekening', 'Nomor Rekening']),
        namaPenerima: namaRek || nama,
        jenisBank: normalizeBankValue(getField(row, ['Bank', 'Nama Bank'])),
        penempatan: getField(row, ['Regional', 'Region']),
        status: 'Aktif',
        tanggalPenempatan: '',
      });
    }
  }

  // 5. Database Referensi dan yang bel
  const refSheet = findSheetByNames(sheetsByName, [
    'Database Referensi dan yang bel',
  ]);
  if (refSheet) {
    for (const row of refSheet.rows) {
      const nama = getField(row, ['Nama', 'Nama Lengkap']);
      if (!isValidPersonName(nama)) continue;

      const rawStatus = getField(row, ['Status']).toLowerCase();
      const status: TalentStatus =
        rawStatus.includes('blm') ||
        rawStatus.includes('belum') ||
        rawStatus.includes('non') ||
        rawStatus.includes('resign') ||
        rawStatus.includes('batal')
          ? 'Non-Aktif'
          : 'Aktif';

      const namaRek = getField(row, ['Nama Pemilik Rekening', 'Nama Rekening']);
      const penempatan =
        getField(row, ['Penempatan', 'Penempatan HUB']) ||
        getField(row, ['Region', 'Regional']);

      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['Nomor KTP', 'No KTP', 'NIK'])),
        noHp: normalizePhoneValue(getField(row, ['Nomor WA', 'No Hp'])),
        alamatDomisili: '',
        noRekening: getField(row, ['Nomor Rekening', 'No Rekening']),
        namaPenerima: namaRek || nama,
        jenisBank: normalizeBankValue(getField(row, ['Nama Bank', 'Bank'])),
        posisi: mapPositionToTalentPosition(getField(row, ['Posisi', 'Position'])),
        penempatan,
        status,
        tanggalPenempatan: '',
      });
    }
  }

  // 6. ON BOARD OCT (Positions, Hub codes, Onboard dates; NO TELP sometimes holds address)
  const onboardSheet = findSheetByNames(sheetsByName, ['ON BOARD OCT']);
  if (onboardSheet) {
    for (const row of onboardSheet.rows) {
      const nama = getField(row, ['NAMA', 'Nama Lengkap', 'Nama']);
      if (!isValidPersonName(nama)) continue;

      const rawTelpOrAddr = getField(row, ['NO TELP', 'No Hp']);
      const phone = normalizePhoneValue(rawTelpOrAddr);
      const addrFallback = phone ? '' : rawTelpOrAddr;
      const jenisPekerjaan = getField(row, ['JENIS PEKERJAAN', 'Posisi']);

      drafts.push({
        namaLengkap: nama,
        nik: normalizeNikValue(getField(row, ['NIK', 'NIK KTP'])),
        noHp: phone,
        alamatDomisili: addrFallback,
        noRekening: '',
        namaPenerima: nama,
        jenisBank: '',
        posisi: jenisPekerjaan
          ? mapPositionToTalentPosition(jenisPekerjaan)
          : undefined,
        penempatan: getField(row, ['PENEMPATAN HUB', 'Penempatan']),
        status: 'Aktif',
        tanggalPenempatan:
          normalizeSpreadsheetDateToIso(getField(row, ['TANGGAL', 'Tanggal'])) ??
          '',
      });
    }
  }

  // Position enrichment map from SHEET APRIL for workers without explicit position column
  const aprilSheet = findSheetByNames(sheetsByName, ['SHEET APRIL']);
  const positionByNik = new Map<string, TalentPosition>();
  const positionByName = new Map<string, TalentPosition>();
  if (aprilSheet) {
    for (const row of aprilSheet.rows) {
      const rawPos = getField(row, ['Position', 'Posisi']);
      if (!rawPos) continue;
      const mapped = mapPositionToTalentPosition(rawPos);
      const nik = normalizeNikValue(getField(row, ['No KTP', 'NIK']));
      const name = getField(row, ['Nama']).toLowerCase();
      if (/^\d{16}$/.test(nik) && !positionByNik.has(nik)) {
        positionByNik.set(nik, mapped);
      }
      if (name && !positionByName.has(name)) {
        positionByName.set(name, mapped);
      }
    }
  }

  // Deduplicate cleanly by valid NIK first, then normalized lowercase name
  const mergedList: CandidateTalentDraft[] = [];
  const indexByNik = new Map<string, number>();
  const indexByName = new Map<string, number>();

  for (const draft of drafts) {
    const cleanNik = /^\d{12,18}$/.test(draft.nik) ? draft.nik : '';
    const normName = draft.namaLengkap.trim().toLowerCase().replace(/\s+/g, ' ');

    let existingIdx: number | undefined;
    if (cleanNik) {
      existingIdx = indexByNik.get(cleanNik);
    }
    if (existingIdx === undefined) {
      const nameIdx = indexByName.get(normName);
      if (nameIdx !== undefined) {
        const prev = mergedList[nameIdx];
        const prevCleanNik = /^\d{12,18}$/.test(prev.nik) ? prev.nik : '';
        if (!cleanNik || !prevCleanNik || cleanNik === prevCleanNik) {
          existingIdx = nameIdx;
        }
      }
    }

    if (existingIdx !== undefined) {
      mergedList[existingIdx] = mergeDraft(mergedList[existingIdx], draft);
      if (cleanNik && !indexByNik.has(cleanNik)) {
        indexByNik.set(cleanNik, existingIdx);
      }
    } else {
      const idx = mergedList.length;
      mergedList.push(draft);
      if (cleanNik) indexByNik.set(cleanNik, idx);
      if (normName && !indexByName.has(normName)) indexByName.set(normName, idx);
    }
  }

  const nowIso = new Date().toISOString();
  const usedIds = new Map<string, number>();

  return mergedList.map((draft, idx) => {
    const cleanNik = /^\d{12,18}$/.test(draft.nik) ? draft.nik : '';
    const normName = draft.namaLengkap.trim().toLowerCase().replace(/\s+/g, ' ');
    const resolvedPos: TalentPosition =
      draft.posisi ??
      (cleanNik ? positionByNik.get(cleanNik) : undefined) ??
      positionByName.get(normName) ??
      'Kurir';

    const baseKey = cleanNik || makeSlug(normName) || `row-${idx + 1}`;
    const seenCount = usedIds.get(baseKey) ?? 0;
    usedIds.set(baseKey, seenCount + 1);
    const id =
      seenCount > 0 ? `sheet-${baseKey}-${seenCount + 1}` : `sheet-${baseKey}`;

    return {
      id,
      namaLengkap: draft.namaLengkap.trim(),
      nik: draft.nik || '-',
      noHp: draft.noHp || '-',
      alamatDomisili:
        draft.alamatDomisili || draft.penempatan || '-',
      noRekening: draft.noRekening || '-',
      namaPenerima: draft.namaPenerima || draft.namaLengkap.trim(),
      jenisBank: draft.jenisBank || 'Belum Diisi',
      posisi: resolvedPos,
      penempatan: draft.penempatan || 'JABODETABEK',
      status: draft.status,
      tanggalPenempatan: draft.tanggalPenempatan || '2026-10-10',
      updatedAt: nowIso,
    };
  });
}

export function extractAttendanceSessionsFromSheetApril(
  sheetsByName: Record<string, ParsedSheetData>,
  talents: TalentRecord[],
): ShiftAttendanceSession[] {
  const aprilSheet = findSheetByNames(sheetsByName, ['SHEET APRIL']);
  if (!aprilSheet || aprilSheet.rows.length === 0) {
    return [];
  }

  const talentByNik = new Map<string, TalentRecord>();
  const talentByName = new Map<string, TalentRecord>();
  for (const t of talents) {
    if (t.nik && t.nik !== '-') {
      talentByNik.set(t.nik.trim(), t);
    }
    talentByName.set(t.namaLengkap.trim().toLowerCase(), t);
  }

  const sessionMap = new Map<
    string,
    {
      id: string;
      posisi: TalentPosition;
      tanggal: string;
      shift: string;
      jamMulai: string;
      jamSelesai: string;
      penempatan: string;
      attendees: ShiftAttendee[];
      seenKeys: Set<string>;
    }
  >();

  for (const row of aprilSheet.rows) {
    const nama = getField(row, ['Nama', 'Nama Lengkap']);
    if (!isValidPersonName(nama)) continue;

    const tanggal = normalizeSpreadsheetDateToIso(getField(row, ['Date', 'Tanggal']));
    if (!tanggal) continue;

    const posisi = mapPositionToTalentPosition(
      getField(row, ['Position', 'Posisi']),
    );
    const shift = getField(row, ['Shift']) || 'Non Shift';
    const hub = getField(row, ['Hub/Staging Code', 'Penempatan']) || 'ANTARAJA';
    const checkIn = extractTimeHm(getField(row, ['Check In Time']));
    const checkOut = extractTimeHm(getField(row, ['Check Out Time']));
    const nik = normalizeNikValue(getField(row, ['No KTP', 'NIK']));
    const phone = normalizePhoneValue(getField(row, ['No Hp', 'No HP']));
    const ket = getField(row, ['Keterangan']).toLowerCase();

    const matchedTalent =
      (nik ? talentByNik.get(nik) : undefined) ??
      talentByName.get(nama.toLowerCase());

    const sessionKey = `${tanggal}|${shift}|${hub}|${posisi}`;
    let bucket = sessionMap.get(sessionKey);
    if (!bucket) {
      bucket = {
        id: `sheet-att-${tanggal}-${makeSlug(shift)}-${makeSlug(hub)}-${posisi.toLowerCase()}`,
        posisi,
        tanggal,
        shift,
        jamMulai: checkIn || '07:00',
        jamSelesai: checkOut || '17:00',
        penempatan: hub,
        attendees: [],
        seenKeys: new Set<string>(),
      };
      sessionMap.set(sessionKey, bucket);
    } else {
      if (checkIn && (!bucket.jamMulai || checkIn < bucket.jamMulai)) {
        bucket.jamMulai = checkIn;
      }
      if (checkOut && (!bucket.jamSelesai || checkOut > bucket.jamSelesai)) {
        bucket.jamSelesai = checkOut;
      }
    }

    const dedupeKey = nik || nama.toLowerCase();
    if (bucket.seenKeys.has(dedupeKey)) {
      continue;
    }
    bucket.seenKeys.add(dedupeKey);

    const status = ket.includes('batal') ? 'Batal' : 'Hadir';
    bucket.attendees.push({
      id: `sheet-att-row-${bucket.id}-${bucket.attendees.length + 1}`,
      talentId: matchedTalent?.id ?? `sheet-${nik || makeSlug(nama)}`,
      namaLengkap: matchedTalent?.namaLengkap ?? nama,
      nik: nik || matchedTalent?.nik || '-',
      noHp: phone || matchedTalent?.noHp || '-',
      penempatanAsal: matchedTalent?.penempatan ?? hub,
      jenisBank: matchedTalent?.jenisBank ?? '-',
      noRekening: matchedTalent?.noRekening ?? '-',
      status,
    });
  }

  const nowIso = new Date().toISOString();
  return Array.from(sessionMap.values())
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map((bucket) => ({
      id: bucket.id,
      posisi: bucket.posisi,
      tanggal: bucket.tanggal,
      shift: bucket.shift,
      jamMulai: bucket.jamMulai,
      jamSelesai: bucket.jamSelesai,
      penempatan: bucket.penempatan,
      requestMp: Math.max(1, bucket.attendees.length),
      attendees: bucket.attendees,
      updatedAt: nowIso,
    }));
}
