// kevinkurienalex.com: the secret blackboard.
// Opens with the Konami code, five quick clicks on the monogram (handled in js/site.js), or a link.
// Three pages, each with its own address:
//   #secret  welcome page with the hobby cards
//   #films   film stats and every film as a tile (data/films.json, posters from TMDB)
//   #anime   anime stats and every anime as a tile (data/anime.json)
(()=>{
const $=id=>document.getElementById(id);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const toast=t=>window.siteToast&&window.siteToast(t);
const PAGE=36; // tiles shown at a time

/* ---------- small helpers ---------- */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>/^https:\/\//.test(u||'')?esc(u):'';
const nf=n=>Number(n).toLocaleString('en-GB');
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const starTxt=r=>r==null?'':'★'.repeat(Math.floor(r))+(r%1?'½':'');
const stars=r=>r==null?'':`<span class="stars" aria-label="${esc(r)} out of 5 stars">${starTxt(r)}</span>`;
const fmtDate=d=>{const t=Date.parse(d);return isNaN(t)?'':new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
const count=(arr,fn)=>{const m=new Map();for(const x of arr)for(const k of [].concat(fn(x)||[]))if(k!=null&&k!=='')m.set(k,(m.get(k)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))};
const getJson=async u=>{try{const r=await fetch(u,{cache:'no-cache'});return r.ok?await r.json():null}catch(e){return null}};

const bars=(rows,{fmt=v=>nf(v),hot=null,max=null}={})=>{const m=max??Math.max(1,...rows.map(r=>r[1]));
  return `<ul class="bars">${rows.map(([l,v,label])=>`<li><span class="l" title="${esc(l)}">${esc(l)}</span><span class="tr"><span class="f${hot&&hot(l,v)?' hot':''}" style="width:${v>0?Math.max(2,v/m*100).toFixed(1):0}%"></span></span><span class="v">${label??fmt(v)}</span></li>`).join('')}</ul>`};
const chart=(title,body,why='')=>`<div class="chart"><h4>${esc(title)}</h4>${why?`<p class="why">${esc(why)}</p>`:''}${body}</div>`;
const tile=(v,label)=>`<div class="tile"><b>${v}</b><span>${label}</span></div>`;
const top=rows=>(l,v)=>rows.length&&v===Math.max(...rows.map(r=>r[1]));
const more=body=>`<details class="more"><summary>More stats</summary><div class="charts">${body}</div></details>`;

// A grid of poster tiles with a search box and "Show more".
function tileGrid(root,{items,noun,search,render}){
  let shown=PAGE;
  root.innerHTML=`<div class="gridbar"><input type="search" placeholder="Search ${noun}…" aria-label="Search ${noun}"><span class="count"></span></div><ul class="posters big"></ul><button type="button" class="moreBtn">Show more</button>`;
  const [input,countEl,list,btn]=[root.querySelector('input'),root.querySelector('.count'),root.querySelector('ul'),root.querySelector('.moreBtn')];
  const draw=()=>{
    const q=input.value.toLowerCase().trim();
    const rows=q?items.filter(x=>search(x).toLowerCase().includes(q)):items;
    list.innerHTML=rows.slice(0,shown).map(render).join('')||`<li class="none">No ${noun} match.</li>`;
    countEl.textContent=q?`${nf(rows.length)} of ${nf(items.length)}`:`${nf(items.length)} ${noun}`;
    btn.hidden=rows.length<=shown;
    btn.textContent=`Show more (${nf(rows.length-shown)} left)`;
  };
  input.addEventListener('input',()=>{shown=PAGE;draw()});
  btn.addEventListener('click',()=>{shown+=PAGE;draw()});
  draw();
}
const poster=(src,alt)=>`<div class="pimg">${safeUrl(src)?`<img src="${safeUrl(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith('?')">`:`<span aria-hidden="true">?</span>`}</div>`;

/* ---------- films ---------- */
function renderFilms(doc,feeds){
  const root=$('filmsView');
  const films=((doc&&doc.films)||[]).map((f,i)=>({...f,i}));
  if(!films.length){root.innerHTML='<p class="empty">No films yet. This fills in after the weekly update.</p>';return}
  // Letterboxd posters for recent films that TMDB hasn't covered yet
  const lbPosters=new Map(((feeds&&feeds.letterboxd&&feeds.letterboxd.films)||[]).map(f=>[`${String(f.title).toLowerCase()}|${f.year}`,f.poster]));
  const rated=films.filter(f=>f.rating!=null),withT=films.filter(f=>f.tmdb);
  const mins=withT.map(f=>f.tmdb.runtime).filter(Boolean);
  const decades=count(films,f=>f.year?Math.floor(f.year/10)*10+'s':null).sort((a,b)=>a[0].localeCompare(b[0]));
  const favDecade=[...decades].sort((a,b)=>b[1]-a[1])[0];
  const steps=[0.5,1,1.5,2,2.5,3,3.5,4,4.5,5].map(r=>[starTxt(r),rated.filter(f=>f.rating===r).length]).filter((r,i,arr)=>arr.slice(0,i+1).some(x=>x[1]));
  let html=`<div class="tiles">${tile(nf(films.length),'films logged')}${rated.length?tile(avg(rated.map(f=>f.rating)).toFixed(2),`average rating, out of 5`):''}${mins.length?tile(nf(Math.round(mins.reduce((a,b)=>a+b,0)/60)),`hours of film${mins.length<films.length?` (${nf(mins.length)} films with runtimes)`:''}`):''}${tile(nf(rated.filter(f=>f.rating===5).length),'five-star films')}${favDecade?tile(esc(favDecade[0]),'favourite decade'):''}</div><div class="charts">`;
  html+=chart('How I rate',bars(steps,{hot:top(steps)}));
  let extra='';
  if(withT.length){
    const g=count(withT,f=>f.tmdb.genres).slice(0,8);
    html+=chart('Top genres',bars(g,{hot:top(g)}));
    const gr=count(withT,f=>f.tmdb.genres).filter(([,n])=>n>=3).map(([name])=>[name,avg(withT.filter(f=>f.rating!=null&&f.tmdb.genres.includes(name)).map(f=>f.rating))||0]).sort((a,b)=>b[1]-a[1]).slice(0,6);
    if(gr.length)extra+=chart('Best-rated genres',bars(gr.map(([l,v])=>[l,v,`${v.toFixed(1)}★`]),{max:5,hot:top(gr)}),'average rating, genres with 3+ films');
    const d=count(withT,f=>f.tmdb.directors).filter(([,n])=>n>=2).slice(0,6);
    if(d.length)extra+=chart('Directors I keep coming back to',bars(d,{hot:top(d)}),'directors with 2+ films');
    const c=count(withT,f=>f.tmdb.countries).slice(0,6);
    if(c.length)extra+=chart('Where the films come from',bars(c,{hot:top(c)}),'production countries');
  }
  html+=chart('Films by decade',bars(decades,{hot:top(decades)}),'by release year')+'</div>';
  if(extra)html+=more(extra);
  html+=`<h3 class="gh">Most recently watched first</h3><div id="filmTiles"></div>`;
  root.innerHTML=html;
  // newest first: diary date, then date logged, then order in the history
  const when=f=>f.watched||f.logged||'';
  const sorted=[...films].sort((a,b)=>when(b).localeCompare(when(a))||b.i-a.i);
  tileGrid($('filmTiles'),{items:sorted,noun:'films',
    search:f=>[f.name,f.year,...(f.tmdb?[...f.tmdb.directors,...f.tmdb.genres]:[])].join(' '),
    render:f=>`<li>${poster((f.tmdb&&f.tmdb.poster)||lbPosters.get(`${f.name.toLowerCase()}|${f.year}`),f.name)}<div class="cap">${esc(f.name)}<small>${[f.year?esc(f.year):'',stars(f.rating),f.rewatch?'↻':''].filter(Boolean).join(' · ')}</small>${f.watched?`<small>${esc(fmtDate(f.watched))}</small>`:''}</div></li>`});
}

/* ---------- anime ---------- */
const ST_COL={'Watching':'#e3241b','Completed':'#f4f2ee','On-Hold':'#8d8a85','Dropped':'#4a4744','Plan to Watch':'#2c2c2c'};
function renderAnime(doc){
  const root=$('animeView');
  const all=(doc&&doc.anime)||[];
  if(!all.length){root.innerHTML='<p class="empty">No anime yet. This fills in after the weekly update.</p>';return}
  const seen=all.filter(a=>a.status!=='Plan to Watch'),scored=seen.filter(a=>a.score),ptw=all.length-seen.length;
  const eps=seen.reduce((n,a)=>n+(a.episodes_seen||0),0);
  const st=count(all,a=>a.status);
  let html=`<div class="tiles">${tile(nf(seen.length),'anime started')}${tile(nf(all.filter(a=>a.status==='Completed').length),'completed')}${tile(nf(eps),'episodes watched')}${tile(nf(Math.round(eps*24/60/24)),'days of anime (at ~24 min an episode)')}${scored.length?tile(avg(scored.map(a=>a.score)).toFixed(2),'mean score, out of 10'):''}</div><div class="charts">`;
  html+=chart('My list',`<div class="stack" aria-hidden="true">${st.map(([s,n])=>`<i style="width:${n/all.length*100}%;background:${ST_COL[s]||'#666'}"></i>`).join('')}</div><div class="legend">${st.map(([s,n])=>`<span><i style="background:${ST_COL[s]||'#666'}"></i>${esc(s)} ${nf(n)}</span>`).join('')}</div>`,'by status');
  if(scored.length){const sc=[10,9,8,7,6,5,4,3,2,1].map(n=>[String(n),scored.filter(a=>a.score===n).length]).filter((r,i,arr)=>r[1]||arr.slice(i).some(x=>x[1]));html+=chart('How I score',bars(sc,{hot:top(sc)}),'out of 10')}
  const g=count(seen,a=>a.genres).slice(0,8);
  html+=g.length?chart('Top genres',bars(g,{hot:top(g)})):chart('Genres','<p class="empty">These appear after the next weekly update.</p>');
  html+='</div>';
  let extra='';
  const s=count(seen,a=>a.studios).slice(0,6); if(s.length)extra+=chart('Favourite studios',bars(s,{hot:top(s)}));
  const ty=count(seen,a=>a.type).slice(0,6); if(ty.length)extra+=chart('Formats',bars(ty,{hot:top(ty)}));
  const dec=count(seen,a=>a.year?Math.floor(a.year/10)*10+'s':null).sort((a,b)=>a[0].localeCompare(b[0])); if(dec.length)extra+=chart('Anime by decade',bars(dec,{hot:top(dec)}),'by start year');
  if(extra)html+=more(extra);
  html+=`<h3 class="gh">Most recently watched first</h3>${ptw?`<p class="src">Plus ${nf(ptw)} on my plan-to-watch list.</p>`:''}<div id="animeTiles"></div>`;
  root.innerHTML=html;
  const sorted=[...seen].sort((a,b)=>String(b.updated||'').localeCompare(String(a.updated||''))||a.title.localeCompare(b.title));
  tileGrid($('animeTiles'),{items:sorted,noun:'anime',
    search:a=>[a.title,a.status,...(a.studios||[]),...(a.genres||[])].join(' '),
    render:a=>`<li>${poster(a.image,a.title)}<div class="cap">${esc(a.title)}<small>${[a.score?`<span class="stars">${esc(a.score)}</span>/10`:'',esc(a.status||'')].filter(Boolean).join(' · ')}</small>${a.episodes_seen?`<small>${esc(a.episodes_seen)}${a.episodes_total?' of '+esc(a.episodes_total):''} episodes</small>`:''}</div></li>`});
}

let loaded=false;
const loadData=async()=>{
  if(loaded)return;loaded=true;
  const [films,anime,feeds]=await Promise.all([getJson('data/films.json'),getJson('data/anime.json'),getJson('data/feeds.json')]);
  renderFilms(films,feeds);renderAnime(anime);
};

/* ---------- opening, closing and switching pages ---------- */
const secret=$('secret');let lastFocus=null;
const VIEWS=['secret','films','anime'];
const route=()=>{
  const view=location.hash.slice(1);
  const open=VIEWS.includes(view);
  if(open){
    if(secret.hidden){
      loadData();lastFocus=document.activeElement;secret.hidden=false;
      requestAnimationFrame(()=>secret.classList.add('on'));document.body.style.overflow='hidden';
      if(view==='secret')toast('You found my blackboard.');
    }
    secret.querySelectorAll('.view').forEach(v=>v.hidden=v.dataset.view!==view);
    secret.querySelectorAll('.stabs a').forEach(a=>{if(a.dataset.view===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    secret.scrollTop=0;
    const h=secret.querySelector(`.view[data-view="${view}"] h2`);if(h){h.tabIndex=-1;h.focus({preventScroll:true})}
  } else if(!secret.hidden){
    secret.classList.remove('on');document.body.style.overflow='';
    setTimeout(()=>{secret.hidden=true},reduce?0:350);
    lastFocus&&lastFocus.focus&&lastFocus.focus();
  }
};
const closeSecret=()=>{if(VIEWS.includes(location.hash.slice(1))){history.pushState('',document.title,location.pathname+location.search);route()}};
$('closeSecret').addEventListener('click',closeSecret);
window.addEventListener('hashchange',route);window.addEventListener('popstate',route);
const code=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];let pos=0;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!secret.hidden){closeSecret();return}
  if(e.target.closest&&e.target.closest('input'))return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  pos=k===code[pos]?pos+1:(k===code[0]?1:0);
  if(pos===code.length){pos=0;location.hash='secret'}
});
route();

console.log('%cHello, curious person!','font:bold 16px sans-serif','\nYou found the console. There is a secret blackboard on this site: try ↑ ↑ ↓ ↓ ← → ← → B A, or click the monogram five times fast.');
})();
