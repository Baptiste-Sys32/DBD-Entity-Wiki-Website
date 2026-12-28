#!/usr/bin/env node
// Downloads the picture of every ready cosmetic that has none, or whose file is
// not an image. Entries with a .webp path are converted, which needs
// Python with Pillow. Needs access to deadbydaylight.wiki.gg.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { CONTENT_PATH, WEB_ROOT, readJson, requestJson, request, isImageFile } = require('./cosmetics-shared');

const BATCH = 50;
const PARALLEL = 4;
const RESIZE = 'import sys;from PIL import Image\nim=Image.open(sys.argv[1]).convert("RGBA");im.thumbnail((512,512),Image.LANCZOS);im.save(sys.argv[2],"WEBP",quality=85,method=6)';
const titleKey = (title) => { const text = String(title).replace(/_/g, ' ').trim(); return text.replace(/^File:(.)/i, (_, first) => `File:${first.toUpperCase()}`); };

async function imageUrls(titles) {
  const urls = new Map();
  const wanted = [...new Set(titles.map(titleKey))];
  for (let i = 0; i < wanted.length; i += BATCH) {
    const data = await requestJson({ action: 'query', titles: wanted.slice(i, i + BATCH).join('|'), prop: 'imageinfo', iiprop: 'url|mime', redirects: '1' });
    const found = new Map(Object.values(data.query?.pages || {}).filter((page) => /^image\//.test(page.imageinfo?.[0]?.mime || '')).map((page) => [titleKey(page.title), page.imageinfo[0].url]));
    const moved = new Map([...(data.query?.normalized || []), ...(data.query?.redirects || [])].map(({ from, to }) => [titleKey(from), titleKey(to)]));
    wanted.slice(i, i + BATCH).forEach((title) => {
      let target = title;
      for (let hop = 0; hop < 3 && !found.has(target) && moved.has(target); hop++) target = moved.get(target);
      if (found.has(target)) urls.set(title, found.get(target));
    });
  }
  return urls;
}

function save(buffer, target, scratch) {
  const source = path.join(scratch, `${path.basename(target)}.source`);
  fs.writeFileSync(source, buffer);
  if (!isImageFile(source)) throw new Error('the wiki returned a file that is not an image');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!target.endsWith('.webp')) fs.copyFileSync(source, target);
  else execFileSync('python3', ['-c', RESIZE, source, target]);
  fs.unlinkSync(source);
}

async function main() {
  const catalog = readJson(CONTENT_PATH);
  const missing = [...catalog.characterSwaps, ...catalog.fullSets].filter((entry) => {
    if (entry.status !== 'ready') return false;
    const file = path.join(WEB_ROOT, entry.image);
    return !fs.existsSync(file) || !isImageFile(file);
  });
  console.log(`download-cosmetic-images: ${missing.length} pictures to fetch`);
  const urls = await imageUrls(missing.flatMap((entry) => entry.assetFileTitleCandidates));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmetic-images-'));
  const failed = [];
  let done = 0;
  const queue = [...missing];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const url = entry.assetFileTitleCandidates.map((title) => urls.get(titleKey(title))).find(Boolean);
      let problem = url ? '' : 'no image on the wiki';
      for (let attempt = 0; url && attempt < 4; attempt++) {
        try {
          save(await request(url, 'buffer'), path.join(WEB_ROOT, entry.image), scratch);
          problem = '';
          break;
        } catch (error) {
          problem = error.message;
          await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        }
      }
      if (problem) failed.push(`${entry.id}\t${entry.assetFileTitleCandidates.join(', ')}\t${problem}`);
      else if (++done % 200 === 0) console.log(`download-cosmetic-images: ${done} done`);
    }
  }));
  fs.rmSync(scratch, { recursive: true, force: true });
  console.log(`download-cosmetic-images: saved ${done}, failed ${failed.length}`);
  failed.forEach((line) => console.log(`FAILED\t${line}`));
}

if (require.main === module) main().catch((error) => { console.error(`download-cosmetic-images: ${error.message}`); process.exitCode = 1; });

module.exports = { imageUrls, save };
