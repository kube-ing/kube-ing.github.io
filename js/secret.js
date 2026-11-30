// kevinkurienalex.com: the secret page.
// Opens with the Konami code, five quick clicks on the monogram (handled in js/site.js), or the #secret link.
// Shows the weekly feeds (data/feeds.json) and the full film and anime stats (data/films.json, data/anime.json).
(()=>{
const $=id=>document.getElementById(id);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const toast=t=>window.siteToast&&window.siteToast(t);

/* ---------- weekly feeds (Letterboxd + MyAnimeList), loaded on first visit to the secret page ---------- */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>/^https:\/\//.test(u||'')?esc(u):'';
const stars=r=>{if(r==null)return'';const f=Math.floor(r);return '<span class="stars" aria-label="'+esc(r)+' out of 5 stars">'+'★'.repeat(f)+(r-f>=.5?'½':'')+'</span>'};
const fmtDate=d=>{const t=Date.parse(d);return isNaN(t)?'':new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
const card=(title,url,img,meta)=>`<li><a href="${safeUrl(url)}"><div class="pimg">${safeUrl(img)?`<img src="${safeUrl(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith('?')">`:'?'}</div><div class="cap">${esc(title)}${meta?`<small>${meta}</small>`:''}</div></a></li>`;
const statusText=a=>{const st=esc(a.status||'');const ep=a.episodes_seen!=null?` · ep ${esc(a.episodes_seen)}${a.episodes_total?'/'+esc(a.episodes_total):''}`:'';return st+ep};
let feedsLoaded=false;
const loadFeeds=async()=>{
  if(feedsLoaded)return;feedsLoaded=true;loadStats();
  const none='<p class="empty">Nothing here yet. This fills in once a week, so check back soon.</p>';
  let d=null;
  try{const r=await fetch('data/feeds.json',{cache:'no-cache'});if(r.ok)d=await r.json()}catch(e){}
  const films=d&&d.letterboxd&&d.letterboxd.films||[];
  $('lbFilms').innerHTML=films.length?`<ul class="posters">${films.map(f=>card(f.title,f.url,f.poster,[f.year?esc(f.year):'',stars(f.rating),f.rewatch?'rewatch':'',f.liked?'<span style="color:#ff4a3d">♥</span>':''].filter(Boolean).join(' · '))).join('')}</ul>`:none;
  const rec=d&&d.mal&&d.mal.recent||[],fav=d&&d.mal&&d.mal.favorites||[];
  $('malRecent').innerHTML=rec.length?`<ul class="posters">${rec.map(a=>card(a.title,a.url,a.image,statusText(a))).join('')}</ul>`:none;
  $('malFavs').innerHTML=fav.length?`<h4>All-time favourites</h4><ul class="posters">${fav.map(a=>card(a.title,a.url,a.image,'')).join('')}</ul>`:'';
};

/* ---------- full history + stats (films.json, anime.json) ---------- */
const count=(arr,fn)=>{const m=new Map();for(const x of arr)for(const k of [].concat(fn(x)||[]))if(k!=null&&k!=='')m.set(k,(m.get(k)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))};
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const nf=n=>Number(n).toLocaleString('en-GB');
const bars=(rows,{fmt=v=>nf(v),hot=null,max=null}={})=>{const m=max??Math.max(1,...rows.map(r=>r[1]));return `<ul class="bars">${rows.map(([l,v,extra])=>`<li><span class="l" title="${esc(l)}">${esc(l)}</span><span class="tr"><span class="f${hot&&hot(l,v)?' hot':''}" style="width:${v>0?Math.max(2,v/m*100).toFixed(1):0}%"></span></span><span class="v">${extra??fmt(v)}</span></li>`).join('')}</ul>`};
const chart=(title,body,why='')=>`<div class="chart"><h4>${esc(title)}</h4>${why?`<p class="why">${esc(why)}</p>`:''}${body}</div>`;
const tile=(v,label)=>`<div class="tile"><b>${v}</b><span>${label}</span></div>`;
const starTxt=r=>r==null?'':'★'.repeat(Math.floor(r))+(r%1?'½':'');

function filmPanel(doc){
  const films=(doc&&doc.films)||[];
  if(!films.length)return '<p class="empty">No films yet. This fills in after the weekly update.</p>';
  const rated=films.filter(f=>f.rating!=null),withT=films.filter(f=>f.tmdb);
  const mins=withT.map(f=>f.tmdb.runtime).filter(Boolean);
  const decades=count(films,f=>f.year?Math.floor(f.year/10)*10+'s':null).sort((a,b)=>a[0].localeCompare(b[0]));
  const favDecade=[...decades].sort((a,b)=>b[1]-a[1])[0];
  const steps=[0.5,1,1.5,2,2.5,3,3.5,4,4.5,5].map(r=>[starTxt(r),rated.filter(f=>f.rating===r).length]).filter((r,i,arr)=>arr.slice(0,i+1).some(x=>x[1]));
  const top=Math.max(...steps.map(s=>s[1]));
  const oldest=[...films].filter(f=>f.year).sort((a,b)=>a.year-b.year)[0];
  let html=`<div class="tiles">${tile(nf(films.length),'films logged')}${rated.length?tile(avg(rated.map(f=>f.rating)).toFixed(2),`average rating, out of 5 (${nf(rated.length)} rated)`):''}${mins.length?tile(nf(Math.round(mins.reduce((a,b)=>a+b,0)/60)),`hours of film${mins.length<films.length?` (from ${nf(mins.length)} films with runtimes)`:''}`):''}${tile(nf(rated.filter(f=>f.rating===5).length),'five-star films')}${favDecade?tile(esc(favDecade[0]),`favourite decade (${nf(favDecade[1])} films)`):''}${oldest?tile(esc(oldest.year),`oldest film: ${esc(oldest.name)}`):''}</div><div class="charts">`;
  html+=chart('How I rate',bars(steps,{hot:(l,v)=>v===top}),`${nf(rated.length)} rated films`);
  html+=chart('Films by decade',bars(decades,{hot:(l)=>favDecade&&l===favDecade[0]}),'by release year');
  if(withT.length){
    const g=count(withT,f=>f.tmdb.genres).slice(0,8);
    html+=chart('Top genres',bars(g,{hot:(l,v)=>v===g[0][1]}),'a film can have several genres');
    const gr=count(withT,f=>f.tmdb.genres).filter(([,n])=>n>=3).map(([gname,n])=>[gname,avg(withT.filter(f=>f.rating!=null&&f.tmdb.genres.includes(gname)).map(f=>f.rating))||0,n]).sort((a,b)=>b[1]-a[1]).slice(0,6);
    if(gr.length)html+=chart('Best-rated genres',bars(gr.map(([l,v,n])=>[l,v,`${v.toFixed(1)}★`]),{max:5,hot:(l,v)=>v===gr[0][1]}),'average rating, genres with 3+ films');
    const d=count(withT,f=>f.tmdb.directors).filter(([,n])=>n>=2).slice(0,6);
    if(d.length)html+=chart('Directors I keep coming back to',bars(d,{hot:(l,v)=>v===d[0][1]}),'directors with 2+ films');
    const c=count(withT,f=>f.tmdb.countries).slice(0,6);
    if(c.length)html+=chart('Where the films come from',bars(c,{hot:(l,v)=>v===c[0][1]}),'production countries');
  } else html+=chart('Genres, directors and more','<p class="empty">These appear after the first TMDB update.</p>');
  html+='</div>';
  const genres=count(withT,f=>f.tmdb.genres).map(x=>x[0]).sort();
  html+=`<h4 style="font:700 30px Caveat,cursive;margin:0 0 10px">Every film</h4><div class="listbar"><input id="fq" type="search" placeholder="Search films, directors…" aria-label="Search films"><select id="fs" aria-label="Sort films"><option value="rd">Highest rated</option><option value="ra">Lowest rated</option><option value="yd">Newest release</option><option value="ya">Oldest release</option><option value="az">A to Z</option><option value="lg">Recently logged</option></select>${genres.length?`<select id="fg" aria-label="Filter by genre"><option value="">All genres</option>${genres.map(g=>`<option>${esc(g)}</option>`).join('')}</select>`:''}<span class="count" id="fc"></span></div><ul class="all" id="fl"></ul>`;
  return html;
}
function drawFilmList(films){
  const q=($('fq').value||'').toLowerCase().trim(),sort=$('fs').value,g=$('fg')?$('fg').value:'';
  let rows=films.filter(f=>(!g||(f.tmdb&&f.tmdb.genres.includes(g)))&&(!q||[f.name,f.year,...(f.tmdb?f.tmdb.directors:[]),...(f.tmdb?f.tmdb.genres:[])].join(' ').toLowerCase().includes(q)));
  const by={rd:(a,b)=>(b.rating??-1)-(a.rating??-1),ra:(a,b)=>(a.rating??9)-(b.rating??9),yd:(a,b)=>(b.year||0)-(a.year||0),ya:(a,b)=>(a.year||9999)-(b.year||9999),az:(a,b)=>a.name.localeCompare(b.name),lg:(a,b)=>String(b.watched||b.logged||'').localeCompare(String(a.watched||a.logged||''))};
  rows.sort((a,b)=>by[sort](a,b)||a.name.localeCompare(b.name));
  $('fc').textContent=`${nf(rows.length)} of ${nf(films.length)} films`;
  $('fl').innerHTML=rows.map(f=>{const t=f.tmdb;const meta=[t&&t.directors.length?t.directors.join(', '):'',t?t.genres.slice(0,3).join(', '):'',t&&t.runtime?t.runtime+' min':''].filter(Boolean).map(esc).join(' · ');
    return `<li><span class="th">${t&&safeUrl(t.poster)?`<img src="${safeUrl(t.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:''}</span><span class="nm"><a href="${safeUrl(f.uri)}">${esc(f.name)}</a> <span style="color:#9d9a94;font-size:17px">${esc(f.year||'')}</span>${meta?`<small>${meta}</small>`:''}</span><span class="rt">${f.rating!=null?stars(f.rating):'<span style="color:#9d9a94">not rated</span>'}${f.rewatch?' <span title="rewatched" style="color:#9d9a94">↻</span>':''}</span></li>`}).join('')||'<li><span></span><span class="empty">No films match.</span><span></span></li>';
}

const ST_COL={'Watching':'#e3241b','Completed':'#f4f2ee','On-Hold':'#8d8a85','Dropped':'#4a4744','Plan to Watch':'#2c2c2c'};
function animePanel(doc){
  const all=(doc&&doc.anime)||[];
  if(!all.length)return '<p class="empty">No anime yet. This fills in after the weekly update.</p>';
  const seen=all.filter(a=>a.status!=='Plan to Watch'),scored=seen.filter(a=>a.score);
  const eps=seen.reduce((n,a)=>n+(a.episodes_seen||0),0);
  const st=count(all,a=>a.status);
  let html=`<div class="tiles">${tile(nf(seen.length),'anime started')}${tile(nf(all.filter(a=>a.status==='Completed').length),'completed')}${tile(nf(eps),'episodes watched')}${tile(nf(Math.round(eps*24/60/24)),'days of anime (at ~24 min an episode)')}${scored.length?tile(avg(scored.map(a=>a.score)).toFixed(2),`mean score, out of 10 (${nf(scored.length)} scored)`):''}${tile(nf(all.filter(a=>a.status==='Watching').length),'watching right now')}</div><div class="charts">`;
  html+=chart('My list',`<div class="stack" aria-hidden="true">${st.map(([s,n])=>`<i style="width:${n/all.length*100}%;background:${ST_COL[s]||'#666'}"></i>`).join('')}</div><div class="legend">${st.map(([s,n])=>`<span><i style="background:${ST_COL[s]||'#666'};outline:1px solid rgba(244,242,238,.4)"></i>${esc(s)} ${nf(n)}</span>`).join('')}</div>`,'by status');
  if(scored.length){const sc=[10,9,8,7,6,5,4,3,2,1].map(n=>[String(n),scored.filter(a=>a.score===n).length]).filter((r,i,arr)=>r[1]||arr.slice(i).some(x=>x[1]));const t=Math.max(...sc.map(x=>x[1]));html+=chart('How I score',bars(sc,{hot:(l,v)=>v===t}),'out of 10')}
  const g=count(seen,a=>a.genres).slice(0,8);
  if(g.length)html+=chart('Top genres',bars(g,{hot:(l,v)=>v===g[0][1]}),'genres and themes, an anime can have several');
  const s=count(seen,a=>a.studios).slice(0,6);
  if(s.length)html+=chart('Favourite studios',bars(s,{hot:(l,v)=>v===s[0][1]}),'by number of anime');
  const ty=count(seen,a=>a.type).slice(0,6);
  if(ty.length)html+=chart('Formats',bars(ty,{hot:(l,v)=>v===ty[0][1]}));
  const dec=count(seen,a=>a.year?Math.floor(a.year/10)*10+'s':null).sort((a,b)=>a[0].localeCompare(b[0]));
  if(dec.length)html+=chart('Anime by decade',bars(dec,{hot:(l,v)=>v===Math.max(...dec.map(x=>x[1]))}),'by start year');
  if(!g.length)html+=chart('Genres and studios','<p class="empty">These appear after the next weekly update.</p>');
  html+=`</div><h4 style="font:700 30px Caveat,cursive;margin:0 0 10px">Every anime</h4><div class="listbar"><input id="aq" type="search" placeholder="Search anime, studios…" aria-label="Search anime"><select id="as" aria-label="Sort anime"><option value="sd">Highest scored</option><option value="up">Recently updated</option><option value="ep">Most episodes</option><option value="az">A to Z</option></select><select id="af" aria-label="Filter by status"><option value="">All statuses</option>${st.map(([x])=>`<option>${esc(x)}</option>`).join('')}</select><span class="count" id="ac"></span></div><ul class="all" id="al"></ul>`;
  return html;
}
function drawAnimeList(all){
  const q=($('aq').value||'').toLowerCase().trim(),sort=$('as').value,f=$('af').value;
  let rows=all.filter(a=>(!f||a.status===f)&&(!q||[a.title,...(a.studios||[]),...(a.genres||[])].join(' ').toLowerCase().includes(q)));
  const by={sd:(a,b)=>(b.score||0)-(a.score||0),up:(a,b)=>String(b.updated||'').localeCompare(String(a.updated||'')),ep:(a,b)=>(b.episodes_seen||0)-(a.episodes_seen||0),az:(a,b)=>a.title.localeCompare(b.title)};
  rows.sort((a,b)=>by[sort](a,b)||a.title.localeCompare(b.title));
  $('ac').textContent=`${nf(rows.length)} of ${nf(all.length)} anime`;
  $('al').innerHTML=rows.map(a=>{const meta=[a.type,a.year,(a.studios||[]).join(', '),(a.genres||[]).slice(0,3).join(', ')].filter(Boolean).map(esc).join(' · ');
    return `<li><span class="th">${safeUrl(a.image)?`<img src="${safeUrl(a.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:''}</span><span class="nm"><a href="${safeUrl(a.url)}">${esc(a.title)}</a>${meta?`<small>${meta}</small>`:''}</span><span class="rt">${a.score?`<span class="stars">${esc(a.score)}</span>/10`:''}<small style="display:block;color:#9d9a94;font-size:12.5px">${esc(a.status||'')}${a.episodes_seen?` · ${esc(a.episodes_seen)}${a.episodes_total?'/'+esc(a.episodes_total):''} ep`:''}</small></span></li>`}).join('')||'<li><span></span><span class="empty">No anime match.</span><span></span></li>';
}
const setTab=t=>{const f=t==='films';$('tabFilms').setAttribute('aria-selected',f);$('tabAnime').setAttribute('aria-selected',!f);$('panelFilms').hidden=!f;$('panelAnime').hidden=f};
$('tabFilms').addEventListener('click',()=>setTab('films'));$('tabAnime').addEventListener('click',()=>setTab('anime'));
document.querySelector('.tabs').addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const toAnime=$('tabAnime').getAttribute('aria-selected')!=='true';setTab(toAnime?'anime':'films');$(toAnime?'tabAnime':'tabFilms').focus()}});
const loadStats=async()=>{
  const getJ=async u=>{try{const r=await fetch(u,{cache:'no-cache'});return r.ok?await r.json():null}catch(e){return null}};
  const [fd,ad]=await Promise.all([getJ('data/films.json'),getJ('data/anime.json')]);
  $('panelFilms').innerHTML=filmPanel(fd);
  if(fd&&fd.films&&fd.films.length){const go=()=>drawFilmList(fd.films);['fq','fs','fg'].forEach(id=>$(id)&&$(id).addEventListener('input',go));go()}
  $('panelAnime').innerHTML=animePanel(ad);
  if(ad&&ad.anime&&ad.anime.length){const go=()=>drawAnimeList(ad.anime);['aq','as','af'].forEach(id=>$(id).addEventListener('input',go));go()}
};

/* ---------- secret page: #secret, Konami code, or 5 quick monogram clicks ---------- */
const secret=$('secret');let lastFocus=null;
const route=()=>{
  const open=location.hash==='#secret';
  if(open&&secret.hidden){loadFeeds();lastFocus=document.activeElement;secret.hidden=false;requestAnimationFrame(()=>secret.classList.add('on'));document.body.style.overflow='hidden';$('closeSecret').focus();toast('You found the secret page.')}
  else if(!open&&!secret.hidden){secret.classList.remove('on');document.body.style.overflow='';setTimeout(()=>{secret.hidden=true},reduce?0:350);lastFocus&&lastFocus.focus&&lastFocus.focus()}
};
const closeSecret=()=>{if(location.hash==='#secret'){history.pushState('',document.title,location.pathname+location.search);route()}};
$('closeSecret').addEventListener('click',closeSecret);
window.addEventListener('hashchange',route);window.addEventListener('popstate',route);
const code=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];let pos=0;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!secret.hidden){closeSecret();return}
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  pos=k===code[pos]?pos+1:(k===code[0]?1:0);
  if(pos===code.length){pos=0;location.hash='secret'}
});
route();

console.log('%cHello, curious person!','font:bold 16px sans-serif','\nYou found the console. There is a secret room on this site: try ↑ ↑ ↓ ↓ ← → ← → B A, or click the monogram five times fast.');
})();
