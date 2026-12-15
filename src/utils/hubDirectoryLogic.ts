import {
  ANTARAJA_HUB_DIRECTORY,
  type AntarajaHubRecord,
} from '../data/antarajaHubs.js';

export interface HubDirectoryFilters {
  search: string;
  wilayah: string;
  type: string;
  hub: string;
  onlyWithStagingCode?: boolean;
}

export interface WilayahSummaryItem {
  wilayah: string;
  total: number;
  stagingCount: number;
}

export interface HubDirectorySummary {
  totalLocations: number;
  totalStagingCodes: number;
  totalParentHubs: number;
  totalWilayah: number;
  byWilayah: WilayahSummaryItem[];
}

export function isValidStagingCode(rawCode: string | undefined | null): boolean {
  const clean = String(rawCode ?? '').trim();
  if (!clean || clean === '-' || clean === '—') return false;
  return true;
}

export function getValidStagingCodes(
  records: AntarajaHubRecord[] = ANTARAJA_HUB_DIRECTORY,
): string[] {
  const seen = new Set<string>();
  for (const item of records) {
    const code = item.stagingCode.trim();
    if (isValidStagingCode(code)) {
      seen.add(code);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, 'en'));
}

export const ANTARAJA_STAGING_CODES: string[] = getValidStagingCodes(
  ANTARAJA_HUB_DIRECTORY,
);

export function findHubByStagingCode(
  code: string,
  records: AntarajaHubRecord[] = ANTARAJA_HUB_DIRECTORY,
): AntarajaHubRecord | undefined {
  const normalized = code.trim().toUpperCase();
  if (!normalized || !isValidStagingCode(normalized)) return undefined;
  return records.find((r) => r.stagingCode.trim().toUpperCase() === normalized);
}

export function getDistinctHubFieldValues(
  records: AntarajaHubRecord[] = ANTARAJA_HUB_DIRECTORY,
): {
  wilayahs: string[];
  types: string[];
  parentHubs: string[];
} {
  const wilayahs: string[] = [];
  const wilayahSet = new Set<string>();
  const typeSet = new Set<string>();
  const hubSet = new Set<string>();

  for (const item of records) {
    if (item.wilayah && !wilayahSet.has(item.wilayah)) {
      wilayahSet.add(item.wilayah);
      wilayahs.push(item.wilayah);
    }
    if (item.type) typeSet.add(item.type);
    if (item.hub && item.hub !== '-') hubSet.add(item.hub);
  }

  return {
    wilayahs,
    types: Array.from(typeSet).sort((a, b) => a.localeCompare(b, 'en')),
    parentHubs: Array.from(hubSet).sort((a, b) => a.localeCompare(b, 'en')),
  };
}

export function filterHubDirectory(
  records: AntarajaHubRecord[],
  filters: HubDirectoryFilters,
): AntarajaHubRecord[] {
  const q = filters.search.trim().toLowerCase();

  return records.filter((item) => {
    if (filters.wilayah !== 'Semua' && item.wilayah !== filters.wilayah) {
      return false;
    }
    if (filters.type !== 'Semua' && item.type !== filters.type) {
      return false;
    }
    if (filters.hub !== 'Semua' && item.hub !== filters.hub) {
      return false;
    }
    if (filters.onlyWithStagingCode && !isValidStagingCode(item.stagingCode)) {
      return false;
    }
    if (!q) return true;

    return (
      item.stagingCode.toLowerCase().includes(q) ||
      item.stagingPoint.toLowerCase().includes(q) ||
      item.hub.toLowerCase().includes(q) ||
      item.wilayah.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q) ||
      item.area.toLowerCase().includes(q) ||
      item.alamat.toLowerCase().includes(q)
    );
  });
}

export function computeHubDirectorySummary(
  records: AntarajaHubRecord[] = ANTARAJA_HUB_DIRECTORY,
): HubDirectorySummary {
  const wilayahMap = new Map<string, { total: number; codes: Set<string> }>();
  const allCodes = new Set<string>();
  const parentHubs = new Set<string>();

  for (const item of records) {
    if (item.hub && item.hub !== '-') {
      parentHubs.add(item.hub);
    }
    const bucket = wilayahMap.get(item.wilayah) ?? {
      total: 0,
      codes: new Set<string>(),
    };
    bucket.total += 1;
    if (isValidStagingCode(item.stagingCode)) {
      const code = item.stagingCode.trim();
      bucket.codes.add(code);
      allCodes.add(code);
    }
    wilayahMap.set(item.wilayah, bucket);
  }

  const byWilayah: WilayahSummaryItem[] = Array.from(wilayahMap.entries()).map(
    ([wilayah, info]) => ({
      wilayah,
      total: info.total,
      stagingCount: info.codes.size,
    }),
  );

  return {
    totalLocations: records.length,
    totalStagingCodes: allCodes.size,
    totalParentHubs: parentHubs.size,
    totalWilayah: byWilayah.length,
    byWilayah,
  };
}

export function buildKurirHubFilterOptions(
  sessionPlacements: string[],
  stagingCodes: string[] = ANTARAJA_STAGING_CODES,
): string[] {
  const merged = new Set<string>(stagingCodes);
  for (const p of sessionPlacements) {
    const clean = p.trim();
    if (clean) merged.add(clean);
  }
  return Array.from(merged).sort((a, b) => a.localeCompare(b, 'en'));
}
