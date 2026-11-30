// Weekly data update for the secret page on kevinkurienalex.com.
//
//   data/feeds.json  - most recent films and anime (the "Lately on my screen" posters)
//   data/films.json  - every film ever logged on Letterboxd, enriched with TMDB details
//   data/anime.json  - the full MyAnimeList anime list, with genres and studios
//
// Run by hand with:  TMDB_API_KEY=... node scripts/update-data.mjs
// Sources: Letterboxd RSS, TMDB API (needs the TMDB_API_KEY secret), MyAnimeList's
// public list JSON, and Jikan (unofficial MAL API) for favourites and missing genres.
// No dependencies: needs Node 20+ (runs on Node 24 in Actions). Runs weekly.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

// Settings come from the workflow (.github/workflows/update-data.yml); the defaults are for running it by hand.
const LETTERBOXD_USER = (process.env.LETTERBOXD_USER || 'zhekev').toLowerCase();
const MAL_USER = process.env.MAL_USER || 'koolkube';
const TMDB_KEY = (process.env.TMDB_API_KEY || '').trim();
const MAX_TMDB_PER_RUN = 400;   // plenty for a first run; later runs only fetch new films
const MAX_JIKAN_PER_RUN = 120;  // genre lookups are slow (rate limited); the rest finish next run
const UA = 'kevinkurienalex.com feed updater (+https://kevinkurienalex.com)';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async (path, fallback) => { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; } };
const writeJson = async (path, data) => { await mkdir('data', { recursive: true }); await writeFile(path, JSON.stringify(data, null, 1) + '\n'); };

async function get(url, { type = 'json', headers = {} } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: type === 'json' ? 'application/json' : 'application/rss+xml, text/xml', ...headers } });
    if (res.ok) return type === 'json' ? res.json() : res.text();
    if (res.status === 404 || attempt === 3) throw new Error(`${url.replace(/api_key=[^&]+/, 'api_key=***')} -> HTTP ${res.status}`);
    await sleep(res.status === 429 ? 4000 * attempt : 1500 * attempt);
  }
}

/* ------------------------------ Letterboxd ------------------------------ */

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : null; };

// Every diary entry in the RSS feed (Letterboxd keeps roughly the latest 50).
export function parseLetterboxd(xml) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
  const films = [];
  for (const it of items) {
    const title = tag(it, 'letterboxd:filmTitle');
    if (!title) continue; // lists and other non-diary items
    const desc = tag(it, 'description') || '';
    const rating = tag(it, 'letterboxd:memberRating');
    const year = tag(it, 'letterboxd:filmYear');
    const tmdbId = tag(it, 'tmdb:movieId');
    const pub = tag(it, 'pubDate');
    films.push({
      title,
      year: year ? Number(year) : null,
      rating: rating ? Number(rating) : null,
      rewatch: tag(it, 'letterboxd:rewatch') === 'Yes',
      liked: tag(it, 'letterboxd:memberLike') === 'Yes',
      watched: tag(it, 'letterboxd:watchedDate'),
      logged: pub && !isNaN(Date.parse(pub)) ? new Date(pub).toISOString().slice(0, 10) : null,
      url: tag(it, 'link'),
      poster: (desc.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null,
      tmdbId: tmdbId ? Number(tmdbId) : null,
    });
  }
  return films;
}

const filmKey = (name, year) => `${String(name).toLowerCase().trim()}|${year ?? ''}`;

// Add new diary entries from the feed to the full history (feed entries are newest first).
export function mergeFilms(history, feed) {
  const byKey = new Map(history.map(f => [filmKey(f.name, f.year), f]));
  let added = 0;
  for (const e of [...feed].reverse()) {
    const k = filmKey(e.title, e.year);
    let f = byKey.get(k);
    if (!f) {
      f = { name: e.title, year: e.year, uri: e.url, rating: null, logged: e.logged || e.watched, watched: null, rewatch: false, liked: false, tmdb: null };
      history.push(f); byKey.set(k, f); added++;
    }
    if (e.rating != null) f.rating = e.rating;
    if (e.watched && (!f.watched || e.watched >= f.watched)) f.watched = e.watched;
    if (e.rewatch) f.rewatch = true;
    if (e.liked) f.liked = true;
    if (e.tmdbId && !f.tmdbId) f.tmdbId = e.tmdbId;
  }
  return added;
}

/* --------------------------------- TMDB --------------------------------- */

function tmdbGet(path, params = {}) {
  const q = new URLSearchParams(params);
  const headers = {};
  if (TMDB_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${TMDB_KEY}`; // v4 "API Read Access Token"
  else q.set('api_key', TMDB_KEY);                                                 // v3 "API Key"
  return get(`https://api.themoviedb.org/3${path}?${q}`, { headers });
}

export function pickTmdb(m) {
  return {
    id: m.id,
    title: m.title,
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w185${m.poster_path}` : null,
    genres: (m.genres || []).map(g => g.name),
    directors: (m.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name),
    runtime: m.runtime || null,
    countries: (m.production_countries || []).map(c => c.name),
    language: m.original_language || null,
  };
}

async function enrichFilms(films) {
  if (!TMDB_KEY) { console.log('TMDB: no TMDB_API_KEY secret set, skipping film details'); return; }
  const todo = films.filter(f => !f.tmdb && !f.tmdbMissing).slice(0, MAX_TMDB_PER_RUN);
  let ok = 0, missing = 0;
  for (const f of todo) {
    try {
      let id = f.tmdbId;
      if (!id) {
        const search = async extra => (await tmdbGet('/search/movie', { query: f.name, include_adult: 'false', ...extra })).results || [];
        let results = f.year ? await search({ primary_release_year: f.year }) : [];
        if (!results.length && f.year) results = await search({ year: f.year });
        if (!results.length) results = await search({});
        id = results[0]?.id;
      }
      if (!id) { f.tmdbMissing = true; missing++; continue; }
      f.tmdb = pickTmdb(await tmdbGet(`/movie/${id}`, { append_to_response: 'credits' }));
      f.tmdbId = id; ok++;
    } catch (e) {
      if (/HTTP 401/.test(e.message)) { console.warn('TMDB: key rejected (HTTP 401). Check the TMDB_API_KEY secret.'); return; }
      console.warn(`TMDB: ${f.name} (${f.year}): ${e.message}`);
    }
    await sleep(60);
  }
  console.log(`TMDB: enriched ${ok} films, ${missing} not found, ${films.filter(f => !f.tmdb && !f.tmdbMissing).length} still to do`);
}

/* ------------------------------ MyAnimeList ----------------------------- */

const MAL_STATUS = { 1: 'Watching', 2: 'Completed', 3: 'On-Hold', 4: 'Dropped', 6: 'Plan to Watch' };
const startYear = str => { const s = String(str || ''); const y4 = s.match(/\d{4}/); if (y4) return Number(y4[0]); const y2 = s.match(/(\d{2})$/); return y2 ? (Number(y2[1]) > 50 ? 1900 : 2000) + Number(y2[1]) : null; };
const names = arr => Array.isArray(arr) ? arr.map(x => x?.name).filter(Boolean) : null;

export function parseMalList(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map(a => ({
    id: a.anime_id ?? null,
    title: String(a.anime_title ?? a.anime_title_eng ?? '').trim(),
    url: a.anime_url ? `https://myanimelist.net${a.anime_url}` : (a.anime_id ? `https://myanimelist.net/anime/${a.anime_id}` : null),
    image: a.anime_image_path ? String(a.anime_image_path).replace(/\/r\/\d+x\d+\//, '/').replace(/\?.*$/, '') : null,
    status: MAL_STATUS[a.status] || null,
    score: a.score || null,
    episodes_seen: a.num_watched_episodes ?? 0,
    episodes_total: a.anime_num_episodes || null,
    type: a.anime_media_type_string || null,
    year: (a.anime_season && a.anime_season.year) || startYear(a.anime_start_date_string),
    genres: names(a.genres),
    studios: names(a.anime_studios),
    updated: a.updated_at ? new Date(a.updated_at * 1000).toISOString() : null,
  })).filter(a => a.title);
}

async function fetchMalList() {
  const all = [];
  for (let offset = 0; offset < 5000; offset += 300) {
    const page = await get(`https://myanimelist.net/animelist/${MAL_USER}/load.json?status=7&offset=${offset}`);
    if (!Array.isArray(page)) throw new Error('unexpected response (is the list public?)');
    all.push(...page);
    if (page.length < 300) break;
    await sleep(1500);
  }
  return parseMalList(all);
}

// load.json sometimes omits genres/studios: fill them from Jikan, keeping earlier lookups.
async function enrichAnime(list, previous) {
  const prevById = new Map((previous || []).map(a => [a.id, a]));
  for (const a of list) {
    const p = prevById.get(a.id);
    if (!p) continue;
    if (!a.genres && p.genres) a.genres = p.genres;
    if (!a.studios && p.studios) a.studios = p.studios;
    if (!a.year && p.year) a.year = p.year;
  }
  const todo = list.filter(a => a.id && a.status !== 'Plan to Watch' && (!a.genres || !a.studios)).slice(0, MAX_JIKAN_PER_RUN);
  let done = 0;
  for (const a of todo) {
    try {
      const d = (await get(`https://api.jikan.moe/v4/anime/${a.id}`)).data || {};
      a.genres = [...names(d.genres) || [], ...names(d.themes) || []];
      a.studios = names(d.studios) || [];
      if (!a.year && d.year) a.year = d.year;
      if (!a.type && d.type) a.type = d.type;
      done++;
    } catch (e) { console.warn(`Jikan: ${a.title}: ${e.message}`); }
    await sleep(1100); // Jikan allows about 60 requests a minute
  }
  if (todo.length) console.log(`Jikan: added genres for ${done} anime, ${list.filter(a => a.status !== 'Plan to Watch' && !a.genres).length} still to do`);
}

export function parseMalFavorites(json, limit = 6) {
  return (json?.data?.anime || []).slice(0, limit).map(a => ({ title: a.title, url: a.url, image: a.images?.jpg?.image_url || null })).filter(a => a.title);
}

/* --------------------------------- main --------------------------------- */

async function main() {
  const now = new Date().toISOString();
  const feeds = await readJson('data/feeds.json', {});
  const filmsDoc = await readJson('data/films.json', { films: [] });
  const animeDoc = await readJson('data/anime.json', { anime: [] });
  const problems = [];

  // Letterboxd: recent posters + grow the full history
  try {
    const entries = parseLetterboxd(await get(`https://letterboxd.com/${LETTERBOXD_USER}/rss/`, { type: 'text' }));
    feeds.letterboxd = { user: LETTERBOXD_USER, profile: `https://letterboxd.com/${LETTERBOXD_USER}/`, films: entries.slice(0, 6) };
    const added = mergeFilms(filmsDoc.films, entries);
    console.log(`Letterboxd: ${entries.length} feed entries, ${added} new films added to history`);
  } catch (e) { problems.push(`Letterboxd: ${e.message}`); }

  await enrichFilms(filmsDoc.films);
  filmsDoc.updated = now;

  // MyAnimeList: full list, recent = most recently updated
  try {
    const list = await fetchMalList();
    await enrichAnime(list, animeDoc.anime);
    animeDoc.anime = list; animeDoc.updated = now;
    animeDoc.user = MAL_USER; animeDoc.profile = `https://myanimelist.net/animelist/${MAL_USER}`;
    const recent = list.filter(a => a.status !== 'Plan to Watch' && a.updated).sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 6)
      .map(a => ({ title: a.title, url: a.url, image: a.image, status: a.status, episodes_seen: a.episodes_seen, episodes_total: a.episodes_total, score: a.score, date: a.updated }));
    feeds.mal = { ...(feeds.mal || {}), user: MAL_USER, profile: `https://myanimelist.net/profile/${MAL_USER}`, recent };
    console.log(`MyAnimeList: ${list.length} anime in list`);
  } catch (e) { problems.push(`MyAnimeList list: ${e.message}`); }

  try {
    await sleep(1100);
    const favs = parseMalFavorites(await get(`https://api.jikan.moe/v4/users/${MAL_USER}/favorites`));
    if (favs.length) feeds.mal = { ...(feeds.mal || {}), favorites: favs };
    console.log(`Jikan favourites: ${favs.length}`);
  } catch (e) { console.warn(`Jikan favourites failed (kept previous): ${e.message}`); }

  feeds.updated = now;
  await writeJson('data/feeds.json', feeds);
  await writeJson('data/films.json', filmsDoc);
  await writeJson('data/anime.json', animeDoc);
  if (problems.length) console.warn('Kept previous data for:\n  ' + problems.join('\n  '));
  console.log(`Done: ${filmsDoc.films.length} films (${filmsDoc.films.filter(f => f.tmdb).length} with TMDB details), ${animeDoc.anime.length} anime`);
  if (problems.length === 2) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
