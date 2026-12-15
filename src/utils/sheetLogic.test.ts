import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import {
  filterSheetRows,
  generateParsedSheetCsv,
  getSheetCategory,
  isSensitiveColumn,
  maskSheetCellValue,
  parseCsvBufferAsSheet,
  parseRawGridSheet,
  parseWorkbookBuffer,
  shouldIncludeSheet,
} from './sheetLogic';

test('getSheetCategory classifies recruitment, payroll, report, and operational tabs', () => {
  assert.equal(getSheetCategory('JABODETABEK'), 'Pelamar Regional');
  assert.equal(getSheetCategory('SUMATERA'), 'Pelamar Regional');
  assert.equal(getSheetCategory('GAJI MINGGU KE 3 NOV'), 'Gaji & Invoice');
  assert.equal(getSheetCategory('Dashboard Performa'), 'Laporan & Rekap');
  assert.equal(getSheetCategory('Ringkasan HUB'), 'Laporan & Rekap');
  assert.equal(getSheetCategory('SUNTER DAN HALIM '), 'Operasional & Talent Pool');
});

test('shouldIncludeSheet rejects empty response sheets and draft Sheet5', () => {
  assert.equal(
    shouldIncludeSheet('Form Responses 2', [
      ['Timestamp', 'Email Address', 'Pertanyaan Tanpa Judul'],
    ]),
    false,
  );
  assert.equal(
    shouldIncludeSheet('Sheet5', [
      ['', '', '', 'asd', 'asd'],
      ['1', 'Budi', '2', 'Ani', '3'],
    ]),
    false,
  );
  assert.equal(
    shouldIncludeSheet('JABODETABEK', [
      ['Timestamp', 'NIK KTP', 'Nama Lengkap', 'Bank'],
      ['19/06/2025', '3175071008780006', 'Rizal Rinaldi', 'BRI'],
    ]),
    true,
  );
});

test('parseRawGridSheet detects offset headers, extracts KPIs, and deduplicates columns', () => {
  const rows = [
    ['DATA TALENT POOL'],
    ['Rekapitulasi Kandidat'],
    ['', ''],
    ['TOTAL KANDIDAT', '', 'TOTAL DAERAH AKTIF'],
    ['587', '', '106'],
    ['', ''],
    ['No', 'Penempatan', 'Nama Kandidat', 'NIK KTP', '', 'No', 'DAERAH', 'Total Kandidat'],
    ['1', 'KOJA0', 'Budi Santoso', '3175071008780006', '', '1', 'Jakarta Utara', '24'],
    ['2', 'TEBT0', 'Siti Aminah', '3174071612011003', '', '2', 'Jakarta Selatan', '18'],
  ];

  const parsed = parseRawGridSheet('Talent Pool', rows, '2026-12-10T00:00:00Z', 'google-sheet');
  assert.equal(parsed.kpis.length, 2);
  assert.equal(parsed.kpis[0].label, 'TOTAL KANDIDAT');
  assert.equal(parsed.kpis[0].value, '587');
  assert.equal(parsed.columns.length, 7);
  assert.equal(parsed.columns[4].label, 'No (2)');
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].record['Nama Kandidat'], 'Budi Santoso');
});

test('parseRawGridSheet flags E+15 NIK, duplicate NIK, swapped rekening, and dummy rows', () => {
  const rows = [
    ['Timestamp', 'NIK KTP', 'Nama Lengkap', 'Nomor Rekening', 'Nama Pemilik Rekening', 'Bank', 'KETERANGAN'],
    ['01/10/2026', '3,27105E+15', 'Andi Saputra', '1234567890', 'Andi Saputra', 'BCA', 'PENDING'],
    ['02/10/2026', '3175071008780006', 'Rizal Rinaldi', 'Rizal Rinaldi', '652701034900533', 'BRI', 'PENDING'],
    ['03/10/2026', '3175071008780006', 'Rizal Rinaldi', '652701034900533', 'Rizal Rinaldi', 'BRI', 'ON BOARD'],
    ['04/10/2026', '0', 'TEST', '0', 'TEST', 'BCA', ''],
  ];

  const parsed = parseRawGridSheet('JABODETABEK', rows, '2026-12-10T00:00:00Z', 'google-sheet');
  assert.equal(parsed.meta.isRecruitment, true);
  assert.equal(parsed.meta.issueCount, 4);
  assert.ok(parsed.rows[0].anomalies.includes('nik_sci'));
  assert.ok(parsed.rows[1].anomalies.includes('swapped_rekening'));
  assert.ok(parsed.rows[1].anomalies.includes('duplicate_nik'));
  assert.ok(parsed.rows[2].anomalies.includes('duplicate_nik'));
  assert.ok(parsed.rows[3].anomalies.includes('dummy_row'));
  assert.ok(parsed.rows[3].anomalies.includes('nik_invalid'));

  const validOnly = filterSheetRows(parsed.rows, {
    search: '',
    primaryFilterKey: null,
    primaryFilterValue: 'Semua',
    secondaryFilterKey: null,
    secondaryFilterValue: 'Semua',
    statusFilterKey: 'KETERANGAN',
    statusFilterValue: 'Semua',
    qualityFilter: 'Valid',
  });
  assert.equal(validOnly.length, 0);

  const onBoardOnly = filterSheetRows(parsed.rows, {
    search: '',
    primaryFilterKey: null,
    primaryFilterValue: 'Semua',
    secondaryFilterKey: null,
    secondaryFilterValue: 'Semua',
    statusFilterKey: 'KETERANGAN',
    statusFilterValue: 'ON BOARD',
    qualityFilter: 'Semua',
  });
  assert.equal(onBoardOnly.length, 1);
  assert.equal(onBoardOnly[0].record['Nama Lengkap'], 'Rizal Rinaldi');
});

test('isSensitiveColumn never masks NIK or WhatsApp numbers', () => {
  assert.equal(isSensitiveColumn('NIK KTP', 'nik'), false);
  assert.equal(isSensitiveColumn('Nomor Whatsapp Aktif', 'phone'), false);
  assert.equal(isSensitiveColumn('No Rekening', 'rekening'), true);
});

test('maskSheetCellValue and generateParsedSheetCsv preserve data formats cleanly', () => {
  assert.equal(maskSheetCellValue('3175071008780006', 'nik'), '••••••••0006');
  assert.equal(maskSheetCellValue('081234567890', 'phone'), '••••••••7890');

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['NIK', 'Nama', 'Bank'],
    ['3175071008780006', 'Aulia, S.Kom', 'BCA'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet11');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  const { tabs, sheetsByName } = parseWorkbookBuffer(buf, '2026-12-10T00:00:00Z', 'google-sheet');
  assert.equal(tabs.length, 1);
  assert.equal(tabs[0].name, 'Sheet11');

  const csv = generateParsedSheetCsv(sheetsByName['Sheet11'], sheetsByName['Sheet11'].rows);
  assert.match(csv, /^NIK,Nama,Bank\n3175071008780006,"Aulia, S\.Kom",BCA$/);
});

test('parseCsvBufferAsSheet parses real attached CSV cleanly', () => {
  const csvPath = 'public/assets/aistudio/ANTER_AJA_OKE_SIP_429b6f2f';
  if (!fs.existsSync(csvPath)) return;
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const parsed = parseCsvBufferAsSheet('JABODETABEK', csvText, '2026-12-10T00:00:00Z', 'fallback-csv');
  assert.equal(parsed.rows.length, 1120);
  assert.equal(parsed.meta.isRecruitment, true);
  assert.ok(parsed.columns.some((c) => c.label === 'Penempatan HUB'));
  assert.ok(parsed.meta.issueCount > 40);
});

test('parseRawGridSheet infers blank date header as Tanggal and filters stray single-letter typo rows', () => {
  const rows = [
    ['', 'Vendor', 'Region', 'Location', 'Position', 'Allocation', 'Absensi', 'Paid', 'Fulfillment (%)'],
    ['10/12/2026', 'AKU', 'JABODETABEK', 'SWKY0', 'Satria SS', '1', '1', '0', '100.00'],
    ['12/14/2026', 'AKU', 'SUMATERA', 'KDON0', 'Satria SS', '3', '3', '3', '100.00'],
    ['', '', '', 'Z', '', '', '', '', ''],
  ];

  assert.equal(getSheetCategory('RECAP ALLOCATION MONITORING'), 'Laporan & Rekap');
  const parsed = parseRawGridSheet(
    'RECAP ALLOCATION MONITORING',
    rows,
    '2026-12-14T00:00:00Z',
    'google-sheet',
  );
  assert.equal(parsed.columns[0].label, 'Tanggal');
  assert.equal(parsed.columns[0].kind, 'date');
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[1].record['Tanggal'], '12/14/2026');
});

