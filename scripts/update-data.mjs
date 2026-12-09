// Weekly data update for the secret page on kevinkurienalex.com.
//
//   data/feeds.json  - most recent films and anime (the "Lately on my screen" posters)
//   data/films.json  - every film ever logged on Letterboxd, enriched with TMDB details
//                      (corrections in data/film-overrides.json, edited by hand)
//   data/anime.json  - the full MyAnimeList anime list, with genres and studios
//   data/food-geo.json - map positions for the places in data/food.json (looked up once each)
//
// Run by hand with:  TMDB_API_KEY=... node scripts/update-data.mjs
// Sources: Letterboxd RSS, TMDB API (needs the TMDB_API_KEY secret), MyAnimeList's
// public list JSON, Jikan (unofficial MAL API) for favourites and missing genres,
// and OpenStreetMap Nominatim for restaurant map positions.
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

// Corrections from data/film-overrides.json: TV series, a forced TMDB id, or hiding a film.
export function applyOverrides(films, overrides) {
  const ov = (overrides && overrides.films) || {};
  for (const f of films) {
    const o = ov[`${f.name}|${f.year ?? ''}`];
    f.hidden = !!(o && o.hide);
    const type = (o && o.tmdbType) || 'movie', id = (o && o.tmdbId) || null;
    if ((f.tmdbType || 'movie') !== type || (id && f.tmdbId !== id)) {
      f.tmdbType = type; f.tmdbId = id; f.tmdb = null; delete f.tmdbMissing; // look it up again
    }
    if (type === 'movie') delete f.tmdbType;
  }
}

export function pickTmdbTv(m) {
  const eps = m.number_of_episodes || 0, len = (m.episode_run_time || [])[0] || (m.last_episode_to_air && m.last_episode_to_air.runtime) || 0;
  return {
    id: m.id,
    title: m.name,
    type: 'tv',
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w185${m.poster_path}` : null,
    genres: (m.genres || []).map(g => g.name),
    directors: (m.created_by || []).map(c => c.name),
    runtime: eps && len ? eps * len : null,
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
      const tv = f.tmdbType === 'tv';
      let id = f.tmdbId;
      if (!id) {
        const search = async extra => (await tmdbGet(tv ? '/search/tv' : '/search/movie', { query: f.name, include_adult: 'false', ...extra })).results || [];
        let results = f.year ? await search(tv ? { first_air_date_year: f.year } : { primary_release_year: f.year }) : [];
        if (!results.length && f.year && !tv) results = await search({ year: f.year });
        if (!results.length) results = await search({});
        id = results[0]?.id;
      }
      if (!id) { f.tmdbMissing = true; missing++; continue; }
      f.tmdb = tv ? pickTmdbTv(await tmdbGet(`/tv/${id}`)) : pickTmdb(await tmdbGet(`/movie/${id}`, { append_to_response: 'credits' }));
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

/* ------------------------------ Food map ------------------------------ */
// data/food.json is edited by hand. This finds a map position for each place once and keeps it
// in data/food-geo.json. Two free OpenStreetMap-based geocoders are used, politely (about one
// request a second): Photon (komoot), which is good at fuzzy place names, then Nominatim.
// A match only counts if its name really matches and it is near where the place should be
// (its neighbourhood, a branch hint in the name such as "(Stirchley)", or the city). If nothing
// matches, the pin goes at the neighbourhood and is marked approximate. Entries with
// "manual": true are never changed, so a pin can be fixed by hand.
const GEO_VERSION = 2;
const MAX_GEOCODE_PER_RUN = 120;
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180; const dLat = r(b[0] - a[0]), dLon = r(b[1] - a[1]);
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2)); };
const round5 = x => Number(Number(x).toFixed(5));
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss');
const STOP = new Set(['the', 'and', 'of', 'a', 'de', 'la', 'le', 'do', 'da', 'restaurant', 'restaurang', 'cafe', 'caffe', 'bar', 'grill', 'kitchen', 'house', 'eatery', 'co', 'place', 'street', 'food']);
const tokens = s => fold(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length > 1 && !STOP.has(t));
export const cleanPlaceName = n => String(n).replace(/\(.*?\)/g, '').split(/\s[-|–]\s/)[0].replace(/[®™]/g, '').replace(/\s+/g, ' ').trim();
// A location hint inside the name: "(Stirchley)", "- Castle Bromwich", "Brindleyplace", "Granby Street"...
export function branchHint(name, city) {
  const parts = [...String(name).matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
  const dash = String(name).replace(/\(.*?\)/g, '').split(/\s[-–]\s/).slice(1);
  const generic = /street food|wine|gourmet|restaurant|formerly|indian|^\s*$/i;
  const c = fold(city);
  return [...parts, ...dash].map(h => h.replace(new RegExp(c, 'i'), '').trim()).filter(h => h && !generic.test(h) && !fold(h).includes(c))[0] || null;
}
// How well a found name matches: share of our name's words it has, or (slightly less) of its own words
// we have, so "Panko" matches "Panko and Sushi Brindleyplace" but "Momo Station" doesn't match "Momos".
export function nameScore(want, got) {
  const a = tokens(cleanPlaceName(want)), bt = tokens(got), b = new Set(bt);
  if (!a.length || !b.size) return 0;
  if (a.join('') === bt.join('')) return 1; // "Beach Club" vs "Beachclub"
  const m = a.filter(t => b.has(t)).length;
  return Math.max(m / a.length, (m / bt.length) * 0.8);
}
async function photon(q, near) {
  const u = `https://photon.komoot.io/api/?limit=10&q=${encodeURIComponent(q)}${near ? `&lat=${near[0]}&lon=${near[1]}` : ''}`;
  const res = await get(u); await sleep(1100);
  return ((res && res.features) || []).map(f => ({ name: f.properties && f.properties.name, ll: [round5(f.geometry.coordinates[1]), round5(f.geometry.coordinates[0])] }));
}
async function nominatim(q) {
  const res = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`); await sleep(1100);
  return (Array.isArray(res) ? res : []).map(r => ({ name: r.name || String(r.display_name || '').split(',')[0], ll: [round5(r.lat), round5(r.lon)] }));
}
async function point(q) { const r = await nominatim(q); return r[0] ? r[0].ll : null; }
// Best candidate: name must match; then the closest to the expected spot, within reach.
export function pick(cands, want, anchor, reachKm) {
  return cands.map(c => ({ ...c, s: nameScore(want, c.name), d: anchor ? km(c.ll, anchor) : 0 }))
    .filter(c => c.s >= 0.6 && c.d <= reachKm).sort((x, y) => (y.s - x.s) || (x.d - y.d))[0] || null;
}
export async function geocodeFood() {
  const food = await readJson('data/food.json', null);
  if (!food || !Array.isArray(food.places)) return;
  const geo = await readJson('data/food-geo.json', { cities: {}, places: {} });
  geo.cities ||= {}; geo.areas ||= {}; geo.places ||= {};
  let done = 0, exact = 0, approx = 0;
  for (const p of food.places) {
    const key = `${p.name}|${p.city}`, old = geo.places[key];
    // A street address in food.json wins: it's looked up once, and again only if the address changes.
    if (old && (old.manual || (old.v === GEO_VERSION && (old.addr || null) === (p.address || null)))) continue;
    if (done >= MAX_GEOCODE_PER_RUN) break;
    done++;
    try {
      const cityKey = `${p.city}, ${p.country}`;
      if (!geo.cities[cityKey]) { const c = await point(cityKey); if (c) geo.cities[cityKey] = c; }
      const city = geo.cities[cityKey];
      if (p.address) {
        const ll = await point(`${p.address}${p.address.toLowerCase().includes(String(p.city).toLowerCase()) ? '' : ', ' + p.city}, ${p.country}`);
        if (ll && (!city || km(ll, city) < 40)) { geo.places[key] = { lat: ll[0], lon: ll[1], addr: p.address, v: GEO_VERSION }; exact++; continue; }
        console.warn(`Map: ${p.name}: couldn't find the address "${p.address}", trying the name instead`);
      }
      const hint = branchHint(p.name, p.city);
      const where = hint || p.area;
      let anchor = city, reach = 15;
      if (where) {
        const ak = `${where}, ${cityKey}`;
        if (!(ak in geo.areas)) { const a = await point(`${where}, ${p.city}, ${p.country}`); geo.areas[ak] = a && (!city || km(a, city) < 25) ? a : null; }
        if (geo.areas[ak]) { anchor = geo.areas[ak]; reach = hint ? 3 : 5; }
      }
      const brand = cleanPlaceName(p.name);
      let best = pick(await photon(`${brand} ${p.city}`, anchor), p.name, anchor, reach);
      if (!best && brand !== p.name) best = pick(await photon(`${p.name} ${p.city}`, anchor), p.name, anchor, reach);
      if (!best) best = pick(await nominatim(`${brand}, ${where ? where + ', ' : ''}${p.city}, ${p.country}`), p.name, anchor, reach);
      if (!best && brand !== p.name) best = pick(await nominatim(`${p.name}, ${p.city}, ${p.country}`), p.name, anchor, reach);
      if (best) { geo.places[key] = { lat: best.ll[0], lon: best.ll[1], v: GEO_VERSION }; exact++; }
      else if (anchor && anchor !== city) { geo.places[key] = { lat: anchor[0], lon: anchor[1], approx: true, v: GEO_VERSION }; approx++; }
      else geo.places[key] = { missing: true, v: GEO_VERSION };
    } catch (e) { console.warn(`Map: ${p.name}: ${e.message}`); }
  }
  // drop places no longer in food.json
  const keep = new Set(food.places.map(p => `${p.name}|${p.city}`));
  for (const k of Object.keys(geo.places)) if (!keep.has(k)) delete geo.places[k];
  await writeJson('data/food-geo.json', geo);
  if (done) console.log(`Map: checked ${done} places: ${exact} pinned exactly, ${approx} at their neighbourhood, ${done - exact - approx} not found`);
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

  applyOverrides(filmsDoc.films, await readJson('data/film-overrides.json', {}));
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

  try { await geocodeFood(); } catch (e) { console.warn(`Map lookups failed (kept previous): ${e.message}`); }

  feeds.updated = now;
  await writeJson('data/feeds.json', feeds);
  await writeJson('data/films.json', filmsDoc);
  await writeJson('data/anime.json', animeDoc);
  if (problems.length) console.warn('Kept previous data for:\n  ' + problems.join('\n  '));
  console.log(`Done: ${filmsDoc.films.length} films (${filmsDoc.films.filter(f => f.tmdb).length} with TMDB details), ${animeDoc.anime.length} anime`);
  if (problems.length === 2) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
