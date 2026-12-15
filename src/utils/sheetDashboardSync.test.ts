import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_DAILY_PLACEMENT_METRICS,
  INITIAL_ATTENDANCE_SESSIONS,
  INITIAL_TALENTS,
} from '../data/seedData.ts';
import type { ParsedSheetData, ParsedSheetRow } from '../types/sheet.ts';
import {
  extractAttendanceSessionsFromSheetApril,
  extractDailyMetricsFromSheet9,
  extractDailyMetricsFromWorkbook,
  extractTalentsFromWorkbook,
  isLegacyDummySessionId,
  isLegacyDummyTalentId,
  mapPositionToTalentPosition,
  normalizeBankValue,
  normalizePhoneValue,
  normalizeSpreadsheetDateToIso,
} from './sheetDashboardSync.ts';

function makeMockSheet(
  name: string,
  records: Record<string, string>[],
): ParsedSheetData {
  const keys = Array.from(
    new Set(records.flatMap((r) => Object.keys(r))),
  );
  const columns = keys.map((key, index) => ({
    index,
    key,
    label: key,
    rawHeader: key,
    kind: 'text' as const,
    sensitive: false,
  }));
  const rows: ParsedSheetRow[] = records.map((rec, idx) => ({
    id: `${name}-${idx + 1}`,
    rowNumber: idx + 2,
    cells: keys.map((k) => rec[k] ?? ''),
    record: rec,
    anomalies: [],
    anomalyLabels: [],
  }));

  return {
    meta: {
      name,
      label: name,
      category: 'Operasional & Talent Pool',
      rowCount: rows.length,
      colCount: columns.length,
      isRecruitment: false,
      issueCount: 0,
    },
    kpis: [],
    columns,
    primaryColumnIndices: columns.map((_, i) => i),
    rows,
    filterColumnKey: null,
    secondaryFilterColumnKey: null,
    statusColumnKey: null,
    syncedAt: '2026-12-10T00:00:00.000Z',
    source: 'google-sheet',
  };
}

describe('sheetDashboardSync pure logic', () => {
  it('ensures static seed arrays contain zero dummy data', () => {
    assert.equal(INITIAL_TALENTS.length, 0);
    assert.equal(BASE_DAILY_PLACEMENT_METRICS.length, 0);
    assert.equal(INITIAL_ATTENDANCE_SESSIONS.length, 0);
  });

  it('identifies legacy dummy talent & session IDs accurately', () => {
    assert.equal(isLegacyDummyTalentId('aku-ant-001'), true);
    assert.equal(isLegacyDummyTalentId('aku-ant-018'), true);
    assert.equal(isLegacyDummyTalentId('aku-ant-1760000000000'), false);
    assert.equal(isLegacyDummyTalentId('sheet-3174071612011003'), false);

    assert.equal(isLegacyDummySessionId('att-sess-kurir-1'), true);
    assert.equal(isLegacyDummySessionId('att-sess-dw-2'), true);
    assert.equal(isLegacyDummySessionId('att-sess-1760000000000'), false);
  });

  it('maps ANTARAJA operational positions to Kurir or DW', () => {
    assert.equal(mapPositionToTalentPosition('Satria SS'), 'Kurir');
    assert.equal(mapPositionToTalentPosition('Satria SDS SS'), 'Kurir');
    assert.equal(mapPositionToTalentPosition('Satria LH'), 'Kurir');
    assert.equal(mapPositionToTalentPosition('Sorter HUB'), 'DW');
    assert.equal(mapPositionToTalentPosition('Sorter Staging'), 'DW');
    assert.equal(mapPositionToTalentPosition('DW VENDOR'), 'DW');
  });

  it('normalizes spreadsheet dates, phone numbers, and bank names cleanly', () => {
    assert.equal(normalizeSpreadsheetDateToIso('10/31/2026'), '2026-10-31');
    assert.equal(normalizeSpreadsheetDateToIso('10/5/2026 18:34:46'), '2026-10-05');
    assert.equal(normalizeSpreadsheetDateToIso('2026-11-16 15:06'), '2026-11-16');

    assert.equal(normalizePhoneValue('85777704685'), '085777704685');
    assert.equal(normalizePhoneValue('Jl Radio dalam'), '');
    assert.equal(normalizePhoneValue('0823-7863-9805'), '082378639805');

    assert.equal(normalizeBankValue('SEA BANK'), 'SeaBank');
    assert.equal(normalizeBankValue('Sea bank Indonesia'), 'SeaBank');
    assert.equal(normalizeBankValue('MANDIRI'), 'Mandiri');
    assert.equal(normalizeBankValue('Btn'), 'BTN');
  });

  it('aggregates daily placement metrics from Sheet9 chronologically', () => {
    const sheets = {
      Sheet9: makeMockSheet('Sheet9', [
        {
          Date: '10/31/2026',
          Position: 'Satria SS',
          Allocation: '4',
          Absensi: '3',
        },
        {
          Date: '10/31/2026',
          Position: 'Sorter HUB',
          Allocation: '2',
          Absensi: '2',
        },
        {
          Date: '10/10/2026',
          Position: 'Satria SDS SS',
          Allocation: '3',
          Absensi: '3',
        },
      ]),
    };

    const metrics = extractDailyMetricsFromSheet9(sheets);
    assert.equal(metrics.length, 2);
    assert.equal(metrics[0].date, '2026-10-10');
    assert.equal(metrics[0].label, '10 Okt');
    assert.equal(metrics[0].kurirPlaced, 3);
    assert.equal(metrics[0].dwPlaced, 0);
    assert.equal(metrics[0].target, 3);
    assert.equal(metrics[0].fulfillmentRate, 100);

    assert.equal(metrics[1].date, '2026-10-31');
    assert.equal(metrics[1].kurirPlaced, 3);
    assert.equal(metrics[1].dwPlaced, 2);
    assert.equal(metrics[1].totalPlaced, 5);
    assert.equal(metrics[1].target, 6);
    assert.equal(metrics[1].fulfillmentRate, 83);
  });

  it('merges Sheet9 and RECAP ALLOCATION MONITORING chronologically with Recap taking precedence', () => {
    const sheets = {
      Sheet9: makeMockSheet('Sheet9', [
        {
          Date: '10/10/2026',
          Position: 'Satria SS',
          Allocation: '1',
          Absensi: '1',
        },
        {
          Date: '10/19/2026',
          Position: 'Satria SS',
          Allocation: '5',
          Absensi: '5',
        },
      ]),
      'RECAP ALLOCATION MONITORING': makeMockSheet('RECAP ALLOCATION MONITORING', [
        {
          Tanggal: '10/19/2026',
          Location: 'SWKY0',
          Position: 'Satria SS',
          Allocation: '7',
          Absensi: '7',
        },
        {
          Tanggal: '11/13/2026',
          Location: 'BJM',
          Position: 'Sorter HUB',
          Allocation: '4',
          Absensi: '3',
        },
        {
          Tanggal: '12/14/2026',
          Location: 'KDON0',
          Position: 'Satria SS',
          Allocation: '10',
          Absensi: '8',
        },
        {
          Tanggal: '',
          Location: 'Z',
          Position: '',
          Allocation: '',
          Absensi: '',
        },
      ]),
    };

    const metrics = extractDailyMetricsFromWorkbook(sheets);
    assert.equal(metrics.length, 4);
    assert.deepEqual(
      metrics.map((m) => m.date),
      ['2026-10-10', '2026-10-19', '2026-11-13', '2026-12-14'],
    );
    assert.equal(metrics[0].target, 1);
    assert.equal(metrics[1].target, 7);
    assert.equal(metrics[1].totalPlaced, 7);
    assert.equal(metrics[2].dwPlaced, 3);
    assert.equal(metrics[2].kurirPlaced, 0);
    assert.equal(metrics[3].kurirPlaced, 8);
    assert.equal(metrics[3].fulfillmentRate, 80);
  });

  it('extracts & deduplicates talents across sheets while stripping invalid rows', () => {
    const sheets = {
      'GAJI MINGGU KE 3 NOV': makeMockSheet('GAJI MINGGU KE 3 NOV', [
        {
          'NIK KTP': '',
          'Nama Karyawan': 'Heri imansyah',
          'No Hp': '0823-7863-9805',
          'Nama Rekening': 'Heri Imansyah',
          'No Rekening': '1510640515',
          Bank: 'BCA',
          Posisi: 'Satria SS',
          'Staging/HUB Point': 'SS Kota Palembang - Talang Jambe',
          'Staging/HUB Code': 'TLJB0',
          '16-Nov': '1',
        },
      ]),
      'DATABASE YANG SUDAH BEKERJA': makeMockSheet('DATABASE YANG SUDAH BEKERJA', [
        {
          Timestamp: '10/5/2026 18:34:46',
          'Penempatan HUB': 'Kebayoran Baru',
          'NIK KTP': '3174071612011003',
          'Nama Lengkap': 'Anggi purnama',
          'Nomor Whatsapp Aktif': '085770412036',
          'Alamat Domisili Sekarang': 'Jl Radio dalam',
          'Nomor Rekening': '2190236181',
          'Nama Pemilik Rekening': 'Anggi purnama',
          Bank: 'BCA',
        },
        {
          'NIK KTP': '1671032509080007',
          'Nama Lengkap': '#N/A',
          Bank: '#REF!',
        },
      ]),
      Sheet11: makeMockSheet('Sheet11', [
        {
          'NIK KTP': '1606130811980001',
          'Nama Karyawan': 'Heri imansyah',
          'No Hp': '82378649805',
          Regional: 'SUMATERA',
        },
      ]),
      'Database Referensi dan yang bel': makeMockSheet(
        'Database Referensi dan yang bel',
        [
          {
            'Nomor KTP': '3403021010010002',
            Nama: 'Wahyu agung',
            'Nomor WA': '085714593408',
            Penempatan: 'TJHL0',
            Posisi: 'Sorter Staging',
            'Nama Bank': 'BCA',
            'Nomor Rekening': '5005582358',
            'Nama Pemilik Rekening': 'Wahyu agung',
            Status: 'DW VENDOR blm daftar',
          },
        ],
      ),
      'ON BOARD OCT': makeMockSheet('ON BOARD OCT', [
        {
          NIK: '3174071612011003',
          NAMA: 'Anggi purnama',
          'NO TELP': 'Jl Radio dalam',
          'JENIS PEKERJAAN': 'Satria SS',
          'PENEMPATAN HUB': 'KBYB0',
          TANGGAL: '10/10/2026 10:37',
        },
        {
          NIK: '10-10-2025',
          NAMA: '',
        },
      ]),
    };

    const talents = extractTalentsFromWorkbook(sheets);
    assert.equal(talents.length, 3);

    const heri = talents.find((t) => t.namaLengkap === 'Heri imansyah');
    assert.ok(heri);
    assert.equal(heri.nik, '1606130811980001');
    assert.equal(heri.penempatan, 'SS Kota Palembang - Talang Jambe (TLJB0)');

    const anggi = talents.find((t) => t.namaLengkap === 'Anggi purnama');
    assert.ok(anggi);
    assert.equal(anggi.noHp, '085770412036');
    assert.equal(anggi.posisi, 'Kurir');
    assert.equal(anggi.tanggalPenempatan, '2026-10-05');

    const wahyu = talents.find((t) => t.namaLengkap === 'Wahyu agung');
    assert.ok(wahyu);
    assert.equal(wahyu.posisi, 'DW');
    assert.equal(wahyu.status, 'Non-Aktif');
  });

  it('extracts shift attendance sessions from SHEET APRIL', () => {
    const talents = extractTalentsFromWorkbook({
      'GAJI MINGGU KE 3 NOV': makeMockSheet('GAJI MINGGU KE 3 NOV', [
        {
          'NIK KTP': '3172044309940007',
          'Nama Karyawan': 'Dewi septiani',
          'No Hp': '089683255264',
          'Nama Rekening': 'Dewi septiani',
          'No Rekening': '12345678',
          Bank: 'BCA',
          Posisi: 'Satria SDS SS',
          'Staging/HUB Point': 'SS Jakarta Utara - Koja',
          'Staging/HUB Code': 'KOJA0',
        },
      ]),
    });

    const sessions = extractAttendanceSessionsFromSheetApril(
      {
        'SHEET APRIL': makeMockSheet('SHEET APRIL', [
          {
            'No KTP': '3172044309940007',
            Nama: 'Dewi septiani',
            'No Hp': '89683255264',
            Position: 'Satria SDS SS',
            Shift: 'Non Shift',
            Date: '2026-11-16 15:06',
            'Check In Time': '2026-11-16 15:06',
            'Check Out Time': '2026-11-16 23:06',
            'Hub/Staging Code': 'KOJA0',
          },
          {
            'No KTP': '3172044309949999',
            Nama: 'Budi Sorter',
            'No Hp': '81200001111',
            Position: 'Sorter HUB',
            Shift: 'Shift 3',
            Date: '2026-11-16 22:00',
            'Check In Time': '2026-11-16 22:00',
            'Check Out Time': '2026-11-17 06:00',
            'Hub/Staging Code': 'SUNTER',
          },
        ]),
      },
      talents,
    );

    assert.equal(sessions.length, 2);
    const kurirSess = sessions.find((s) => s.posisi === 'Kurir');
    assert.ok(kurirSess);
    assert.equal(kurirSess.shift, 'Non Shift');
    assert.equal(kurirSess.jamMulai, '15:06');
    assert.equal(kurirSess.jamSelesai, '23:06');
    assert.equal(kurirSess.attendees[0].jenisBank, 'BCA');

    const dwSess = sessions.find((s) => s.posisi === 'DW');
    assert.ok(dwSess);
    assert.equal(dwSess.shift, 'Shift 3');
    assert.equal(dwSess.attendees[0].noHp, '081200001111');
  });
});
