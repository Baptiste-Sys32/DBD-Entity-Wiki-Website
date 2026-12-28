# Feature contract

What the site must keep doing when its pages are changed or redesigned. Written for the
`redesign/codex-v6` rebuild and updated on December 28, 2026 to match the live code.

Rule: **no feature may be removed or silently altered.** If a change conflicts with this file,
stop and settle it first, then update this file with the change.

The pages are in `the-entity-wiki/web/app.jsx`, the shared parts in `web/engine/`, and the game
settings in `web/games/dbd/config.js`. See `the-entity-wiki/ADAPTER.md`.

## Views

`renderContent` in `app.jsx` picks the page. Every view name needs a matching `case`, and must be in
`KNOWN_VIEWS`. Any other name shows the "Page not found" page.

| View | Component | Must keep |
|---|---|---|
| home | HomeView | search with prefixes `killers: survivors: perks: builds: maps: items: addons: offerings: glossary: icons: challenges: chapter: legendary: cosmetics:` and `random:`; build import; pull to refresh |
| killers, survivors | ListView | search, sort, favorites, owned-only filter; a tap opens the character page |
| perks | ListView | 13 filters (All, Survivor, Killer, Favorites, Exhaustion, Hex, Boon, Scourge, Obsession, Aura, Stealth, Gen, Healing); compare up to 4 by long press or the Compare button; saved search and filter; legacy and post-9.5.0 descriptions |
| killer, survivor | CharacterArticleView | power, perks, add-ons, lore, chronicle and cosmetics sections; killer notes; focus on one cosmetic through `cosmeticId` |
| perk | PerkArticleView | description, "Works Well With", notes |
| realm | RealmArticleView | maps, characters introduced alongside, chronicle, notes |
| map | MapArticleView | layouts, overview, other maps in the realm, characters introduced alongside, notes. Notes saved under a map's older IDs still show |
| release | ReleaseArticleView | what each release added |
| items | ItemsView | survivor items and killer add-ons, search, type filter, favorites, target highlight |
| offerings | OfferingsView | role filter, search, favorites, target highlight |
| realms | RealmsView | search, realm groups, map viewer |
| buildLab, builds | BuildPlannerView, BuildForm | create, edit, share, favorite, delete; filters; ready-made builds (`showTemplates`); share codes stay readable |
| roulette | ChaosShuffleView | role and slot choices, owned pool, shake to roll, share |
| worldle | WorldleView | 5 modes (classic, emoji, survivor perk, killer perk, teachables), daily and practice; stats, streaks, last 30 results; compact layout at 640 px or less |
| progression | ProgressionView | 4 tabs that can be reordered: achievements, roster, challenges, analytics |
| matches | MatchLogView | match form, history filters, killer win threshold, edit and delete |
| cosmetics | CosmeticsView | search, role and character filters, 120 at a time with "Show more" |
| gameIcons | GameIconsView | glossary and grid modes, filters, search, icon popup |
| glossary | GlossaryView | search, A-Z groups |
| timeline | TimelineView | search, year filter, expandable releases |
| favorites | FavoritesView | All plus 6 types: killers, survivors, perks, items, add-ons, offerings |
| prestige | PrestigeCalculatorView | bloodpoint calculator |
| communityContent, quotes | CommunityContentView | 7 tabs: add-on tier list, builds, character intel, academy, tier lists, guide vault, links. `quotes` is an old address and must keep working |
| settings | SettingsView | display settings, backup copy, download and restore |

## Addresses and navigation

- Pages use `?view=X&id=Y`. `buildRouteUrl` in `web/engine/core.js` builds them. Old links, including `?profileId=`, must still open.
- Back, Forward, refresh and copied links must work on every page, with the scroll position restored.
- Navigation uses `RouteLink`, never a button that calls `setView`. Google follows only real links.
- `index.html` must not contain a canonical tag. `app.jsx` adds one per page.

## Popups

These open over the page. Everything else is a page with its own address.

- `MapLayoutModal`: map drawing, variations and floors, zoom, notes, message when the drawing is missing.
- `PerkCompareModal`, opened from `FloatingCompareBadge`.
- `ImageLightbox`: larger image.
- Game icon popup in `GameIconsView`.
- Build import on Home.
- Character sheet on the timeline.

The first four use `WikiDialog`, which keeps keyboard focus inside, closes with Escape or a click
outside, and returns focus to the button that opened it. Use it for new popups.

Removed since the first version, now pages: `CharacterProfileModal`, `LoreModal`, `PowerModal` and the
perk `BottomSheet`.

## Saved data

People's saved data lives in their browser. Do not rename these keys:

`dbd_builds_v1`, `dbd_matches_v1`, `dbd_progression_v1`, `dbd_settings_v1`, `dbd_notes_v1`
(notes on `perk`, `map`, `killer` and `realm`), `dbd_last_context_v1`, `dbd_worldle_v1`, `dbd_ui_state_v1`.
The older `dbd_achievements_progress` is still read.

Backups use format 1 (`APP_BACKUP_SCHEMA_VERSION`). A backup from a newer format is refused.

## Appearance

Three color modes: `oled` (default), `dark` and `light`, defined in `web/engine/theme.js`. The page
styles read CSS variables, so use those and not fixed colors. The 12 named themes no longer exist.

## Images and data

- Show `dbd_images` through `AssetFrame` or a local `./dbd_images/` path. Never load game images from another site.
- Images come from the site itself. `DBD_IMAGE_BASE_URL` can point them elsewhere and is not set.
- Cosmetics and community data load when a page needs them, through `web/lazy-data.js` and `web/character-cosmetics/`. Do not add them back to the first load.

## Checks that must pass

`verify-offline-runtime.js` and `smoke-test.py` depend on these:

1. No outside scripts, styles or images in `index.html`, and no `fetch`, `XMLHttpRequest`, `axios` or service worker in the site code.
2. Every `setView('x')` has a matching `case 'x'`.
3. Every killer has an entry in `content/killer-stats.json`, plus Worldle aliases and at least 3 emoji sets.
4. Test hooks stay: `data-smoke-ready`, `data-smoke-view`, `data-smoke-target`, `data-smoke-profile`, `data-smoke-cosmetics`.
5. The texts "Website preferences" (settings) and "Test your DBD knowledge" (Worldle) stay as written.
6. The scrolling area of a page keeps the class `overflow-y-auto`. Scroll restore depends on it.
