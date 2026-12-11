import type {
  DailyPlacementMetric,
  ShiftAttendanceSession,
  TalentRecord,
} from '../types/talent';

export const ANTARAJA_HUBS: string[] = [
  'Kebayoran Baru (KBYB0)',
  'Sunter Hub',
  'Halim Hub',
  'Pasar Minggu (PSMG0)',
  'Palangka Raya (PHND0)',
  'Balikpapan - Batu Ampar (BAMP0)',
  'Balikpapan - Gunung Bahagia (GNBH0)',
  'Palembang - Talang Jambe (TLJB0)',
  'Bekasi Timur (BKST0)',
  'Koja (KOJA0)',
];

export const BANK_OPTIONS: string[] = [
  'BCA',
  'BRI',
  'Mandiri',
  'BNI',
  'CIMB Niaga',
  'BSI',
  'SeaBank',
  'Bank Jago',
  'Permata',
  'Danamon',
  'Lainnya',
];

// All operational records are sourced live from the connected Google Spreadsheet
// and user-persisted overrides; dummy sample records have been removed.
export const INITIAL_TALENTS: TalentRecord[] = [];

export const BASE_DAILY_PLACEMENT_METRICS: DailyPlacementMetric[] = [];

export const SEED_TALENT_IDS = new Set<string>();

export const SHIFT_OPTIONS: string[] = [
  'Shift 1',
  'Shift 2',
  'Shift 3',
  'Non Shift',
];

export const INITIAL_ATTENDANCE_SESSIONS: ShiftAttendanceSession[] = [];
