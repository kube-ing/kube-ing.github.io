// Fetches recent activity from Letterboxd (RSS) and MyAnimeList (via Jikan)
// and writes it to data/feeds.json for the secret page. Runs weekly in GitHub Actions.
// No dependencies: needs Node 20+.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const LETTERBOXD_USER = 'zhekev';
const MAL_USER = 'koolkube';
const OUT = 'data/feeds.json';
const UA = 'kevinkurienalex.com feed updater (+https://kevinkurienalex.com)';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, type = 'json') {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: type === 'json' ? 'application/json' : 'application/rss+xml, text/xml' } });
    if (res.ok) return type === 'json' ? res.json() : res.text();
    if (attempt === 3) throw new Error(`${url} -> HTTP ${res.status}`);
    await sleep(2000 * attempt);
  }
}

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : null; };

export function parseLetterboxd(xml, limit = 6) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
  const films = [];
  for (const it of items) {
    const title = tag(it, 'letterboxd:filmTitle');
    if (!title) continue; // skip lists and other non-diary items
    const desc = tag(it, 'description') || '';
    const poster = (desc.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;
    const rating = tag(it, 'letterboxd:memberRating');
    films.push({
      title,
      year: tag(it, 'letterboxd:filmYear'),
      rating: rating ? Number(rating) : null,
      rewatch: tag(it, 'letterboxd:rewatch') === 'Yes',
      liked: tag(it, 'letterboxd:memberLike') === 'Yes',
      watched: tag(it, 'letterboxd:watchedDate'),
      url: tag(it, 'link'),
      poster,
    });
    if (films.length >= limit) break;
  }
  return films;
}

export function parseMalUpdates(json, limit = 6) {
  return (json?.data?.anime || []).slice(0, limit).map(u => ({
    title: u.entry?.title,
    url: u.entry?.url,
    image: u.entry?.images?.jpg?.image_url || null,
    status: u.status || null,
    episodes_seen: u.episodes_seen ?? null,
    episodes_total: u.episodes_total ?? null,
    score: u.score || null,
    date: u.date || null,
  })).filter(a => a.title);
}

export function parseMalFavorites(json, limit = 6) {
  return (json?.data?.anime || []).slice(0, limit).map(a => ({
    title: a.title,
    url: a.url,
    image: a.images?.jpg?.image_url || null,
  })).filter(a => a.title);
}

async function main() {
  let prev = {};
  try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
  const out = { updated: new Date().toISOString(), letterboxd: prev.letterboxd || null, mal: prev.mal || null };
  const errors = [];

  try {
    const xml = await get(`https://letterboxd.com/${LETTERBOXD_USER}/rss/`, 'text');
    out.letterboxd = { user: LETTERBOXD_USER, profile: `https://letterboxd.com/${LETTERBOXD_USER}/`, films: parseLetterboxd(xml) };
  } catch (e) { errors.push(`Letterboxd: ${e.message}`); }

  try {
    const updates = await get(`https://api.jikan.moe/v4/users/${MAL_USER}/userupdates`);
    await sleep(1200); // stay well inside Jikan's rate limit
    const favs = await get(`https://api.jikan.moe/v4/users/${MAL_USER}/favorites`);
    out.mal = { user: MAL_USER, profile: `https://myanimelist.net/profile/${MAL_USER}`, recent: parseMalUpdates(updates), favorites: parseMalFavorites(favs) };
  } catch (e) { errors.push(`MyAnimeList: ${e.message}`); }

  await mkdir('data', { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
  if (errors.length) console.warn('Kept previous data for:\n  ' + errors.join('\n  '));
  console.log(`Wrote ${OUT}: ${out.letterboxd?.films?.length ?? 0} films, ${out.mal?.recent?.length ?? 0} anime updates, ${out.mal?.favorites?.length ?? 0} favourites`);
  if (errors.length === 2) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
