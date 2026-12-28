# The Entity's Wiki

A fan-made Dead by Daylight wiki with its own tools: a build editor, a loadout shuffler, daily guessing games and a match log.

**[Open the site](https://entity-wiki.pages.dev)** · **[Android app on Google Play](https://play.google.com/store/apps/details?id=com.theentity.wiki)**

It is free, and there are no ads, accounts or tracking. Your builds, matches, notes and favorites stay in your browser.

[![The killer page for The First, with the article, contents list and stats box](docs/images/killer-page.webp)](https://entity-wiki.pages.dev/?view=killers)

## The wiki

- **Killers and survivors:** each one has a full page with lore, perks, chapter and cosmetics. Killer pages add stats, power and add-ons.
- **Perks:** filter by type, such as Exhaustion, Hex or Aura, and compare up to four side by side. You can switch between the older wording and the wording used since patch 9.5.0.
- **Items, add-ons and offerings:** search them and sort by rarity.
- **Cosmetics:** browse by character and rarity.
- **Realms:** every realm has a page, and maps open with their layouts.
- **Chronicle:** every release since June 2016, with the characters and maps it added.
- **Glossary and game icons:** community slang, status effects and what each icon means.

The main search covers all of it. It tolerates small typos (`sprnt burst`), reads phrases (`survivor healing perks`) and takes prefixes (`perks:`, `maps:`, `cosmetics:`). `random:killer` picks a killer and two add-ons for you.

| Perks | Cosmetics |
| --- | --- |
| ![Perks page filtered to Exhaustion perks](docs/images/perks.webp) | ![Cosmetics page showing killer cosmetics](docs/images/cosmetics.webp) |

## The tools

- **Build Lab:** make a loadout with perks, item, add-ons and offering. Save it, tag it, or share it as text that others can import.
- **Chaos Shuffle:** get a random loadout, drawn only from the characters you own if you like. On a phone, you can shake to roll.
- **Wordle:** five guessing modes, from killer stats to emoji clues and perk icons. Each has a daily puzzle and a practice mode.
- **Match Log:** record your matches, then see your results by killer, build and map.
- **Progression Hub:** track achievements, your roster and your own challenges.
- **Prestige calculator:** estimate the Bloodpoints and matches left to reach a prestige.
- **Community:** Otzdarva's tier lists, builds and guides, next to the wiki's own perk text.

You can export everything you saved to a backup file from Settings.

| Chaos Shuffle | Wordle |
| --- | --- |
| ![A random survivor loadout in Chaos Shuffle](docs/images/chaos-shuffle.webp) | ![A Wordle game with three guesses](docs/images/wordle.webp) |

The site also has its own phone layout:

![Search, a killer page and the Chronicle on a phone](docs/images/phone.webp)

## How it's built

The site is a React app made of static files, with no server behind it. A small build script compiles the code and game data ahead of time.

- **Engine and game are separate.** `web/engine` holds the generic parts, such as routing, search layout, articles and themes. `web/games/dbd` and `web/app.jsx` hold everything about Dead by Daylight. [ADAPTER.md](the-entity-wiki/ADAPTER.md) explains the split.
- **Game data lives in JSON.** Scripts collect changes from several sources. They are reviewed before they go in, because the sources can be late or disagree.
- **Bad data doesn't ship.** Before each deploy, checks look for missing images, broken perk links, duplicate cosmetics and stale files. Then a headless Chrome opens the site.

| Path | What's there |
| --- | --- |
| `the-entity-wiki/content/` | Game data, edited here |
| `the-entity-wiki/web/` | The site: source, images and generated files |
| `the-entity-wiki/scripts/` | Sync, build and check scripts |
| `the-entity-wiki/android/` | Android test build. The Play Store app has its own repository |
| `api/` | Standalone scrapers and their raw data |

## Run it locally

You need Node.js 22 and Python 3.

```bash
git clone https://github.com/Baptiste-Sys32/DBD-Entity-Wiki-Website.git
cd DBD-Entity-Wiki-Website/the-entity-wiki
npm install
python3 -m http.server 8000 --directory web
```

Then open <http://localhost:8000>. The images make this a large download.

After you change `content/`, `web/app.jsx`, `web/engine/` or `web/games/`, rebuild and check:

```bash
npm run build:data
npm run build:sitemap
npm run check:data
```

Don't edit `web/runtime/` or the data files directly in `web/`, such as `data.js`. The build overwrites them.

The browser test needs Chrome and `pip install websockets`:

```bash
npm run test:smoke
```

## Deploys

A push to `main` runs [the checks](.github/workflows/content-guardrails.yml), then publishes `the-entity-wiki/web` to Cloudflare Pages. If a check fails, the live site stays as it was. The repository needs two secrets: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.

A [separate check](.github/workflows/app-parity.yml) compares the game data with the Android app. It reports differences but doesn't block a deploy.

## Credits

- [Otzdarva](https://otzdarva.com/) for the tier lists, builds and guides
- [Hens333](https://hens333.com/callouts) for map layouts, along with map guides from the Steam community
- The [Dead by Daylight Wiki](https://deadbydaylight.wiki.gg/) and [dbd.tricky.lol](https://dbd.tricky.lol/) for game data and images

Found a mistake? [Open an issue](https://github.com/Baptiste-Sys32/DBD-Entity-Wiki-Website/issues).

## License

Made by Baptiste Deparday. The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE): you can use and change it for noncommercial purposes if you keep the [notice](NOTICE).

This is an unofficial fan project. It is not affiliated with or endorsed by Behaviour Interactive. Dead by Daylight and its characters, names and images belong to their owners.
