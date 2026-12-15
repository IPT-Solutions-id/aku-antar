import test from 'node:test';
import assert from 'node:assert/strict';
import { ANTARAJA_HUB_DIRECTORY } from '../data/antarajaHubs.js';
import {
  ANTARAJA_STAGING_CODES,
  buildKurirHubFilterOptions,
  computeHubDirectorySummary,
  filterHubDirectory,
  findHubByStagingCode,
  getValidStagingCodes,
  isValidStagingCode,
} from './hubDirectoryLogic.js';

test('ANTARAJA_HUB_DIRECTORY loads all 281 records across 9 regions', () => {
  assert.equal(ANTARAJA_HUB_DIRECTORY.length, 281);
  const summary = computeHubDirectorySummary(ANTARAJA_HUB_DIRECTORY);
  assert.equal(summary.totalLocations, 281);
  assert.equal(summary.totalWilayah, 9);
  assert.equal(summary.totalStagingCodes, 260);
});

test('getValidStagingCodes includes only non-dash unique staging codes', () => {
  assert.equal(ANTARAJA_STAGING_CODES.length, 260);
  assert.equal(ANTARAJA_STAGING_CODES.includes('-'), false);
  assert.equal(ANTARAJA_STAGING_CODES.includes(''), false);
  assert.equal(ANTARAJA_STAGING_CODES.includes('KEMB0'), true);
  assert.equal(ANTARAJA_STAGING_CODES.includes('KBYB0'), true);
  assert.equal(ANTARAJA_STAGING_CODES.includes('TEGM'), true);
  assert.equal(isValidStagingCode('-'), false);
  assert.equal(isValidStagingCode('KEMB0'), true);

  const uniqueCount = new Set(getValidStagingCodes(ANTARAJA_HUB_DIRECTORY)).size;
  assert.equal(uniqueCount, ANTARAJA_STAGING_CODES.length);
});

test('filterHubDirectory filters by wilayah, type, hub, stagingOnly, and search query', () => {
  const dkiHubs = filterHubDirectory(ANTARAJA_HUB_DIRECTORY, {
    search: '',
    wilayah: 'DKI JAKARTA',
    type: 'HUB',
    hub: 'Semua',
  });
  assert.equal(dkiHubs.length, 2);

  const byCode = filterHubDirectory(ANTARAJA_HUB_DIRECTORY, {
    search: 'KEMB0',
    wilayah: 'Semua',
    type: 'Semua',
    hub: 'Semua',
  });
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].stagingPoint, 'Kembangan Utara');

  const stagingOnly = filterHubDirectory(ANTARAJA_HUB_DIRECTORY, {
    search: '',
    wilayah: 'Semua',
    type: 'Semua',
    hub: 'Semua',
    onlyWithStagingCode: true,
  });
  assert.equal(stagingOnly.every((r) => isValidStagingCode(r.stagingCode)), true);
});

test('findHubByStagingCode and buildKurirHubFilterOptions preserve staging codes and legacy session hubs', () => {
  const match = findHubByStagingCode('kbyb0');
  assert.ok(match);
  assert.equal(match.stagingPoint, 'Kebayoran Baru');
  assert.equal(match.hub, 'HLM');

  assert.equal(findHubByStagingCode('-'), undefined);

  const options = buildKurirHubFilterOptions(['SUNTER HUB', 'KBYB0']);
  assert.equal(options.includes('SUNTER HUB'), true);
  assert.equal(options.includes('KBYB0'), true);
  assert.equal(options.includes('-'), false);
});
