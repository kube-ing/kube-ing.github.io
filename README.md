# kevinkurienalex.com

Personal academic website of Kevin Kurien Alex, PhD researcher in Computer Science at the University of Birmingham. Hosted on GitHub Pages at **https://kevinkurienalex.com**.

## What's where

| Path | What it is |
|---|---|
| `index.html` | All the page content: header, puzzle, research, publications, talks, teaching, education, contact, and the secret page |
| `css/site.css` | All styles: the red and black theme, light/dark mode, the puzzle, and the chalkboard secret page |
| `js/site.js` | Main page behaviour: light/dark toggle, monogram fun facts, the gerrymandering puzzle |
| `js/secret.js` | The secret blackboard: its tabs, stats and tiles for films, anime and food |
| `js/games.js` | The research games: a Play button on a paper or talk (`data-game="roads"` or `"fair"` on its `<li>`) opens One-way streets or Fair districts. The best scores in it were found by checking every possible answer, so if you change a map, its best score needs recomputing |
| `js/food-map.js` | The globes (Food and Travel tabs), the Food guide with its street map, and the cuisine doodles |
| `data/feeds.json` | Most recent films and anime, shown as posters (updated automatically) |
| `data/films.json` | Every film logged on Letterboxd, with TMDB details (updated automatically) |
| `data/anime.json` | The full MyAnimeList anime list (updated automatically) |
| `data/food.json` | Restaurants ranked on Beli (edited by hand, see below) |
| `data/food-geo.json` | Map positions for the Food tab (cities by hand, restaurants looked up automatically) |
| `data/film-overrides.json` | Film corrections: TV series, hidden films (edited by hand, see below) |
| `data/travel.json` | Countries I've been to, for the Travel tab (edited by hand) |
| `scripts/update-data.mjs` | The script that refreshes the three data files |
| `.github/workflows/update-data.yml` | Runs that script every Monday and commits the results |
| `CNAME` | Tells GitHub Pages to serve the site at kevinkurienalex.com |
| `.nojekyll` | Tells GitHub Pages to serve files as they are, without processing them |

## Common edits

- **Add a paper or talk:** in `index.html`, copy an existing `<li>` in the Publications or Talks section and change the text. Newest goes first.
- **Change a fun fact:** edit the `facts` list near the top of `js/site.js`.
- **Change colours:** edit the variables at the top of `css/site.css`. `--blue` is the red accent and `--orange` is the black "party" in the puzzle (the names are left over from the original colours).

**After changing a CSS or JS file:** bump the `?v=` number on its `<link>` or `<script>` tag at the top or bottom of `index.html` (for example `?v=2` to `?v=3`). Browsers keep old copies for a while, and a mismatched old script can stop the page from working.

## The secret page

Opens with the Konami code (↑ ↑ ↓ ↓ ← → ← → B A), five quick clicks on the KKA monogram, or a direct link. It has four tabs, each with its own address:

- **kevinkurienalex.com/#secret**: welcome page with the hobby cards
- **#films**: film stats and every film as a poster tile, most recently watched first
- **#anime**: anime stats and every anime as a tile, most recently updated first
- **#food**: a globe of where I've eaten (tap a country for a guide: my places there, best first, on a street map), stats, and every place ranked on Beli
- **#travel**: a spinning globe of the countries I've been to, with flight lines from Birmingham, a tour through my trips in date order, and a year slider

## Updating the Food tab

Beli has no public API, so `data/food.json` is edited by hand. To add a place, open the file on GitHub, click the pencil icon, and copy an entry:

```json
{"rank": 12, "name": "New Place", "score": 9.3, "cuisines": ["Thai"], "price": "££", "area": "City Centre", "city": "Birmingham", "country": "United Kingdom"}
```

- `rank` is its position on your Beli list (1 = favourite). Add 1 to the rank of every place below it.
- `score` is Beli's 0–10 score. Use `null` while Beli shows a padlock (fewer than 10 ratings in that category); those places are kept in the file but not shown on the site.
- `area`, `price` and `cuisines` can be `null` or `[]` if Beli doesn't show them.

Commas matter in JSON: every entry except the last needs a comma after its closing `}`.

**Maps:** the weekly update looks up each new place on OpenStreetMap (Photon, then Nominatim) and saves its position in `data/food-geo.json`. A branch in the name, like "(Stirchley)" or "- Castle Bromwich", is used to pick the right branch. If a place can't be found, it is pinned at its neighbourhood as a hollow "rough location" pin, or left off the map.

To pin a place to an exact address (handy for chains with several branches), add `"address": "66 New Street, Birmingham"` to its entry in `data/food.json`; the next update looks it up. To fix a pin by hand, find the place in Google Maps or OpenStreetMap, copy its coordinates, and set them in `data/food-geo.json` with `"manual": true` so the update never changes it:

```json
"Inji|Birmingham": { "lat": 52.4791, "lon": -1.9021, "manual": true }
```

## Updating the Travel tab

Open `data/travel.json` and add a line like `{"name": "Spain", "region": "Europe", "visits": ["2027-04"]}` to the list. `visits` is one year-month per trip; a new date on an existing country adds a trip to the tour. Use the country's usual English name (for example `Czechia`, `United Arab Emirates`) so the map can find it.

## Fixing a film

Edit `data/film-overrides.json`. The key is the film's name and year exactly as on Letterboxd:

```json
"Chernobyl|2019": { "tmdbType": "tv" },
"Frieren: Beyond Journey's End|2023": { "hide": true }
```

- `"tmdbType": "tv"` looks it up as a TV series on TMDB (right poster, creators, total runtime).
- `"tmdbId": 12345` forces a specific TMDB entry if the wrong one was picked.
- `"hide": true` leaves it off the site.

Hidden films disappear straight away; poster fixes apply at the next weekly update.

## Weekly data update

Every Monday at 05:17 UTC, the **Update films and anime data** workflow:

1. reads the Letterboxd RSS feed (user `zhekev`) and adds any new films to `data/films.json`
2. looks up film details (genres, directors, runtime, posters) on TMDB for films that don't have them yet
3. downloads the full MyAnimeList list (user `koolkube`) and fills in genres and studios via Jikan
4. looks up map positions for any new places in `data/food.json`
5. commits the updated files in `data/`

**Run it now:** Actions → Update films and anime data → Run workflow.

**Settings:** the usernames are in `.github/workflows/update-data.yml`. The TMDB key is the repository secret `TMDB_API_KEY` (Settings → Secrets and variables → Actions).

**If a run fails:** open the run and expand the step **Fetch Letterboxd, TMDB and MyAnimeList data**. Each source logs what it got or why it failed. A failure in one source keeps that source's previous data.

**Full Letterboxd history:** the RSS feed only has recent entries, so `data/films.json` was first built from a Letterboxd data export (Settings → Data → Export Your Data). To pick up changes the feed misses (such as re-rated old films), make a new export and rebuild the file from it.

## Credits

Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (darkened with CSS); coastlines from [Natural Earth](https://www.naturalearthdata.com/) via world-atlas. Film data from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. Anime data from [MyAnimeList](https://myanimelist.net/) via [Jikan](https://jikan.moe/). Film diary from [Letterboxd](https://letterboxd.com/).
