#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { writeFileAtomic, writeJsonAtomic } = require('./atomic-write');
const vm = require('vm');
const { File } = require('buffer');

if (typeof globalThis.File === 'undefined') {
  globalThis.File = File;
}

const cheerio = require('cheerio');
const { fetchTextWithRetry, fetchBinaryWithRetry, formatFetchError } = require('./network-resilience');

const ROOT = path.resolve(__dirname, '..');
const DATABASE_PATH = path.join(ROOT, 'content', 'database.json');
const INDEX_PATH = require('./web-source').UI_SOURCE_PATH;
const OUTPUT_ROOT = path.join(ROOT, 'web', 'dbd_images');
const REPORT_PATH = path.join(ROOT, 'review', 'map-layouts-audit.json');

const HENS_ORIGIN = 'https://hens333.com';
const HENS_CALLOUTS_URL = `${HENS_ORIGIN}/callouts`;

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run') || args.has('--check');
const refresh = args.has('--refresh');
const checkMode = args.has('--check');
const upgradeLegacy = args.has('--upgrade-legacy');
const healthCheckOnly = args.has('--health-check');
const NETWORK_OPTIONS = {
  retries: 3,
  timeoutMs: 15000,
  baseDelayMs: 400,
  maxDelayMs: 4500
};

function fail(message) {
  console.error(`sync-map-layouts: ${message}`);
  process.exit(1);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function ensureDir(filePath) {
  fs.mkdirSync(filePath, { recursive: true });
}

function normalizeKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2019']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2019']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'map_layout';
}

function normalizeMapName(value) {
  return String(value || '').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();
}

function parseObjectLiteralFromIndex(html, marker) {
  const markerIndex = html.indexOf(marker);
  if (markerIndex < 0) {
    throw new Error(`Marker not found: ${marker}`);
  }

  const objectStart = html.indexOf('{', markerIndex);
  if (objectStart < 0) {
    throw new Error(`Could not find object start after marker: ${marker}`);
  }

  let depth = 0;
  let objectEnd = -1;
  for (let index = objectStart; index < html.length; index += 1) {
    const char = html[index];
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        objectEnd = index;
        break;
      }
    }
  }

  if (objectEnd < 0) {
    throw new Error(`Could not find object end for marker: ${marker}`);
  }

  const objectLiteral = html.slice(objectStart, objectEnd + 1);
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(`DATA = ${objectLiteral};`, sandbox, { timeout: 3000 });
  return sandbox.DATA;
}

function buildMapCandidates(mapName) {
  const normalized = normalizeMapName(mapName);
  const candidates = [normalized];

  const withoutThe = normalized.replace(/^The\s+/i, '').trim();
  if (withoutThe && withoutThe !== normalized) {
    candidates.push(withoutThe);
  }
  if (withoutThe) {
    candidates.push(`The ${withoutThe}`);
  }

  if (/^Raccoon City Police Station\s+/i.test(normalized)) {
    candidates.push(normalized.replace(/^Raccoon City Police Station\s+/i, 'RPD '));
  }

  if (/Treatment Theater/i.test(normalized)) {
    candidates.push(normalized.replace(/Treatment Theater/gi, 'Treatment Theatre'));
  }
  if (/Treatment Theatre/i.test(normalized)) {
    candidates.push(normalized.replace(/Treatment Theatre/gi, 'Treatment Theater'));
  }

  return [...new Set(candidates.map((value) => value.trim()).filter(Boolean))];
}

function resolveCurrentMapLayouts(mapLayouts, mapName) {
  const normalized = normalizeMapName(mapName);
  const withoutThe = normalized.replace(/^The\s+/i, '').trim();
  const withThe = withoutThe ? `The ${withoutThe}` : normalized;

  const direct = mapLayouts[normalized];
  if (Array.isArray(direct)) return direct;

  const noThe = mapLayouts[withoutThe];
  if (Array.isArray(noThe)) return noThe;

  const yesThe = mapLayouts[withThe];
  if (Array.isArray(yesThe)) return yesThe;

  return [];
}

function toUniqueMapNames(maps) {
  const byName = new Map();
  for (const map of maps || []) {
    const name = normalizeMapName(map?.name || '');
    if (!name) continue;
    const key = normalizeKey(name);
    if (!byName.has(key)) {
      byName.set(key, {
        name,
        realm: map?.realm || '',
        ids: map?.id ? [map.id] : []
      });
      continue;
    }
    const current = byName.get(key);
    if (map?.id && !current.ids.includes(map.id)) current.ids.push(map.id);
  }
  return [...byName.values()];
}

function buildHensLookup(entries) {
  const lookup = new Map();
  for (const entry of entries) {
    const key = normalizeKey(entry.label);
    if (!key) continue;
    if (!lookup.has(key)) lookup.set(key, []);
    lookup.get(key).push(entry);
  }
  return lookup;
}

function findHensEntry(lookup, mapName, label = '') {
  if (/floor/i.test(label)) return null; // Floor plans come from the wiki.
  const variation = /^Variation (II|III)$/.exec(label);
  for (const candidate of buildMapCandidates(mapName)) {
    const matched = lookup.get(normalizeKey(variation ? `${candidate} ${variation[1]}` : candidate));
    if (matched?.length) return matched[0];
  }
  return null;
}

async function fetchText(url) {
  try {
    return await fetchTextWithRetry(url, {
      ...NETWORK_OPTIONS,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; map-layout-sync/1.0)',
        accept: 'text/html,application/xhtml+xml'
      }
    });
  } catch (error) {
    throw new Error(formatFetchError(error));
  }
}

async function fetchBinary(url) {
  let buffer;
  try {
    buffer = await fetchBinaryWithRetry(url, {
      ...NETWORK_OPTIONS,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; map-layout-sync/1.0)',
        accept: 'image/webp,image/gif,image/png,image/*,*/*;q=0.8',
        referer: 'https://hens333.com/'
      }
    });
  } catch (error) {
    throw new Error(formatFetchError(error));
  }

  if (buffer.length < 1024) {
    throw new Error('Downloaded file is too small to be a valid map image');
  }
  return buffer;
}

// The callouts page lists one card per drawing. Variations have their own page,
// such as /callouts/coal-tower-ii, so the address doubles as the label.
function parseHensCallouts(html) {
  const $ = cheerio.load(html);
  const entries = new Map();
  $('a[href]').each((_, element) => {
    const match = /^(?:https:\/\/hens333\.com)?\/callouts\/([a-z0-9-]+)\/?$/.exec(String($(element).attr('href')));
    if (match && !entries.has(match[1])) {
      entries.set(match[1], { label: match[1].replace(/-/g, ' '), slug: match[1], pageUrl: `${HENS_CALLOUTS_URL}/${match[1]}/` });
    }
  });
  return [...entries.values()];
}

// Image names carry a hash that changes with the picture, so the address has to
// be read from the map's page. The zoom dialog holds the full-size version;
// other copies on the page are smaller, or thumbnails of other maps.
function parseHensImageUrl(html, slug) {
  const $ = cheerio.load(html);
  const sources = $('dialog.zoom img[data-style="classic"]').map((_, element) => $(element).attr('src')).get();
  if (sources.length !== 1) throw new Error(`Expected one full-size drawing for ${slug}, found ${sources.length}`);
  const url = new URL(sources[0], HENS_ORIGIN);
  if (url.origin !== HENS_ORIGIN || !url.pathname.startsWith(`/_astro/${slug}.`) || !url.pathname.endsWith('.webp')) {
    throw new Error(`Unexpected drawing address for ${slug}: ${sources[0]}`);
  }
  return url.href;
}

async function fetchHensImageUrl(entry) {
  return parseHensImageUrl(await fetchText(entry.pageUrl), entry.slug);
}

async function main() {
  const database = readJson(DATABASE_PATH);
  const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
  const mapLayouts = parseObjectLiteralFromIndex(indexHtml, 'const MAP_LAYOUTS = {');

  const uniqueMaps = toUniqueMapNames(database.maps || []);
  const hensHtml = await fetchText(HENS_CALLOUTS_URL);
  const hensEntries = parseHensCallouts(hensHtml);
  if (hensEntries.length === 0) {
    fail('source health check failed: Hens callouts page returned zero entries');
  }

  if (healthCheckOnly) {
    await fetchHensImageUrl(hensEntries[0]);
    console.log(`sync-map-layouts: health-check ok callout_entries=${hensEntries.length}`);
    return;
  }

  const hensLookup = buildHensLookup(hensEntries);

  ensureDir(path.dirname(REPORT_PATH));

  let downloadedCount = 0;
  let reusedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const reportRows = [];
  const missingKeySuggestions = {};
  const legacyUpgradeSuggestions = {};

  for (const map of uniqueMaps) {
    const candidates = buildMapCandidates(map.name);

    const matchedHens = findHensEntry(hensLookup, map.name);

    const currentEntries = resolveCurrentMapLayouts(mapLayouts, map.name);
    const hasMapLayoutKey = currentEntries.length > 0;

    const existingPaths = currentEntries
      .map((entry) => String(entry?.path || '').trim())
      .filter(Boolean);

    const existingResolvedPaths = existingPaths.map((relPath) => {
      const absolutePath = path.join(OUTPUT_ROOT, relPath);
      return {
        relPath,
        absolutePath,
        exists: fs.existsSync(absolutePath)
      };
    });

    const firstExistingEntry = existingResolvedPaths[0] || null;
    const hasExistingFile = existingResolvedPaths.length > 0 && existingResolvedPaths.every((entry) => entry.exists);
    const hasLegacyOnly = hasMapLayoutKey && existingPaths.length > 0 && existingPaths.every((value) => !value.startsWith('map_layouts_hens/'));
    const generatedRelPath = `map_layouts_hens/${slugify(map.name)}.webp`;
    const preferGeneratedForUpgrade = Boolean(upgradeLegacy && hasLegacyOnly);
    const targetRelPath = preferGeneratedForUpgrade
      ? generatedRelPath
      : (firstExistingEntry?.relPath || generatedRelPath);

    let status = 'covered';
    let sourceUrl = '';
    let downloaded = false;
    let errorMessage = '';
    const syncedFiles = [];

    const needsSyncBecauseMissing = !hasMapLayoutKey || !hasExistingFile;
    const needsSyncBecauseUpgrade = Boolean(upgradeLegacy && hasLegacyOnly);
    const shouldSync = needsSyncBecauseMissing || needsSyncBecauseUpgrade;

    // Each missing file is fetched from its own page, so a variation or floor
    // never receives the map's main drawing.
    const missingEntries = currentEntries.filter((entry) => entry?.path && !fs.existsSync(path.join(OUTPUT_ROOT, entry.path)));
    const targets = hasMapLayoutKey && !needsSyncBecauseUpgrade
      ? missingEntries.map((entry) => ({ relPath: entry.path, source: findHensEntry(hensLookup, map.name, entry.label) }))
      : [{ relPath: targetRelPath, source: matchedHens }];

    for (const target of shouldSync ? targets : []) {
      const absolutePath = path.join(OUTPUT_ROOT, target.relPath);
      if (!target.source) {
        status = 'missing-source';
        if (matchedHens) {
          failedCount += 1;
          errorMessage = `No hens333.com drawing for ${target.relPath}`;
        }
        break;
      }
      if (fs.existsSync(absolutePath) && !refresh) {
        reusedCount += 1;
        status = needsSyncBecauseUpgrade ? 'ready-upgrade-alias' : 'ready-existing-file';
        continue;
      }
      try {
        sourceUrl = await fetchHensImageUrl(target.source);
        syncedFiles.push({ path: target.relPath, sourceUrl });
        if (dryRun) {
          skippedCount += 1;
          status = 'dry-run';
          continue;
        }
        ensureDir(path.dirname(absolutePath));
        writeFileAtomic(absolutePath, await fetchBinary(sourceUrl));
        downloadedCount += 1;
        downloaded = true;
        status = needsSyncBecauseUpgrade ? 'downloaded-upgrade-alias' : 'downloaded';
      } catch (error) {
        failedCount += 1;
        status = 'download-failed';
        errorMessage = String(error?.message || error);
        break;
      }
    }

    for (const file of syncedFiles) console.log(`sync-map-layouts: ${dryRun ? 'would fetch' : 'source'} ${file.path} <- ${file.sourceUrl}`);
    if (errorMessage) console.error(`sync-map-layouts: ${map.name}: ${errorMessage}`);

    if (!hasMapLayoutKey && (status.startsWith('downloaded') || status.startsWith('ready-'))) {
      missingKeySuggestions[map.name] = [{ path: targetRelPath, label: '' }];
    }

    if (hasLegacyOnly && (status === 'downloaded-upgrade-alias' || status === 'ready-upgrade-alias')) {
      legacyUpgradeSuggestions[map.name] = [{ path: generatedRelPath, label: '' }];
    }

    reportRows.push({
      mapName: map.name,
      realm: map.realm,
      mapIds: map.ids,
      hasMapLayoutKey,
      hasExistingFile,
      hasLegacyOnly,
      missingLocalPaths: existingPaths.filter(file => !fs.existsSync(path.join(OUTPUT_ROOT, file))),
      currentPrimaryRelPath: firstExistingEntry?.relPath || '',
      candidates,
      matchedSourceLabel: matchedHens?.label || '',
      matchedSourcePage: matchedHens?.pageUrl || '',
      matchedSourceUrl: sourceUrl,
      generatedRelPath,
      targetRelPath,
      status,
      downloaded,
      syncedFiles,
      error: errorMessage
    });
  }

  const missingSourceMaps = reportRows.filter((entry) => !entry.matchedSourcePage).map((entry) => entry.mapName);
  const unresolvedMaps = reportRows.filter((entry) => !entry.hasMapLayoutKey || entry.missingLocalPaths.length).map((entry) => entry.mapName);
  const upgradeCandidates = reportRows
    .filter((entry) => entry.hasLegacyOnly && entry.matchedSourcePage)
    .map((entry) => entry.mapName);

  const report = {
    generatedAt: new Date().toISOString(),
    options: {
      dryRun,
      refresh,
      checkMode,
      upgradeLegacy
    },
    source: {
      calloutsPage: HENS_CALLOUTS_URL,
      calloutEntryCount: hensEntries.length
    },
    stats: {
      databaseMapCount: (database.maps || []).length,
      uniqueDatabaseMapNames: uniqueMaps.length,
      currentMapLayoutKeyCount: Object.keys(mapLayouts).length,
      missingMapLayoutKeyCount: unresolvedMaps.length,
      missingSourceCount: missingSourceMaps.length,
      downloadedCount,
      reusedCount,
      skippedCount,
      failedCount,
      upgradeCandidateCount: upgradeCandidates.length
    },
    missingSourceMaps,
    unresolvedMaps,
    upgradeCandidates,
    suggestions: {
      missingKeys: missingKeySuggestions,
      legacyUpgrades: legacyUpgradeSuggestions
    },
    rows: reportRows
  };

  if (!dryRun && !checkMode) writeJsonAtomic(REPORT_PATH, report, { backup: false });

  console.log(`sync-map-layouts: callout entries=${hensEntries.length}`);
  console.log(`sync-map-layouts: maps(unique)=${uniqueMaps.length} missingSource=${missingSourceMaps.length} missingMapLayoutKeys=${unresolvedMaps.length}`);
  console.log(`sync-map-layouts: downloaded=${downloadedCount} reused=${reusedCount} skipped=${skippedCount} failed=${failedCount}`);
  console.log(`sync-map-layouts: report=${dryRun || checkMode ? 'not written (read-only)' : path.relative(ROOT, REPORT_PATH)}`);

  if (upgradeCandidates.length > 0) {
    console.log(`sync-map-layouts: legacy layout upgrade candidates=${upgradeCandidates.length}`);
  }

  if (checkMode && (missingSourceMaps.length > 0 || failedCount > 0)) {
    fail(`check mode failed (missingSource=${missingSourceMaps.length}, failedDownloads=${failedCount})`);
  }

  if (checkMode && unresolvedMaps.length > 0) {
    fail(`check mode failed (unresolvedMaps=${unresolvedMaps.length}, maps with a missing MAP_LAYOUTS key or file: ${unresolvedMaps.join(', ')})`);
  }
}

module.exports = { parseHensCallouts, buildHensLookup, findHensEntry, buildMapCandidates, normalizeKey, parseHensImageUrl, fetchHensImageUrl };

if (require.main === module) main().catch((error) => {
  fail(error.message || String(error));
});
