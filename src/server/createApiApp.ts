import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DailyPlacementMetric,
  ShiftAttendanceFormInput,
  ShiftAttendanceSession,
  ShiftAttendee,
  TalentFormInput,
  TalentRecord,
} from '../types/talent.ts';
import {
  extractAttendanceSessionsFromSheetApril,
  extractDailyMetricsFromWorkbook,
  extractTalentsFromWorkbook,
  isLegacyDummySessionId,
  isLegacyDummyTalentId,
} from '../utils/sheetDashboardSync.js';
import {
  validateSessionAttendanceConflicts,
  validateTalentInput,
} from '../utils/talentLogic.js';
import {
  getSheetTabsPayload,
  getSheetWorkbookState,
  getSingleSheetPayload,
} from './sheetService.js';

export interface PersistedDatabase {
  talents: TalentRecord[];
  dailyMetrics: DailyPlacementMetric[];
  attendanceSessions: ShiftAttendanceSession[];
  deletedTalentIds?: string[];
  deletedSessionIds?: string[];
}

export function isServerlessRuntime(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env.VERCEL ||
      env.VERCEL_ENV ||
      env.NOW_REGION ||
      env.AWS_LAMBDA_FUNCTION_NAME,
  );
}

export function resolveDatabasePaths(
  cwd: string = process.cwd(),
  env: Record<string, string | undefined> = process.env,
): { primaryPath: string; seedFallbackPath: string; mode: 'local-file' | 'tmp-serverless' } {
  const localPath = path.resolve(cwd, 'data', 'talent-pool.json');
  if (isServerlessRuntime(env)) {
    return {
      primaryPath: path.join(os.tmpdir(), 'aku-antar-data', 'talent-pool.json'),
      seedFallbackPath: localPath,
      mode: 'tmp-serverless',
    };
  }
  return {
    primaryPath: localPath,
    seedFallbackPath: localPath,
    mode: 'local-file',
  };
}

let memoryFallbackDb: PersistedDatabase | null = null;

function createEmptyDatabase(): PersistedDatabase {
  return {
    talents: [],
    dailyMetrics: [],
    attendanceSessions: [],
    deletedTalentIds: [],
    deletedSessionIds: [],
  };
}

function normalizeParsedDatabase(
  parsed: Partial<PersistedDatabase>,
): PersistedDatabase {
  const cleanTalents = Array.isArray(parsed.talents)
    ? parsed.talents.filter((item) => item && !isLegacyDummyTalentId(item.id))
    : [];
  const cleanSessions = Array.isArray(parsed.attendanceSessions)
    ? parsed.attendanceSessions.filter(
        (item) => item && !isLegacyDummySessionId(item.id),
      )
    : [];

  return {
    talents: cleanTalents,
    dailyMetrics: [],
    attendanceSessions: cleanSessions,
    deletedTalentIds: Array.isArray(parsed.deletedTalentIds)
      ? parsed.deletedTalentIds
      : [],
    deletedSessionIds: Array.isArray(parsed.deletedSessionIds)
      ? parsed.deletedSessionIds
      : [],
  };
}

function ensureDatabase(): PersistedDatabase {
  const { primaryPath, seedFallbackPath } = resolveDatabasePaths();
  const primaryDir = path.dirname(primaryPath);

  if (fs.existsSync(primaryPath)) {
    try {
      const raw = fs.readFileSync(primaryPath, 'utf-8');
      const parsed = normalizeParsedDatabase(
        JSON.parse(raw) as Partial<PersistedDatabase>,
      );
      memoryFallbackDb = parsed;
      return parsed;
    } catch {
      // Fall through to fallback
    }
  }

  let initialDb = createEmptyDatabase();
  if (seedFallbackPath !== primaryPath && fs.existsSync(seedFallbackPath)) {
    try {
      const rawSeed = fs.readFileSync(seedFallbackPath, 'utf-8');
      initialDb = normalizeParsedDatabase(
        JSON.parse(rawSeed) as Partial<PersistedDatabase>,
      );
    } catch {
      initialDb = createEmptyDatabase();
    }
  }

  try {
    if (!fs.existsSync(primaryDir)) {
      fs.mkdirSync(primaryDir, { recursive: true });
    }
    fs.writeFileSync(primaryPath, JSON.stringify(initialDb, null, 2), 'utf-8');
  } catch {
    // Keep memoryFallbackDb if disk is non-writable
  }

  memoryFallbackDb = initialDb;
  return initialDb;
}

function saveDatabase(db: PersistedDatabase): void {
  memoryFallbackDb = db;
  const { primaryPath } = resolveDatabasePaths();
  const primaryDir = path.dirname(primaryPath);

  try {
    if (!fs.existsSync(primaryDir)) {
      fs.mkdirSync(primaryDir, { recursive: true });
    }
    fs.writeFileSync(primaryPath, JSON.stringify(db, null, 2), 'utf-8');
  } catch {
    // Graceful fallback in memory if disk writes are blocked
  }
}

async function getWorkbookDerivedPayload() {
  try {
    const state = await getSheetWorkbookState(false);
    const talents = extractTalentsFromWorkbook(state.sheetsByName);
    const dailyMetrics = extractDailyMetricsFromWorkbook(state.sheetsByName);
    const attendanceSessions = extractAttendanceSessionsFromSheetApril(
      state.sheetsByName,
      talents,
    );
    return { talents, dailyMetrics, attendanceSessions };
  } catch {
    return {
      talents: [] as TalentRecord[],
      dailyMetrics: [] as DailyPlacementMetric[],
      attendanceSessions: [] as ShiftAttendanceSession[],
    };
  }
}

function mergeTalentsWithDb(
  syncedTalents: TalentRecord[],
  db: PersistedDatabase,
): TalentRecord[] {
  const deletedSet = new Set(db.deletedTalentIds ?? []);
  const syncedIdSet = new Set(syncedTalents.map((t) => t.id));
  const overrideById = new Map(db.talents.map((t) => [t.id, t]));

  const customAdditions = db.talents.filter((t) => !syncedIdSet.has(t.id));
  const mergedSynced = syncedTalents
    .filter((t) => !deletedSet.has(t.id))
    .map((t) => overrideById.get(t.id) ?? t);

  return [...customAdditions, ...mergedSynced];
}

function mergeSessionsWithDb(
  syncedSessions: ShiftAttendanceSession[],
  db: PersistedDatabase,
): ShiftAttendanceSession[] {
  const deletedSet = new Set(db.deletedSessionIds ?? []);
  const syncedIdSet = new Set(syncedSessions.map((s) => s.id));
  const overrideById = new Map(
    db.attendanceSessions.map((s) => [s.id, s]),
  );

  const customAdditions = db.attendanceSessions.filter(
    (s) => !syncedIdSet.has(s.id),
  );
  const mergedSynced = syncedSessions
    .filter((s) => !deletedSet.has(s.id))
    .map((s) => overrideById.get(s.id) ?? s);

  return [...customAdditions, ...mergedSynced];
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const { mode } = resolveDatabasePaths();
    const moduleRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      '..',
    );
    const hasBundledCache =
      fs.existsSync(path.resolve(process.cwd(), 'data', 'sheets-cache.xlsx')) ||
      fs.existsSync(path.resolve(moduleRoot, 'data', 'sheets-cache.xlsx'));
    res.json({
      status: 'ok',
      app: 'AKU ANTAR',
      storageMode: mode,
      serverless: isServerlessRuntime(),
      hasBundledCache,
    });
  });

  app.get('/api/talents', async (_req, res) => {
    const db =
      memoryFallbackDb && isServerlessRuntime()
        ? memoryFallbackDb
        : ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const talents = mergeTalentsWithDb(derived.talents, db);
    res.json({
      talents,
      dailyMetrics: derived.dailyMetrics,
    });
  });

  app.post('/api/talents', async (req, res) => {
    const payload = req.body as TalentFormInput;
    const validation = validateTalentInput(payload);
    if (!validation.valid) {
      res.status(400).json({
        message: 'Data tidak valid. Periksa kembali field yang wajib diisi.',
        errors: validation.errors,
      });
      return;
    }

    const db = ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const mergedTalents = mergeTalentsWithDb(derived.talents, db);
    const cleanNik = payload.nik.replace(/\s+/g, '');
    if (mergedTalents.some((item) => item.nik === cleanNik)) {
      res.status(409).json({
        message: 'NIK sudah terdaftar pada database talent pool.',
        errors: { nik: 'NIK ini sudah terdaftar dalam sistem.' },
      });
      return;
    }

    const latestMetricDate =
      derived.dailyMetrics[derived.dailyMetrics.length - 1]?.date ??
      new Date().toISOString().slice(0, 10);

    const newRecord: TalentRecord = {
      id: `aku-ant-${Date.now()}`,
      namaLengkap: payload.namaLengkap.trim(),
      nik: cleanNik,
      noHp: payload.noHp.replace(/[\s-]/g, ''),
      alamatDomisili: payload.alamatDomisili.trim(),
      noRekening: payload.noRekening.replace(/[\s-]/g, ''),
      namaPenerima: payload.namaPenerima.trim(),
      jenisBank: payload.jenisBank.trim(),
      posisi: payload.posisi,
      penempatan: payload.penempatan.trim(),
      status: payload.status,
      tanggalPenempatan: payload.tanggalPenempatan?.trim() || latestMetricDate,
      updatedAt: new Date().toISOString(),
    };

    db.talents = [newRecord, ...db.talents];
    saveDatabase(db);
    res.status(201).json(newRecord);
  });

  app.patch('/api/talents/:id', async (req, res) => {
    const { id } = req.params;
    const db = ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const mergedTalents = mergeTalentsWithDb(derived.talents, db);
    const existing = mergedTalents.find((item) => item.id === id);

    if (!existing) {
      res.status(404).json({ message: 'Data talent tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<TalentFormInput>;
    const patchKeys = Object.keys(body);
    const isStatusOnlyPatch =
      patchKeys.length > 0 &&
      patchKeys.every((key) => key === 'status') &&
      (body.status === 'Aktif' || body.status === 'Non-Aktif');

    if (isStatusOnlyPatch) {
      const updatedRecord: TalentRecord = {
        ...existing,
        status: body.status!,
        updatedAt: new Date().toISOString(),
      };
      const dbIndex = db.talents.findIndex((item) => item.id === id);
      if (dbIndex === -1) {
        db.talents = [updatedRecord, ...db.talents];
      } else {
        db.talents[dbIndex] = updatedRecord;
      }
      saveDatabase(db);
      res.json(updatedRecord);
      return;
    }

    const merged: TalentFormInput = {
      namaLengkap: body.namaLengkap ?? existing.namaLengkap,
      nik: body.nik ?? existing.nik,
      noHp: body.noHp ?? existing.noHp,
      alamatDomisili: body.alamatDomisili ?? existing.alamatDomisili,
      noRekening: body.noRekening ?? existing.noRekening,
      namaPenerima: body.namaPenerima ?? existing.namaPenerima,
      jenisBank: body.jenisBank ?? existing.jenisBank,
      posisi: body.posisi ?? existing.posisi,
      penempatan: body.penempatan ?? existing.penempatan,
      status: body.status ?? existing.status,
      tanggalPenempatan: body.tanggalPenempatan ?? existing.tanggalPenempatan,
    };

    const validation = validateTalentInput(merged);
    if (!validation.valid) {
      res.status(400).json({
        message: 'Perubahan data tidak valid.',
        errors: validation.errors,
      });
      return;
    }

    const cleanNik = merged.nik.replace(/\s+/g, '');
    if (mergedTalents.some((item) => item.id !== id && item.nik === cleanNik)) {
      res.status(409).json({
        message: 'NIK sudah digunakan oleh talent lain.',
        errors: { nik: 'NIK ini sudah terdaftar pada talent lain.' },
      });
      return;
    }

    const updatedRecord: TalentRecord = {
      ...existing,
      namaLengkap: merged.namaLengkap.trim(),
      nik: cleanNik,
      noHp: merged.noHp.replace(/[\s-]/g, ''),
      alamatDomisili: merged.alamatDomisili.trim(),
      noRekening: merged.noRekening.replace(/[\s-]/g, ''),
      namaPenerima: merged.namaPenerima.trim(),
      jenisBank: merged.jenisBank.trim(),
      posisi: merged.posisi,
      penempatan: merged.penempatan.trim(),
      status: merged.status,
      tanggalPenempatan: merged.tanggalPenempatan || existing.tanggalPenempatan,
      updatedAt: new Date().toISOString(),
    };

    const dbIndex = db.talents.findIndex((item) => item.id === id);
    if (dbIndex === -1) {
      db.talents = [updatedRecord, ...db.talents];
    } else {
      db.talents[dbIndex] = updatedRecord;
    }
    saveDatabase(db);
    res.json(updatedRecord);
  });

  app.delete('/api/talents/:id', async (req, res) => {
    const { id } = req.params;
    const db = ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const inDb = db.talents.some((item) => item.id === id);
    const inSynced = derived.talents.some((item) => item.id === id);

    if (!inDb && !inSynced) {
      res.status(404).json({ message: 'Data talent tidak ditemukan.' });
      return;
    }

    db.talents = db.talents.filter((item) => item.id !== id);
    if (inSynced) {
      const deleted = new Set(db.deletedTalentIds ?? []);
      deleted.add(id);
      db.deletedTalentIds = Array.from(deleted);
    }
    saveDatabase(db);
    res.json({ deleted: true, id });
  });

  app.get('/api/attendance', async (_req, res) => {
    const db =
      memoryFallbackDb && isServerlessRuntime()
        ? memoryFallbackDb
        : ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const sessions = mergeSessionsWithDb(derived.attendanceSessions, db);
    res.json({ sessions });
  });

  app.post('/api/attendance', (req, res) => {
    const body = req.body as Partial<ShiftAttendanceFormInput>;
    if (body.posisi !== 'Kurir' && body.posisi !== 'DW') {
      res.status(400).json({ message: 'Posisi wajib Kurir atau DW.' });
      return;
    }
    if (
      !body.tanggal?.trim() ||
      !body.shift?.trim() ||
      !body.jamMulai?.trim() ||
      !body.jamSelesai?.trim() ||
      !body.penempatan?.trim()
    ) {
      res.status(400).json({
        message:
          'Tanggal, Shift, Jam Mulai, Jam Selesai, dan Lokasi Penempatan Hub wajib diisi.',
      });
      return;
    }
    const requestMp = Number(body.requestMp);
    if (!Number.isFinite(requestMp) || requestMp < 1) {
      res.status(400).json({ message: 'Request MP minimal 1 personel.' });
      return;
    }

    const db = ensureDatabase();
    const newSession: ShiftAttendanceSession = {
      id: `att-sess-${Date.now()}`,
      posisi: body.posisi,
      tanggal: body.tanggal.trim(),
      shift: body.shift.trim(),
      jamMulai: body.jamMulai.trim(),
      jamSelesai: body.jamSelesai.trim(),
      penempatan: body.penempatan.trim(),
      requestMp: Math.round(requestMp),
      attendees: [],
      updatedAt: new Date().toISOString(),
    };

    db.attendanceSessions = [newSession, ...db.attendanceSessions];
    saveDatabase(db);
    res.status(201).json(newSession);
  });

  app.patch('/api/attendance/:id', async (req, res) => {
    const { id } = req.params;
    const db = ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const mergedSessions = mergeSessionsWithDb(derived.attendanceSessions, db);
    const existing = mergedSessions.find((item) => item.id === id);

    if (!existing) {
      res.status(404).json({ message: 'Sesi absensi tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<ShiftAttendanceSession>;

    const nextRequestMp =
      body.requestMp !== undefined
        ? Math.max(1, Math.round(Number(body.requestMp) || 1))
        : existing.requestMp;

    const nextAttendees: ShiftAttendee[] = Array.isArray(body.attendees)
      ? body.attendees
      : existing.attendees;

    const updated: ShiftAttendanceSession = {
      ...existing,
      tanggal: body.tanggal?.trim() || existing.tanggal,
      shift: body.shift?.trim() || existing.shift,
      jamMulai:
        body.jamMulai !== undefined ? body.jamMulai.trim() : existing.jamMulai,
      jamSelesai:
        body.jamSelesai !== undefined
          ? body.jamSelesai.trim()
          : existing.jamSelesai,
      penempatan: body.penempatan?.trim() || existing.penempatan,
      requestMp: nextRequestMp,
      attendees: nextAttendees,
      updatedAt: new Date().toISOString(),
    };

    const conflictCheck = validateSessionAttendanceConflicts(
      mergedSessions,
      updated,
    );
    if (!conflictCheck.valid) {
      res.status(409).json({
        message:
          conflictCheck.message ||
          'Terjadi double absen pada tanggal yang sama.',
      });
      return;
    }

    const dbIndex = db.attendanceSessions.findIndex((item) => item.id === id);
    if (dbIndex === -1) {
      db.attendanceSessions = [updated, ...db.attendanceSessions];
    } else {
      db.attendanceSessions[dbIndex] = updated;
    }
    saveDatabase(db);
    res.json(updated);
  });

  app.delete('/api/attendance/:id', async (req, res) => {
    const { id } = req.params;
    const db = ensureDatabase();
    const derived = await getWorkbookDerivedPayload();
    const inDb = db.attendanceSessions.some((item) => item.id === id);
    const inSynced = derived.attendanceSessions.some((item) => item.id === id);

    if (!inDb && !inSynced) {
      res.status(404).json({ message: 'Sesi absensi tidak ditemukan.' });
      return;
    }

    db.attendanceSessions = db.attendanceSessions.filter(
      (item) => item.id !== id,
    );
    if (inSynced) {
      const deleted = new Set(db.deletedSessionIds ?? []);
      deleted.add(id);
      db.deletedSessionIds = Array.from(deleted);
    }
    saveDatabase(db);
    res.json({ deleted: true, id });
  });

  app.get('/api/sheets/tabs', async (_req, res) => {
    try {
      const payload = await getSheetTabsPayload(false);
      res.json(payload);
    } catch (error) {
      res.status(502).json({
        message:
          error instanceof Error
            ? `Gagal membaca Google Spreadsheet: ${error.message}`
            : 'Gagal membaca daftar tab Google Spreadsheet.',
      });
    }
  });

  app.get('/api/sheets/tab', async (req, res) => {
    const requestedName =
      typeof req.query.name === 'string' ? req.query.name : '';
    if (!requestedName.trim()) {
      res.status(400).json({ message: 'Parameter nama sheet wajib diisi.' });
      return;
    }

    try {
      const sheet = await getSingleSheetPayload(requestedName, false);
      if (!sheet) {
        res.status(404).json({
          message: `Sheet "${requestedName}" tidak ditemukan di workbook.`,
        });
        return;
      }
      res.json(sheet);
    } catch (error) {
      res.status(502).json({
        message:
          error instanceof Error
            ? `Gagal memuat sheet "${requestedName}": ${error.message}`
            : `Gagal memuat sheet "${requestedName}".`,
      });
    }
  });

  app.post('/api/sheets/sync', async (_req, res) => {
    try {
      const payload = await getSheetTabsPayload(true);
      res.json(payload);
    } catch (error) {
      res.status(502).json({
        message:
          error instanceof Error
            ? `Sinkronisasi Google Sheet gagal: ${error.message}`
            : 'Sinkronisasi Google Sheet gagal.',
      });
    }
  });

  return app;
}
