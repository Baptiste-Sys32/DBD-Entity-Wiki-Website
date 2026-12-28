#!/usr/bin/env node
// The wiki lists one cosmetic on several pages (its collection, an event, a
// "featured" list), so discovery finds it more than once. This merges those
// copies: same character, same game icon file, same name.
const path = require('path');
const fs = require('fs');

const CONTENT_PATH = path.resolve(__dirname, '..', 'content', 'cosmetics.json');
const SOURCE_RANK = { 'wiki-collection-page': 3, 'wiki-template-rift': 2, 'wiki-template': 2, 'manual-wiki-store': 2, 'wiki-page': 2, 'wiki-template-featured': 1 };

// Other spellings and old names of the same cosmetic, checked against the game
// API on 2026-12-28. Different names that share an icon are otherwise kept,
// because some are separate cosmetics (Frank's and Julie's crowns, for example).
const SAME_COSMETIC = {
  'Bleeding Ghostface': 'Bleeding Ghost Face',
  'High-Vis Horror - Joe': 'High-vis Horror (Joey)',
  'Fluid Nightengale': 'Fluid Nightingale',
  'Foul Nightingale': 'Fluid Nightingale',
  'Space Buns & Goggles': 'Afro Puffs & Goggles',
  'Fancy Freshamn': 'Fancy Freshman',
  'Twisted Masquerade Outfit': 'Masquerade Outfit',
  'Rougish Charm': 'Roguish Charm',
  'Forturne Teller': 'Fortune Teller',
  'Wintery Rush': 'Wintry Rush',
  'Penguin Onesie Outfit': 'Penguin Onesie'
};

const nameKey = (name) => String(SAME_COSMETIC[name] || name || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const fileKey = (entry) => String(entry.assetFileTitleCandidates?.[0] || '')
  .replace(/^File:/i, '').replace(/[_ ]+/g, ' ').trim().toLowerCase();
const hasOwnDescription = (entry) => Boolean(entry.description) && !/^[\w ]+ cosmetic for /.test(entry.description);
const isSuffixedCopy = (id, ids) => /-\d+$/.test(id) && ids.has(id.replace(/-\d+$/, ''));

function mergeGroup(group) {
  const ids = new Set(group.map((entry) => entry.id));
  const ranked = [...group].sort((a, b) =>
    // "Cosmetic" means the page did not say which piece it is.
    Number(a.pieceType === 'Cosmetic') - Number(b.pieceType === 'Cosmetic')
    || (SOURCE_RANK[b.sourceKind] || 0) - (SOURCE_RANK[a.sourceKind] || 0)
    || Number(Boolean(SAME_COSMETIC[a.name])) - Number(Boolean(SAME_COSMETIC[b.name]))
    || Number(hasOwnDescription(b)) - Number(hasOwnDescription(a))
    || a.id.localeCompare(b.id));
  const best = ranked[0];
  const current = ranked.filter((entry) => !SAME_COSMETIC[entry.name]);
  // Prefer a plain apostrophe, so searches typed on a keyboard match the name.
  const named = current.find((entry) => !entry.name.includes('’')) || current[0] || best;
  // Keep an existing id and image without the "-2" ending where there is one.
  const sameName = ranked.filter((entry) => nameKey(entry.name) === nameKey(named.name) && !SAME_COSMETIC[entry.name]);
  const identity = sameName.find((entry) => !isSuffixedCopy(entry.id, ids)) || named;
  const slots = ranked.find((entry) => entry.boundSlots?.length) || best;
  const linked = ranked.find((entry) => entry.isLinkedSet) || best;
  return {
    ...best,
    id: identity.id,
    image: identity.image,
    name: named.name,
    description: (ranked.find(hasOwnDescription) || best).description,
    boundSlots: slots.boundSlots,
    bindSummary: slots.bindSummary,
    outfitLinkMode: linked.outfitLinkMode,
    isLinkedSet: linked.isLinkedSet,
    // The other names and collections stay searchable.
    aliases: [...new Set(ranked.flatMap((entry) => [entry.name.toLowerCase(), ...(entry.aliases || [])]))]
      .filter((alias) => !linked.isLinkedSet || !/^unlinked/.test(alias))
  };
}

function dedupeCosmetics(entries) {
  const groups = new Map();
  entries.forEach((entry) => {
    const file = fileKey(entry);
    const key = file ? `${entry.baseCharacterName}|${file}|${nameKey(entry.name)}` : entry.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });
  return [...groups.values()].map((group) => (group.length === 1 ? group[0] : mergeGroup(group)));
}

function linkModeCounts(entries) {
  return entries.reduce((acc, entry) => {
    const key = entry.outfitLinkMode || 'unlinked';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function main() {
  const cosmetics = JSON.parse(fs.readFileSync(CONTENT_PATH, 'utf8'));
  const before = cosmetics.fullSets.length;
  cosmetics.fullSets = dedupeCosmetics(cosmetics.fullSets);
  const counts = linkModeCounts(cosmetics.fullSets);
  const linked = (counts.linked || 0) + (counts.partially_linked || 0);
  Object.assign(cosmetics.metadata, {
    fullSetCount: cosmetics.fullSets.length,
    cosmeticCount: cosmetics.fullSets.length,
    linkedFullSetCount: linked,
    linkedCosmeticCount: linked,
    fullSetLinkModeCounts: counts,
    cosmeticLinkModeCounts: counts
  });
  fs.writeFileSync(CONTENT_PATH, `${JSON.stringify(cosmetics, null, 2)}\n`);
  console.log(`dedupe-cosmetics: ${before} -> ${cosmetics.fullSets.length}`);
}

if (require.main === module) main();

module.exports = { dedupeCosmetics };
