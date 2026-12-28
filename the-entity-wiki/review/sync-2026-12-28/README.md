# Game data sync, 2026-12-28

Raw collection only. No `content/*.json` file was changed. Base: main at f86843c.

- `raw/`: unmodified responses from dbd.tricky.lol/api. All say version 10.3.2.
- `differences.json`: API against `content/database.json`. Many text differences are formatting; start with `numbersDiffer`.
- `cosmetics-manifest.json`: 178 entries staged by `prepare-collection-update.js`; images are in `web/dbd_images/cosmetics/full_sets/`. `cosmetics-prepare-log.txt` has each command and its result.
- `cosmetics-not-staged.json`, `not-staged-images/`: 39 Terrifier and Ugly Sweaters rows the script could not stage.
- `collections-gap.json`: every wiki collection row whose image title is not in our catalogue, old ones included.
- `terrifier-sienna-defaults.json`, `terrifier-sienna-images/`: 12 default and prestige pieces.
- `four-items.json`, `item-icons/`: boots, bracers, EMP and turret.
- `patch-notes/`: 10.3.2, 10.3.2a and 10.3.2b from wiki.gg, and official Steam posts.
- `official-site-posts.txt`: recent posts on the official collections page.
- `dry-run-*.txt`: discovery output, errors included.

## Check before applying

- Mephisto, Belial, Lilith, 2B and A2 are in the manifest as outfits, and entries with the same name and character already exist in the catalogue.
- 44 manifest entries have an empty rarity (Diablo, NieR Automata, Arcane Academia): the script did not recognise the rarity.
- Bracers have no resolved name in the API. The wiki calls that slot Gauntlets.
- Dashes in derived files were changed to hyphens. `raw/` and the manifest are as received.

## Applied

`items-applied.json`, `cosmetics-applied.json` and `offerings-applied.json` are the manifests applied to `content/`. The raw API responses, duplicate images and `collections-gap.json` are in commits 941c749 and 28996d3. Left out: 5 outfits that already exist as character swaps, 2 Troupe rows without a site character, and the unnamed Onryo tape item.
