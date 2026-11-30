# kevinkurienalex.com

Personal academic website of Kevin Kurien Alex, PhD researcher in Computer Science at the University of Birmingham. Hosted on GitHub Pages at **https://kevinkurienalex.com**.

## What's where

| Path | What it is |
|---|---|
| `index.html` | All the page content: header, puzzle, research, publications, talks, teaching, education, contact, and the secret page |
| `css/site.css` | All styles: the red and black theme, light/dark mode, the puzzle, and the chalkboard secret page |
| `js/site.js` | Main page behaviour: light/dark toggle, monogram fun facts, the gerrymandering puzzle |
| `js/secret.js` | The secret page: how it opens and closes, the "Lately on my screen" posters, and the "By the numbers" stats |
| `data/feeds.json` | Most recent films and anime, shown as posters (updated automatically) |
| `data/films.json` | Every film logged on Letterboxd, with TMDB details (updated automatically) |
| `data/anime.json` | The full MyAnimeList anime list (updated automatically) |
| `scripts/update-data.mjs` | The script that refreshes the three data files |
| `.github/workflows/update-data.yml` | Runs that script every Monday and commits the results |
| `CNAME` | Tells GitHub Pages to serve the site at kevinkurienalex.com |
| `.nojekyll` | Tells GitHub Pages to serve files as they are, without processing them |

## Common edits

- **Add a paper or talk:** in `index.html`, copy an existing `<li>` in the Publications or Talks section and change the text. Newest goes first.
- **Change a fun fact:** edit the `facts` list near the top of `js/site.js`.
- **Change colours:** edit the variables at the top of `css/site.css`. `--blue` is the red accent and `--orange` is the black "party" in the puzzle (the names are left over from the original colours).

## The secret page

Opens with the Konami code (↑ ↑ ↓ ↓ ← → ← → B A), five quick clicks on the KKA monogram, or **kevinkurienalex.com/#secret**. It shows hobbies, recent films and anime, and full stats.

## Weekly data update

Every Monday at 05:17 UTC, the **Update films and anime data** workflow:

1. reads the Letterboxd RSS feed (user `zhekev`) and adds any new films to `data/films.json`
2. looks up film details (genres, directors, runtime, posters) on TMDB for films that don't have them yet
3. downloads the full MyAnimeList list (user `koolkube`) and fills in genres and studios via Jikan
4. commits the updated files in `data/`

**Run it now:** Actions → Update films and anime data → Run workflow.

**Settings:** the usernames are in `.github/workflows/update-data.yml`. The TMDB key is the repository secret `TMDB_API_KEY` (Settings → Secrets and variables → Actions).

**If a run fails:** open the run and expand the step **Fetch Letterboxd, TMDB and MyAnimeList data**. Each source logs what it got or why it failed. A failure in one source keeps that source's previous data.

**Full Letterboxd history:** the RSS feed only has recent entries, so `data/films.json` was first built from a Letterboxd data export (Settings → Data → Export Your Data). To pick up changes the feed misses (such as re-rated old films), make a new export and rebuild the file from it.

## Credits

Film data from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. Anime data from [MyAnimeList](https://myanimelist.net/) via [Jikan](https://jikan.moe/). Film diary from [Letterboxd](https://letterboxd.com/).
