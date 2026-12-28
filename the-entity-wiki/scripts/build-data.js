#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { writeFileAtomic } = require('./atomic-write');

const ROOT = path.resolve(__dirname, '..');
const CONTENT_ROOT = path.join(ROOT, 'content');
const WEB_ROOT = path.join(ROOT, 'web');

const DATABASE_PATH = path.join(CONTENT_ROOT, 'database.json');
const TIMELINE_PATH = path.join(CONTENT_ROOT, 'timeline.json');
const COSMETICS_PATH = path.join(CONTENT_ROOT, 'cosmetics.json');
const COMMUNITY_CONTENT_PATH = path.join(CONTENT_ROOT, 'community-content.json');
const META_PATH = path.join(CONTENT_ROOT, 'meta.json');
const CHANGELOG_PATH = path.join(CONTENT_ROOT, 'changelog.json');
const KILLER_GUIDES_PATH = path.join(CONTENT_ROOT, 'killer-guides.json');
const KILLER_STATS_PATH = path.join(CONTENT_ROOT, 'killer-stats.json');
const POWER_MECHANICS_PATH = path.join(CONTENT_ROOT, 'power-mechanics.json');
const GLOSSARY_PATH = path.join(CONTENT_ROOT, 'glossary.json');
const PREMADE_BUILDS_PATH = path.join(CONTENT_ROOT, 'premade-builds.json');
const ACHIEVEMENTS_PATH = path.join(CONTENT_ROOT, 'achievements.json');
const WEB_DATABASE_PATH = path.join(WEB_ROOT, 'data.js');
const WEB_TIMELINE_PATH = path.join(WEB_ROOT, 'lore.js');
const WEB_COSMETICS_PATH = path.join(WEB_ROOT, 'cosmetics.js');
const WEB_COMMUNITY_CONTENT_PATH = path.join(WEB_ROOT, 'community-content.js');
const WEB_META_PATH = path.join(WEB_ROOT, 'meta.js');
const WEB_CHANGELOG_PATH = path.join(WEB_ROOT, 'changelog.js');
const WEB_GUIDES_PATH = path.join(WEB_ROOT, 'guides.js');
const WEB_GLOSSARY_PATH = path.join(WEB_ROOT, 'glossary.js');
const WEB_PREMADE_BUILDS_PATH = path.join(WEB_ROOT, 'premade-builds.js');
const WEB_ACHIEVEMENTS_PATH = path.join(WEB_ROOT, 'achievements.js');
const WEB_LAZY_DATA_PATH = path.join(WEB_ROOT, 'lazy-data.js');
const WEB_CHARACTER_COSMETICS_DIR = path.join(WEB_ROOT, 'character-cosmetics');

// What a character page shows. The rest of each entry is only needed by search
// and the Cosmetics page, which load the whole of cosmetics.js.
const CHARACTER_COSMETIC_FIELDS = [
  'id', 'name', 'baseCharacterId', 'baseCharacterName', 'baseCharacterType',
  'groupKey', 'groupLabel', 'collectionName', 'image', 'status', 'rarity',
  'outfitLinkMode', 'boundSlots', 'bindSummary', 'isCharacterSwap', 'pieceType',
  'sourceBucket'
];

const DATABASE_KEYS = [
  'killers',
  'survivors',
  'perks',
  'maps',
  'realms',
  'items',
  'offerings',
  'addons'
];

const args = new Set(process.argv.slice(2));
const checkMode = args.has('--check');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function fail(message) {
  console.error(`build-data: ${message}`);
  process.exit(1);
}

function ensureObject(value, label) {
  if (!value || Array.isArray(value) || typeof value !== 'object') {
    fail(`${label} must be a JSON object.`);
  }
}

function validateDatabase(database) {
  ensureObject(database, 'content/database.json');

  const keys = Object.keys(database);
  const missing = DATABASE_KEYS.filter((key) => !(key in database));
  const extra = keys.filter((key) => !DATABASE_KEYS.includes(key));

  if (missing.length) {
    fail(`content/database.json is missing required keys: ${missing.join(', ')}`);
  }

  if (extra.length) {
    fail(`content/database.json has unexpected keys: ${extra.join(', ')}`);
  }

  for (const key of DATABASE_KEYS) {
    if (!Array.isArray(database[key])) {
      fail(`content/database.json key "${key}" must be an array.`);
    }
  }
}

function validateTimeline(timeline) {
  ensureObject(timeline, 'content/timeline.json');

  const keys = Object.keys(timeline);
  if (!keys.includes('releases')) {
    fail('content/timeline.json is missing required key: releases');
  }

  const extra = keys.filter((key) => key !== 'releases');
  if (extra.length) {
    fail(`content/timeline.json has unexpected keys: ${extra.join(', ')}`);
  }

  if (!Array.isArray(timeline.releases)) {
    fail('content/timeline.json key "releases" must be an array.');
  }
}

function validateCosmeticEntries(entries, groupKey, database) {
  if (!Array.isArray(entries)) {
    fail(`content/cosmetics.json key "${groupKey}" must be an array.`);
  }
  const charactersById = new Map([
    ...(database.killers || []).map((killer) => [killer.id, { ...killer, type: 'Killer' }]),
    ...(database.survivors || []).map((survivor) => [survivor.id, { ...survivor, type: 'Survivor' }])
  ]);

  entries.forEach((entry, index) => {
    const label = `content/cosmetics.json ${groupKey} entry #${index + 1}`;
    ensureObject(entry, label);

    const requiredStringFields = [
      'id',
      'name',
      'baseCharacterId',
      'baseCharacterName',
      'baseCharacterType',
      'groupKey',
      'groupLabel',
      'image',
      'sourceKind',
      'sourcePage',
      'assetProvenance',
      'status'
    ];
    requiredStringFields.forEach((field) => {
      if (typeof entry[field] !== 'string' || !entry[field].trim()) {
        fail(`${label} field "${field}" must be a non-empty string.`);
      }
    });

    if (!Array.isArray(entry.aliases) || entry.aliases.some((alias) => typeof alias !== 'string' || !alias.trim())) {
      fail(`${label} field "aliases" must be an array of non-empty strings.`);
    }

    if (!Array.isArray(entry.assetFileTitleCandidates) || entry.assetFileTitleCandidates.some((title) => typeof title !== 'string' || !title.trim())) {
      fail(`${label} field "assetFileTitleCandidates" must be an array of non-empty strings.`);
    }

    if (/^https?:\/\//i.test(entry.image) || !entry.image.startsWith('./')) {
      fail(`${label} field "image" must be a local web path starting with "./".`);
    }

    if (!['Killer', 'Survivor'].includes(entry.baseCharacterType)) {
      fail(`${label} field "baseCharacterType" must be either "Killer" or "Survivor".`);
    }
    if (!['ready', 'blocked_art', 'blocked_mapping', 'excluded'].includes(entry.status)) {
      fail(`${label} field "status" must be one of ready, blocked_art, blocked_mapping, excluded.`);
    }

    const baseCharacter = charactersById.get(entry.baseCharacterId);
    if (!baseCharacter) {
      fail(`${label} references an unknown base character id: ${entry.baseCharacterId}`);
    }
    if (baseCharacter && baseCharacter.name !== entry.baseCharacterName) {
      fail(`${label} baseCharacterName "${entry.baseCharacterName}" does not match database character "${baseCharacter.name}".`);
    }
    if (baseCharacter && baseCharacter.type !== entry.baseCharacterType) {
      fail(`${label} baseCharacterType "${entry.baseCharacterType}" does not match database character type "${baseCharacter.type}".`);
    }

    if (entry.status === 'ready') {
      const imagePath = path.join(WEB_ROOT, entry.image.replace(/^\.\//, ''));
      if (!fs.existsSync(imagePath)) {
        fail(`${label} references a missing local asset: ${path.relative(ROOT, imagePath)}`);
      }
    }
  });
}

function validateCosmeticsCatalog(catalog, database) {
  ensureObject(catalog, 'content/cosmetics.json');
  const keys = Object.keys(catalog);
  const requiredKeys = ['generatedAt', 'metadata', 'characterSwaps', 'fullSets'];
  const missing = requiredKeys.filter((key) => !(key in catalog));
  if (missing.length) {
    fail(`content/cosmetics.json is missing required keys: ${missing.join(', ')}`);
  }

  validateCosmeticEntries(catalog.characterSwaps, 'characterSwaps', database);
  validateCosmeticEntries(catalog.fullSets, 'fullSets', database);

  const seenIds = new Set();
  [...catalog.characterSwaps, ...catalog.fullSets].forEach((entry) => {
    if (seenIds.has(entry.id)) {
      fail(`content/cosmetics.json has a duplicate cosmetic id: ${entry.id}`);
    }
    seenIds.add(entry.id);
  });
}

function validateCommunityContent(snapshot) {
  ensureObject(snapshot, 'content/community-content.json');

  if (typeof snapshot.generatedAt !== 'string' || !snapshot.generatedAt.trim()) {
    fail('content/community-content.json field "generatedAt" must be a non-empty string.');
  }

  ensureObject(snapshot.metadata, 'content/community-content.json metadata');
  if (!Array.isArray(snapshot.metadata.sources)) {
    fail('content/community-content.json metadata.sources must be an array.');
  }

  ensureObject(snapshot.addonTierlist, 'content/community-content.json addonTierlist');
  if (!Array.isArray(snapshot.addonTierlist.killers)) {
    fail('content/community-content.json addonTierlist.killers must be an array.');
  }

  ensureObject(snapshot.builds, 'content/community-content.json builds');
  ensureObject(snapshot.builds.roles, 'content/community-content.json builds.roles');
  if (!Array.isArray(snapshot.builds.roles.killers) || !Array.isArray(snapshot.builds.roles.survivors)) {
    fail('content/community-content.json builds.roles.killers and builds.roles.survivors must be arrays.');
  }

  ensureObject(snapshot.characterInfo, 'content/community-content.json characterInfo');
  if (!Array.isArray(snapshot.characterInfo.killers) || !Array.isArray(snapshot.characterInfo.survivors)) {
    fail('content/community-content.json characterInfo.killers and characterInfo.survivors must be arrays.');
  }
}

function validateMeta(meta) {
  ensureObject(meta, 'content/meta.json');
  for (const key of ['siteVersion', 'gameVersion', 'lastSynced']) {
    if (typeof meta[key] !== 'string' || !meta[key].trim()) {
      fail(`content/meta.json field "${key}" must be a non-empty string.`);
    }
  }
  ensureObject(meta.contact, 'content/meta.json contact');
  if (!Array.isArray(meta.thanks)) {
    fail('content/meta.json field "thanks" must be an array.');
  }
}

function validateChangelog(changelog) {
  if (!Array.isArray(changelog) || !changelog.length) {
    fail('content/changelog.json must be a non-empty array.');
  }
  changelog.forEach((entry, index) => {
    const label = `content/changelog.json entry #${index + 1}`;
    ensureObject(entry, label);
    for (const key of ['version', 'date']) {
      if (typeof entry[key] !== 'string' || !entry[key].trim()) {
        fail(`${label} field "${key}" must be a non-empty string.`);
      }
    }
    if (!Array.isArray(entry.changes) || !entry.changes.length) {
      fail(`${label} field "changes" must be a non-empty array.`);
    }
  });
}

function validateKillerGuides(guides) {
  ensureObject(guides, 'content/killer-guides.json');
  if (!Object.keys(guides).length) {
    fail('content/killer-guides.json must not be empty.');
  }
}

function validateKillerStats(stats) {
  ensureObject(stats, 'content/killer-stats.json');
  if (!Object.keys(stats).length) {
    fail('content/killer-stats.json must not be empty.');
  }
}

function validatePowerMechanics(mechanics) {
  ensureObject(mechanics, 'content/power-mechanics.json');
  if (!Object.keys(mechanics).length) {
    fail('content/power-mechanics.json must not be empty.');
  }
}

function validateGlossary(glossary) {
  if (!Array.isArray(glossary) || !glossary.length) {
    fail('content/glossary.json must be a non-empty array.');
  }
  glossary.forEach((section, index) => {
    const label = `content/glossary.json section #${index + 1}`;
    ensureObject(section, label);
    if (typeof section.section !== 'string' || !section.section.trim()) {
      fail(`${label} field "section" must be a non-empty string.`);
    }
    if (!Array.isArray(section.items) || !section.items.length) {
      fail(`${label} field "items" must be a non-empty array.`);
    }
  });
}

function validatePremadeBuilds(builds) {
  if (!Array.isArray(builds) || !builds.length) {
    fail('content/premade-builds.json must be a non-empty array.');
  }
}

function validateAchievements(achievements) {
  if (!Array.isArray(achievements) || !achievements.length) {
    fail('content/achievements.json must be a non-empty array.');
  }
}

function toJson(value) {
  return JSON.stringify(value, null, 2);
}

function generateDatabaseModule(database) {
  return [
    `var DATABASE = ${toJson(database)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = DATABASE;',
    '}',
    ''
  ].join('\n');
}

function generateTimelineModule(timeline) {
  return [
    '// Dead by Daylight Lore Timeline Data',
    '// Complete chapter history with release dates, characters, maps, and lore summaries',
    '// Data compiled from official DBD Wiki and sources',
    '',
    'var TIMELINE_DATA = {',
    `  releases: ${toJson(timeline.releases).replace(/\n/g, '\n  ')},`,
    '',
    '  getReleaseById: function (id) {',
    '    return this.releases.find(r => r.id === id);',
    '  },',
    '',
    '  getAllKillers: function () {',
    '    return this.releases.flatMap(r => r.killers);',
    '  },',
    '',
    '  getAllSurvivors: function () {',
    '    return this.releases.flatMap(r => r.survivors);',
    '  },',
    '',
    '  getChronological: function () {',
    '    return [...this.releases].sort((a, b) => new Date(a.date) - new Date(b.date));',
    '  }',
    '};',
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = TIMELINE_DATA;',
    '}',
    ''
  ].join('\n');
}

// One entry per line: indenting several thousand entries adds megabytes.
function generateCosmeticsModule(catalog) {
  const { characterSwaps, fullSets, ...rest } = catalog;
  const lines = (entries) => `[\n${entries.map((entry) => JSON.stringify(entry)).join(',\n')}\n]`;
  return [
    `var COSMETICS_CATALOG = ${JSON.stringify(rest).slice(0, -1)},`,
    `"characterSwaps": ${lines(characterSwaps)},`,
    `"fullSets": ${lines(fullSets)}};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = COSMETICS_CATALOG;',
    '}',
    ''
  ].join('\n');
}

function generateCommunityContentModule(snapshot) {
  return [
    `var COMMUNITY_CONTENT = ${toJson(snapshot)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = COMMUNITY_CONTENT;',
    '}',
    ''
  ].join('\n');
}

function generateMetaModule(meta) {
  return [
    `var META = ${toJson(meta)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = META;',
    '}',
    ''
  ].join('\n');
}

function generateChangelogModule(changelog) {
  return [
    `var CHANGELOG = ${toJson(changelog)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = CHANGELOG;',
    '}',
    ''
  ].join('\n');
}

function generateGuidesModule(guides, stats, mechanics) {
  return [
    `var KILLER_GUIDES = ${toJson(guides)};`,
    '',
    `var KILLER_STATS = ${toJson(stats)};`,
    '',
    `var POWER_MECHANICS = ${toJson(mechanics)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = { KILLER_GUIDES, KILLER_STATS, POWER_MECHANICS };',
    '}',
    ''
  ].join('\n');
}

function generateGlossaryModule(glossary) {
  return [
    `var GLOSSARY = ${toJson(glossary)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = GLOSSARY;',
    '}',
    ''
  ].join('\n');
}

function generatePremadeBuildsModule(builds) {
  return [
    `var PREMADE_BUILDS = ${toJson(builds)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = PREMADE_BUILDS;',
    '}',
    ''
  ].join('\n');
}

function generateAchievementsModule(achievements) {
  return [
    `var DBD_ACHIEVEMENTS = ${toJson(achievements)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = DBD_ACHIEVEMENTS;',
    '}',
    ''
  ].join('\n');
}

// One small file per character, so a character page does not download the
// cosmetics of every other character.
function generateCharacterCosmeticsModules(catalog) {
  const byCharacter = new Map();
  [...catalog.characterSwaps, ...catalog.fullSets].forEach((entry) => {
    if (entry.status !== 'ready') return;
    const slim = {};
    CHARACTER_COSMETIC_FIELDS.forEach((field) => {
      const value = entry[field];
      if (value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)) slim[field] = value;
    });
    if (!byCharacter.has(entry.baseCharacterId)) byCharacter.set(entry.baseCharacterId, []);
    byCharacter.get(entry.baseCharacterId).push(slim);
  });
  return new Map([...byCharacter].map(([id, entries]) => [
    path.join(WEB_CHARACTER_COSMETICS_DIR, `${id}.js`),
    [
      '(window.CHARACTER_COSMETICS = window.CHARACTER_COSMETICS || {})',
      `[${JSON.stringify(id)}] = [\n${entries.map((entry) => JSON.stringify(entry)).join(',\n')}\n];\n`
    ].join('')
  ]));
}

function versionOf(...contents) {
  const hash = crypto.createHash('sha256');
  contents.forEach((content) => hash.update(content));
  return hash.digest('hex').slice(0, 12);
}

// Loaded with every page: the addresses of the files that are not, and the
// counts the menus show before those files arrive.
function generateLazyDataModule({ database, catalog, community, cosmeticsModule, communityModule, characterModules }) {
  const withCosmetics = new Set([...characterModules.keys()].map((file) => path.basename(file, '.js')));
  const lazyData = {
    cosmetics: `cosmetics.js?v=${versionOf(cosmeticsModule)}`,
    communityContent: `community-content.js?v=${versionOf(communityModule)}`,
    characterCosmeticsVersion: versionOf(...characterModules.values()),
    charactersWithoutCosmetics: [...database.killers, ...database.survivors]
      .map((character) => character.id)
      .filter((id) => !withCosmetics.has(id)),
    counts: {
      cosmetics: catalog.fullSets.length + catalog.characterSwaps.length,
      communityContent: community.guideVault?.entries?.length || 0
    }
  };
  return [
    `var LAZY_DATA = ${toJson(lazyData)};`,
    '',
    "if (typeof module !== 'undefined' && module.exports) {",
    '  module.exports = LAZY_DATA;',
    '}',
    ''
  ].join('\n');
}

function listCharacterCosmeticsFiles() {
  if (!fs.existsSync(WEB_CHARACTER_COSMETICS_DIR)) return [];
  return fs.readdirSync(WEB_CHARACTER_COSMETICS_DIR)
    .filter((name) => name.endsWith('.js'))
    .map((name) => path.join(WEB_CHARACTER_COSMETICS_DIR, name));
}

function compareOutput(filePath, nextContent) {
  if (!fs.existsSync(filePath)) return false;
  const currentContent = fs.readFileSync(filePath, 'utf8');
  return currentContent === nextContent;
}

function writeOutput(filePath, content) {
  writeFileAtomic(filePath, content, 'utf8');
  console.log(`build-data: wrote ${path.relative(ROOT, filePath)}`);
}

function main() {
  const database = readJson(DATABASE_PATH);
  const timeline = readJson(TIMELINE_PATH);
  const cosmeticsCatalog = readJson(COSMETICS_PATH);
  const communityContent = readJson(COMMUNITY_CONTENT_PATH);
  const meta = readJson(META_PATH);
  const changelog = readJson(CHANGELOG_PATH);
  const killerGuides = readJson(KILLER_GUIDES_PATH);
  const killerStats = readJson(KILLER_STATS_PATH);
  const powerMechanics = readJson(POWER_MECHANICS_PATH);
  const glossary = readJson(GLOSSARY_PATH);
  const premadeBuilds = readJson(PREMADE_BUILDS_PATH);
  const achievements = readJson(ACHIEVEMENTS_PATH);

  validateDatabase(database);
  validateTimeline(timeline);
  validateCosmeticsCatalog(cosmeticsCatalog, database);
  validateCommunityContent(communityContent);
  validateMeta(meta);
  validateChangelog(changelog);
  validateKillerGuides(killerGuides);
  validateKillerStats(killerStats);
  validatePowerMechanics(powerMechanics);
  validateGlossary(glossary);
  validatePremadeBuilds(premadeBuilds);
  validateAchievements(achievements);

  const nextDatabaseModule = generateDatabaseModule(database);
  const nextTimelineModule = generateTimelineModule(timeline);
  const nextCosmeticsModule = generateCosmeticsModule(cosmeticsCatalog);
  const nextCommunityContentModule = generateCommunityContentModule(communityContent);
  const nextMetaModule = generateMetaModule(meta);
  const nextChangelogModule = generateChangelogModule(changelog);
  const nextGuidesModule = generateGuidesModule(killerGuides, killerStats, powerMechanics);
  const nextGlossaryModule = generateGlossaryModule(glossary);
  const nextPremadeBuildsModule = generatePremadeBuildsModule(premadeBuilds);
  const nextAchievementsModule = generateAchievementsModule(achievements);

  const characterModules = generateCharacterCosmeticsModules(cosmeticsCatalog);
  const nextLazyDataModule = generateLazyDataModule({
    database,
    catalog: cosmeticsCatalog,
    community: communityContent,
    cosmeticsModule: nextCosmeticsModule,
    communityModule: nextCommunityContentModule,
    characterModules
  });
  const orphanedCharacterFiles = listCharacterCosmeticsFiles().filter((file) => !characterModules.has(file));

  if (checkMode) {
    const staleFiles = [];
    if (!compareOutput(WEB_DATABASE_PATH, nextDatabaseModule)) staleFiles.push('web/data.js');
    if (!compareOutput(WEB_TIMELINE_PATH, nextTimelineModule)) staleFiles.push('web/lore.js');
    if (!compareOutput(WEB_COSMETICS_PATH, nextCosmeticsModule)) staleFiles.push('web/cosmetics.js');
    if (!compareOutput(WEB_COMMUNITY_CONTENT_PATH, nextCommunityContentModule)) staleFiles.push('web/community-content.js');
    if (!compareOutput(WEB_META_PATH, nextMetaModule)) staleFiles.push('web/meta.js');
    if (!compareOutput(WEB_CHANGELOG_PATH, nextChangelogModule)) staleFiles.push('web/changelog.js');
    if (!compareOutput(WEB_GUIDES_PATH, nextGuidesModule)) staleFiles.push('web/guides.js');
    if (!compareOutput(WEB_GLOSSARY_PATH, nextGlossaryModule)) staleFiles.push('web/glossary.js');
    if (!compareOutput(WEB_PREMADE_BUILDS_PATH, nextPremadeBuildsModule)) staleFiles.push('web/premade-builds.js');
    if (!compareOutput(WEB_ACHIEVEMENTS_PATH, nextAchievementsModule)) staleFiles.push('web/achievements.js');
    if (!compareOutput(WEB_LAZY_DATA_PATH, nextLazyDataModule)) staleFiles.push('web/lazy-data.js');
    characterModules.forEach((content, file) => {
      if (!compareOutput(file, content)) staleFiles.push(path.relative(ROOT, file));
    });
    orphanedCharacterFiles.forEach((file) => staleFiles.push(path.relative(ROOT, file)));

    if (staleFiles.length) {
      console.error(`build-data: generated output is stale: ${staleFiles.join(', ')}`);
      process.exit(1);
    }

    require('./build-runtime').buildRuntime({ check: true });
    console.log('build-data: generated runtime data is up to date.');
    return;
  }

  writeOutput(WEB_DATABASE_PATH, nextDatabaseModule);
  writeOutput(WEB_TIMELINE_PATH, nextTimelineModule);
  writeOutput(WEB_COSMETICS_PATH, nextCosmeticsModule);
  writeOutput(WEB_COMMUNITY_CONTENT_PATH, nextCommunityContentModule);
  writeOutput(WEB_META_PATH, nextMetaModule);
  writeOutput(WEB_CHANGELOG_PATH, nextChangelogModule);
  writeOutput(WEB_GUIDES_PATH, nextGuidesModule);
  writeOutput(WEB_GLOSSARY_PATH, nextGlossaryModule);
  writeOutput(WEB_PREMADE_BUILDS_PATH, nextPremadeBuildsModule);
  writeOutput(WEB_ACHIEVEMENTS_PATH, nextAchievementsModule);
  writeOutput(WEB_LAZY_DATA_PATH, nextLazyDataModule);
  fs.mkdirSync(WEB_CHARACTER_COSMETICS_DIR, { recursive: true });
  characterModules.forEach((content, file) => {
    if (!compareOutput(file, content)) writeOutput(file, content);
  });
  orphanedCharacterFiles.forEach((file) => fs.unlinkSync(file));
  require('./build-runtime').buildRuntime();
}

try { main(); } catch (error) { fail(error.message); }
