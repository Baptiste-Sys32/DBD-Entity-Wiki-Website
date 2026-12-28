const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { stage, validateDocument } = require('./sync-approved-update');
const { fetchTextWithRetry } = require('./network-resilience');
const { parseCollectionOutfitRows, buildCharactersList } = require('./discover-cosmetics');
const { buildCharacterLookup } = require('./cosmetics-shared');
const { parseHensCallouts, buildHensLookup, findHensEntry, parseHensImageUrl, buildMapCandidates, normalizeKey } = require('./sync-map-layouts');
const vm = require('vm');
const { compile, buildRuntime, SOURCES, outputFor } = require('./build-runtime');

test('runtime freshness checks reject stale source without rewriting output and refresh cache versions on build', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbd-runtime-test-'));
  try {
    for (const [index, source] of SOURCES.entries()) {
      const file = path.join(root, source);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `const fixture${index} = ${index};`);
    }
    const indexPath = path.join(root, 'index.html');
    fs.writeFileSync(path.join(root, 'style.css'), 'body { color: white; }');
    fs.writeFileSync(indexPath, '<link rel="stylesheet" href="./style.css">\n' + SOURCES.map(source => `<script src="./${outputFor(source)}"></script>`).join('\n'));
    buildRuntime({ webRoot: root });
    const firstHtml = fs.readFileSync(indexPath, 'utf8');
    const outputPath = path.join(root, outputFor(SOURCES[0]));
    const firstOutput = fs.readFileSync(outputPath, 'utf8');
    buildRuntime({ webRoot: root, check: true });
    fs.appendFileSync(path.join(root, SOURCES[0]), '\nconst changed = 42;');
    assert.throws(() => buildRuntime({ webRoot: root, check: true }), /stale/);
    assert.equal(fs.readFileSync(indexPath, 'utf8'), firstHtml);
    assert.equal(fs.readFileSync(outputPath, 'utf8'), firstOutput);
    buildRuntime({ webRoot: root });
    assert.notEqual(fs.readFileSync(indexPath, 'utf8'), firstHtml);
    buildRuntime({ webRoot: root, check: true });
    const beforeCss = fs.readFileSync(indexPath, 'utf8');
    fs.appendFileSync(path.join(root, 'style.css'), '\nbody { background: black; }');
    assert.throws(() => buildRuntime({ webRoot: root, check: true }), /stale/);
    assert.equal(fs.readFileSync(indexPath, 'utf8'), beforeCss);
    buildRuntime({ webRoot: root });
    assert.notEqual(fs.readFileSync(indexPath, 'utf8'), beforeCss);
    buildRuntime({ webRoot: root, check: true });
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('compiled classic scripts preserve shared globals and JSX rendering', () => {
  const sandbox = { React: { createElement: (type, props, ...children) => ({ type, props, children }) } };
  vm.createContext(sandbox);
  vm.runInContext(compile('const shared = { label: "visible" };'), sandbox);
  vm.runInContext(compile('const Component = () => <span>{shared.label}</span>; globalThis.rendered = Component();'), sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.rendered)), { type: 'span', props: null, children: ['visible'] });
});

test('callout cards map each drawing and variation to its own page once', () => {
  const card = slug => `<li><a href="/callouts/${slug}" class="map-card">Map</a></li>`;
  const rows = parseHensCallouts(`<a href="/callouts">All</a><a href="/callouts/#top">Top</a>${card('coal-tower')}${card('coal-tower-ii')}${card('coal-tower')}<a href="/blog/coal-tower">Post</a>`);
  assert.deepEqual(rows.map(row => row.label), ['coal tower', 'coal tower ii']);
  assert.equal(rows[1].pageUrl, 'https://hens333.com/callouts/coal-tower-ii/');
  const labels = new Set(['rpd east wing', 'badham preschool iv', 'treatment theatre', 'azarovs resting place', 'rancid abattoir']);
  for (const name of ['Raccoon City Police Station East Wing', 'Badham Preschool IV', 'Treatment Theater', 'Azarov\u2019s Resting Place', 'Rancid Abattoir']) {
    assert.ok(buildMapCandidates(name).some(candidate => labels.has(normalizeKey(candidate))), name);
  }
});

test('a missing drawing is matched to its own variation, never to the main one', () => {
  const lookup = buildHensLookup(['coal-tower', 'coal-tower-ii', 'midwich-elementary-school'].map(slug => ({ label: slug.replace(/-/g, ' '), slug })));
  assert.equal(findHensEntry(lookup, 'Coal Tower', '').slug, 'coal-tower');
  assert.equal(findHensEntry(lookup, 'Coal Tower', 'Variation I').slug, 'coal-tower');
  assert.equal(findHensEntry(lookup, 'Coal Tower', 'Variation II').slug, 'coal-tower-ii');
  assert.equal(findHensEntry(lookup, 'Coal Tower', 'Variation III'), null);
  assert.equal(findHensEntry(lookup, 'Midwich Elementary School', 'Upper Floor'), null);
});

test('the full-size drawing comes from the zoom dialog and nowhere else', () => {
  const thumb = '<img src="/_astro/coal-tower.B6Izm6ck_Z1abc.webp" data-style="classic">';
  const zoom = src => `<dialog class="zoom"><img src="${src}" data-style="classic"><img src="/_astro/coal-tower.DRxuJFVh.webp" data-style="dark"></dialog>`;
  assert.equal(parseHensImageUrl(thumb + zoom('/_astro/coal-tower.B6Izm6ck.webp'), 'coal-tower'), 'https://hens333.com/_astro/coal-tower.B6Izm6ck.webp');
  assert.throws(() => parseHensImageUrl(thumb, 'coal-tower'), /found 0/);
  assert.throws(() => parseHensImageUrl(zoom('/_astro/shelter-woods.B6Izm6ck.webp'), 'coal-tower'), /Unexpected/);
  assert.throws(() => parseHensImageUrl(zoom('https://example.com/_astro/coal-tower.x.webp'), 'coal-tower'), /Unexpected/);
});

test('reviewed updates reject changed inputs and invalid templates before any write', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbd-update-test-'));
  try {
    fs.mkdirSync(path.join(root, 'content'));
    const file = path.join(root, 'content', 'database.json');
    const original = JSON.stringify({ perks: [{ id: 'p', descriptionPost95: 'old' }] });
    fs.writeFileSync(file, original);
    const operation = { file: 'content/database.json', path: ['perks', { id: 'p' }, 'descriptionPost95'], before: 'old', value: 'new', source: { url: 'https://example.com/patch', patch: '10.2.2', channel: 'live' } };
    assert.equal(stage({ operations: [operation] }, root).changed, 1);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    assert.throws(() => stage({ operations: [{ ...operation, before: 'unexpected' }] }, root), /Local value changed/);
    assert.throws(() => stage({ operations: [{ ...operation, value: '{Tunable.X.Value}' }] }, root), /Unresolved/);
    assert.throws(() => stage({ operations: [{ ...operation, value: '@#MAP_swamp_III_NAME' }] }, root), /Unresolved/);
    assert.throws(() => stage({ operations: [{ ...operation, source: { ...operation.source, channel: 'ptb' } }] }, root), /live/);
    assert.throws(() => stage({ operations: [{ ...operation, file: '../outside.json' }] }, root), /canonical/);
    assert.throws(() => validateDocument([{ id: 'same' }, { id: 'same' }]), /Duplicate/);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('collection parser preserves linked outfits and standalone component ownership', () => {
  const database = { killers: [], survivors: [{ id: 'steve', name: 'Steve Harrington' }] };
  const html = `<div class="cosmeticTable"><div class="outfitView"><div class="cosmeticPiece">
    <div class="pieceThumbnail SquareBG-4-enh"><img alt="QM Outfit 011.png"><span class="linkedIcon"></span></div>
    <div class="pieceName cellHeader">Tactical Babysitter</div><div class="pieceCharacter"><a>Steve Harrington</a></div>
    <div class="outfitPieces"><img alt="CategoryIcon head.png"><img alt="CategoryIcon torso.png"><img alt="CategoryIcon legs.png"></div>
    <div class="releaseDateValue">05 November 2026</div></div></div>
    <div class="expandedPiece"><div class="pieceThumbnail SquareBG-4-enh"><img alt="QM Legs011.png"></div>
    <div class="pieceName divTableCell">Brown Slacks</div><div class="bodyPartHeader divTableCell"><img alt="CategoryIcon legs.png"></div></div></div>`;
  const parsed = parseCollectionOutfitRows(html, 'Stranger Things Collection', buildCharacterLookup(database), buildCharactersList(database));
  assert.deepEqual(parsed.unmappedRows, []);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].outfitLinkMode, 'linked');
  assert.equal(parsed.entries[1].baseCharacterId, 'steve');
  assert.equal(parsed.entries[1].pieceType, 'Legs');
  assert.equal(parsed.entries[1].releaseDate, '05 November 2026');
});

test('network requests follow relative redirects, bound loops, retry HTTP errors and time out stalled bodies', async () => {
  let attempts = 0;
  const server = http.createServer((request, response) => {
    if (request.url === '/relative') { response.writeHead(302, { location: '/ok' }); response.end(); }
    else if (request.url === '/loop') { response.writeHead(302, { location: '/loop' }); response.end(); }
    else if (request.url === '/retry' && attempts++ === 0) { response.writeHead(503, { 'retry-after': '0' }); response.end(); }
    else if (request.url === '/stall') { response.writeHead(200); response.write('partial'); }
    else response.end('ok');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal(await fetchTextWithRetry(base + '/relative'), 'ok');
    await assert.rejects(fetchTextWithRetry(base + '/loop', { retries: 0, maxRedirects: 2 }), /Redirect limit/);
    assert.equal(await fetchTextWithRetry(base + '/retry', { retries: 1, baseDelayMs: 50 }), 'ok');
    assert.equal(attempts, 2);
    await assert.rejects(fetchTextWithRetry(base + '/stall', { retries: 0, timeoutMs: 1000 }), /Timeout/);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('map contracts detect missing, duplicate, cross-realm and orphan references while retaining name variants', () => {
  const { mapContractIssues } = require('./map-contracts');
  const valid = { maps: [{ id: 'a', name: 'Variant', realm: 'R' }, { id: 'b', name: 'Variant', realm: 'R' }], realms: [{ name: 'R', maps: ['a', 'b'] }] };
  assert.deepEqual(mapContractIssues(valid), []);
  const changed = structuredClone(valid);
  changed.realms[0].maps = ['a', 'missing', 'a'];
  changed.realms.push({ name: 'Other', maps: ['a'] });
  const issues = mapContractIssues(changed).join('; ');
  for (const pattern of [/Missing map/, /Duplicate map reference/, /Wrong realm/, /Orphan map/]) assert.match(issues, pattern);
  assert.match(mapContractIssues({ maps: valid.maps, realms: [{ name: 'R', maps: null }] }).join('; '), /must be an array/);
  assert.match(mapContractIssues({ ...valid, maps: [...valid.maps, valid.maps[0]] }).join('; '), /duplicate map ID/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbd-map-stage-'));
  try {
    fs.mkdirSync(path.join(root, 'content'));
    const file = path.join(root, 'content/database.json');
    const original = JSON.stringify(valid);
    fs.writeFileSync(file, original);
    assert.throws(() => stage({ operations: [{ file: 'content/database.json', path: ['realms', { name: 'R' }, 'maps'], before: ['a', 'b'], value: ['missing'], source: { url: 'https://example.com/patch', patch: '1.0.0', channel: 'live' } }] }, root), /Missing map/);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }

});

test('backend discovery separates official tunables from unrelated and syndicated news', () => {
  const { candidates } = require('./discover-backend-updates');
  const official = { title: 'Backend Patch', contents: 'Tunables', feedname: 'steam_community_announcements', date: 1, url: 'https://example.com/official' };
  assert.equal(candidates({ appnews: { newsitems: [official, { ...official, feedname: 'other' }, { ...official, title: 'Sale', contents: 'Outfits' }] } }).length, 1);
  assert.throws(() => candidates({}), /Unexpected/);
});

test('site-first parity warns only for content drift, never integrity failures', () => {
  const { shouldFail } = require('./parity-check');
  assert.equal(shouldFail([], ['pending update'], true), false);
  assert.equal(shouldFail([], ['pending update'], false), true);
  assert.equal(shouldFail(['stale bundle'], [], true), true);
  assert.equal(shouldFail(['missing image'], ['pending update'], true), true);
  assert.equal(shouldFail([], [], false), false);
});

test('joined sentences are separated without touching names or decimals', () => {
  const { separateSentences } = require('./text-format');
  assert.equal(separateSentences('when burnt.Secret.Does not stack.'), 'when burnt. Secret. Does not stack.');
  assert.equal(separateSentences('auras revealed.5 charges.'), 'auras revealed. 5 charges.');
  assert.equal(separateSentences('S.T.A.R.S. moves 0.5 meters'), 'S.T.A.R.S. moves 0.5 meters');
});

test('cosmetics found on several wiki pages are listed once', () => {
  const { dedupeCosmetics } = require('./dedupe-cosmetics');
  const entry = (overrides) => ({
    id: 'the-blight--true-blight--outfit--k21-outfit-007',
    name: 'True Blight',
    baseCharacterName: 'The Blight',
    pieceType: 'Outfit',
    image: 'first.png',
    rarity: 'Event',
    sourceKind: 'wiki-template-featured',
    assetFileTitleCandidates: ['File:K21 outfit 007.png'],
    description: 'Outfit cosmetic for The Blight',
    aliases: ['the eternal blight event featured'],
    ...overrides
  });
  const copy = entry({
    id: 'the-blight--true-blight--outfit--k21-outfit-007-2',
    image: 'second.png',
    rarity: 'Very Rare',
    sourceKind: 'wiki-collection-page',
    assetFileTitleCandidates: ['File:K21_outfit_007.png'],
    description: 'An extreme overdose of putrid serum.',
    aliases: ['hallowed curse']
  });
  const [merged, ...rest] = dedupeCosmetics([entry({}), copy]);
  assert.equal(rest.length, 0);
  assert.equal(merged.id, 'the-blight--true-blight--outfit--k21-outfit-007');
  assert.equal(merged.image, 'first.png');
  assert.equal(merged.rarity, 'Very Rare');
  assert.equal(merged.description, 'An extreme overdose of putrid serum.');
  assert.ok(merged.aliases.includes('hallowed curse') && merged.aliases.includes('the eternal blight event featured'));

  // Different cosmetics that share one icon file stay separate.
  const crowns = ['Frank', 'Julie'].map((who) => entry({ id: `crown-${who}`, name: `5th Anniversary Crown (${who})` }));
  assert.equal(dedupeCosmetics(crowns).length, 2);
});

test('search nicknames point at names in the database', () => {
  const config = fs.readFileSync(path.join(__dirname, '../web/games/dbd/config.js'), 'utf8');
  const block = config.match(/const SEARCH_NICKNAMES = ([\s\S]*?\}\));/)[1];
  const nicknames = vm.runInNewContext(block);
  const database = vm.runInNewContext(`${fs.readFileSync(path.join(__dirname, '../web/data.js'), 'utf8')};DATABASE`, { window: {} });
  const names = new Set([...database.perks, ...database.killers, ...database.addons].map((entry) => entry.name));
  const missing = Object.entries(nicknames).filter(([, name]) => !names.has(name)).map(([nickname, name]) => `${nickname}: ${name}`);
  assert.deepEqual(missing, []);
});

test('a sound file with an image name is not accepted as a picture', () => {
  const { isImageFile } = require('./cosmetics-shared');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbd-image-test-'));
  try {
    const write = (name, bytes) => { const file = path.join(root, name); fs.writeFileSync(file, bytes); return file; };
    assert.equal(isImageFile(write('king.png', 'OggS and the rest of a sound')), false);
    assert.equal(isImageFile(write('real.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]))), true);
    assert.equal(isImageFile(write('real.webp', 'RIFF0000WEBPVP8 ')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
