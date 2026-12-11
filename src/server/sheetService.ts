import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ParsedSheetData,
  SheetCategory,
  SheetTabMeta,
  SheetTabsResponse,
} from '../types/sheet.js';
import {
  parseCsvBufferAsSheet,
  parseWorkbookBuffer,
  SPREADSHEET_EDIT_URL,
  SPREADSHEET_EXPORT_XLSX_URL,
  SPREADSHEET_ID,
} from '../utils/sheetLogic.js';

interface SheetCacheState {
  tabs: SheetTabMeta[];
  sheetsByName: Record<string, ParsedSheetData>;
  syncedAt: string;
  source: ParsedSheetData['source'];
  loadedAtMs: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MODULE_ROOT_DIR = path.resolve(CURRENT_DIR, '..', '..');

const CATEGORY_ORDER: Record<SheetCategory, number> = {
  'Pelamar Regional': 0,
  'Operasional & Talent Pool': 1,
  'Gaji & Invoice': 2,
  'Laporan & Rekap': 3,
};

let memoryCache: SheetCacheState | null = null;
let inFlightSync: Promise<SheetCacheState> | null = null;

function isServerless(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env.VERCEL ||
      env.VERCEL_ENV ||
      env.NOW_REGION ||
      env.AWS_LAMBDA_FUNCTION_NAME,
  );
}

function resolveWorkbookCachePath(): string {
  if (isServerless()) {
    return path.join(os.tmpdir(), 'aku-antar-data', 'sheets-cache.xlsx');
  }
  return path.resolve(process.cwd(), 'data', 'sheets-cache.xlsx');
}

function sortTabsByCategory(tabs: SheetTabMeta[]): SheetTabMeta[] {
  return [...tabs].sort((a, b) => {
    const catDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (catDiff !== 0) return catDiff;
    return 0;
  });
}

function writeWorkbookCache(buffer: Buffer): void {
  const targetPath = resolveWorkbookCachePath();
  try {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetPath, buffer);
  } catch {
    // Ignore disk cache errors in read-only environments
  }
}

function loadCachedWorkbook(): SheetCacheState | null {
  const candidates = [
    resolveWorkbookCachePath(),
    path.resolve(process.cwd(), 'data', 'sheets-cache.xlsx'),
    path.resolve(MODULE_ROOT_DIR, 'data', 'sheets-cache.xlsx'),
  ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const buf = fs.readFileSync(candidate);
      const stat = fs.statSync(candidate);
      const syncedAt = stat.mtime.toISOString();
      const parsed = parseWorkbookBuffer(buf, syncedAt, 'cache');
      if (parsed.tabs.length > 0) {
        return {
          tabs: sortTabsByCategory(parsed.tabs),
          sheetsByName: parsed.sheetsByName,
          syncedAt,
          source: 'cache',
          loadedAtMs: Date.now(),
        };
      }
    } catch {
      // Try next fallback candidate
    }
  }
  return null;
}

function loadFallbackCsvWorkbook(): SheetCacheState | null {
  const candidates = [
    path.resolve(
      process.cwd(),
      'public',
      'assets',
      'aistudio',
      'ANTER_AJA_OKE_SIP_429b6f2f',
    ),
    path.resolve(
      MODULE_ROOT_DIR,
      'public',
      'assets',
      'aistudio',
      'ANTER_AJA_OKE_SIP_429b6f2f',
    ),
  ];

  for (const csvPath of candidates) {
    if (!fs.existsSync(csvPath)) {
      continue;
    }
    try {
      const csvText = fs.readFileSync(csvPath, 'utf-8');
      const syncedAt = new Date().toISOString();
      const parsed = parseCsvBufferAsSheet(
        'JABODETABEK',
        csvText,
        syncedAt,
        'fallback-csv',
      );
      return {
        tabs: [parsed.meta],
        sheetsByName: { [parsed.meta.name]: parsed },
        syncedAt,
        source: 'fallback-csv',
        loadedAtMs: Date.now(),
      };
    } catch {
      // Try next candidate
    }
  }
  return null;
}

async function fetchLiveWorkbook(forceRefresh = false): Promise<SheetCacheState> {
  const controller = new AbortController();
  const fetchTimeoutMs = isServerless() ? (forceRefresh ? 7500 : 4000) : 15000;
  const timeout = setTimeout(() => controller.abort(), fetchTimeoutMs);

  try {
    const response = await fetch(SPREADSHEET_EXPORT_XLSX_URL, {
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      throw new Error('Google Spreadsheet mengembalikan halaman HTML, bukan file XLSX.');
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const syncedAt = new Date().toISOString();
    const parsed = parseWorkbookBuffer(buffer, syncedAt, 'google-sheet');
    if (parsed.tabs.length === 0) {
      throw new Error('Spreadsheet tidak memiliki tab data yang terbaca.');
    }

    writeWorkbookCache(buffer);
    const state: SheetCacheState = {
      tabs: sortTabsByCategory(parsed.tabs),
      sheetsByName: parsed.sheetsByName,
      syncedAt,
      source: 'google-sheet',
      loadedAtMs: Date.now(),
    };
    memoryCache = state;
    return state;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSheetWorkbookState(
  forceRefresh = false,
): Promise<SheetCacheState> {
  if (
    !forceRefresh &&
    memoryCache &&
    Date.now() - memoryCache.loadedAtMs < CACHE_TTL_MS
  ) {
    return memoryCache;
  }

  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    try {
      return await fetchLiveWorkbook(forceRefresh);
    } catch (liveErr) {
      if (!forceRefresh && memoryCache) {
        return memoryCache;
      }
      const cached = loadCachedWorkbook();
      if (cached) {
        memoryCache = cached;
        return cached;
      }
      const csvFallback = loadFallbackCsvWorkbook();
      if (csvFallback) {
        memoryCache = csvFallback;
        return csvFallback;
      }
      throw liveErr;
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

export async function getSheetTabsPayload(
  forceRefresh = false,
): Promise<SheetTabsResponse> {
  const state = await getSheetWorkbookState(forceRefresh);
  return {
    spreadsheetId: SPREADSHEET_ID,
    spreadsheetUrl: SPREADSHEET_EDIT_URL,
    syncedAt: state.syncedAt,
    source: state.source,
    tabs: state.tabs,
  };
}

export async function getSingleSheetPayload(
  requestedName: string,
  forceRefresh = false,
): Promise<ParsedSheetData | null> {
  const state = await getSheetWorkbookState(forceRefresh);
  if (state.sheetsByName[requestedName]) {
    return state.sheetsByName[requestedName];
  }
  const normalizedTarget = requestedName.trim().toLowerCase();
  const matchingKey = Object.keys(state.sheetsByName).find(
    (key) => key.trim().toLowerCase() === normalizedTarget,
  );
  return matchingKey ? state.sheetsByName[matchingKey] : null;
}
