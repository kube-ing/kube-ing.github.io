// kevinkurienalex.com: the secret page.
// Opens with the Konami code, five quick clicks on the monogram (handled in js/site.js), or a link.
// Three pages, each with its own address:
//   #secret  welcome page with the hobby cards
//   #films   film stats and every film as a tile (data/films.json, posters from TMDB)
//   #anime   anime stats and every anime as a tile (data/anime.json)
//   #travel  chalk map of the countries I've been to (data/travel.json, edited by hand)
//   #food    restaurant stats, maps and every place ranked on Beli (data/food.json, edited by hand;
//            maps and doodles in js/food-map.js)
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
const count=(arr,fn)=>{const m=new Map();for(const x of arr)for(const k of [].concat(fn(x)||[]))if(k!=null&&k!=='')m.set(k,(m.get(k)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))};
const getJson=async u=>{try{const r=await fetch(u,{cache:'no-cache'});return r.ok?await r.json():null}catch(e){return null}};

const bars=(rows,{fmt=v=>nf(v),hot=null,max=null}={})=>{const m=max??Math.max(1,...rows.map(r=>r[1]));
  return `<ul class="bars">${rows.map(([l,v,label])=>`<li><span class="l" title="${esc(l)}">${esc(l)}</span><span class="tr"><span class="f${hot&&hot(l,v)?' hot':''}" style="width:${v>0?Math.max(2,v/m*100).toFixed(1):0}%"></span></span><span class="v">${label??fmt(v)}</span></li>`).join('')}</ul>`};
const chart=(title,body,why='')=>`<div class="chart"><h4>${esc(title)}</h4>${why?`<p class="why">${esc(why)}</p>`:''}${body}</div>`;
const tile=(v,label)=>`<div class="tile"><b>${v}</b><span>${label}</span></div>`;
const top=rows=>(l,v)=>rows.length&&v===Math.max(...rows.map(r=>r[1]));
const more=body=>`<details class="more"><summary>More stats</summary><div class="charts">${body}</div></details>`;

// A grid of poster tiles with a search box and "Show more".
function tileGrid(root,{items,noun,search,render,listClass='posters big',filter=null,page=PAGE,bare=false}){
  let shown=page;
  root.innerHTML=`<div class="gridbar"${bare?' hidden':''}><input type="search" placeholder="Search ${noun}…" aria-label="Search ${noun}">${filter?`<select aria-label="${esc(filter.label)}"><option value="">${esc(filter.all)}</option>${filter.values.map(v=>`<option>${esc(v)}</option>`).join('')}</select>`:''}<span class="count"></span></div><ul class="${listClass}"></ul><button type="button" class="moreBtn">Show more</button>`;
  const [input,sel,countEl,list,btn]=[root.querySelector('input'),root.querySelector('select'),root.querySelector('.count'),root.querySelector('ul'),root.querySelector('.moreBtn')];
  const draw=()=>{
    const q=input.value.toLowerCase().trim(),f=sel?sel.value:'';
    const rows=items.filter(x=>(!f||filter.get(x)===f)&&(!q||search(x).toLowerCase().includes(q)));
    list.innerHTML=rows.slice(0,shown).map(render).join('')||`<li class="none">No ${noun} match.</li>`;
    countEl.textContent=(q||f)?`${nf(rows.length)} of ${nf(items.length)}`:`${nf(items.length)} ${noun}`;
    btn.hidden=rows.length<=shown;
    btn.textContent=`Show more (${nf(rows.length-shown)} left)`;
  };
  input.addEventListener('input',()=>{shown=page;draw()});
  if(sel)sel.addEventListener('input',()=>{shown=page;draw()});
  btn.addEventListener('click',()=>{shown+=page;draw()});
  draw();
}
const poster=(src,alt)=>`<div class="pimg">${safeUrl(src)?`<img src="${safeUrl(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith('?')">`:`<span aria-hidden="true">?</span>`}</div>`;

/* ---------- films ---------- */
function renderFilms(doc,feeds,overrides){
  const root=$('filmsView');
  const ov=(overrides&&overrides.films)||{};
  const films=((doc&&doc.films)||[]).map((f,i)=>({...f,i})).filter(f=>!f.hidden&&!(ov[`${f.name}|${f.year??''}`]||{}).hide); // hidden via data/film-overrides.json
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
    render:f=>`<li>${poster((f.tmdb&&f.tmdb.poster)||lbPosters.get(`${f.name.toLowerCase()}|${f.year}`),f.name)}<div class="cap">${esc(f.name)}<small>${[f.year?esc(f.year):'',stars(f.rating),f.rewatch?'↻':''].filter(Boolean).join(' · ')}</small></div></li>`});
}

/* ---------- anime ---------- */
function renderAnime(doc){
  const root=$('animeView');
  const all=(doc&&doc.anime)||[];
  if(!all.length){root.innerHTML='<p class="empty">No anime yet. This fills in after the weekly update.</p>';return}
  const seen=all.filter(a=>a.status!=='Plan to Watch'),scored=seen.filter(a=>a.score),ptw=all.length-seen.length;
  const eps=seen.reduce((n,a)=>n+(a.episodes_seen||0),0);
  let html=`<div class="tiles">${tile(nf(seen.length),'anime logged')}${tile(nf(eps),'episodes watched')}${tile(nf(Math.round(eps*24/60/24)),'days of anime (at ~24 min an episode)')}${scored.length?tile(avg(scored.map(a=>a.score)).toFixed(2),'mean score, out of 10'):''}</div><div class="charts">`;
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
    // just the rating and the episode count (I watch every episode, so "13 of 13, completed" says nothing)
    render:a=>{const n=a.episodes_total||a.episodes_seen;return `<li>${poster(a.image,a.title)}<div class="cap">${esc(a.title)}<small>${[a.score?`<span class="stars">${esc(a.score)}</span>/10`:'',n?`${esc(n)} ${n===1?'episode':'episodes'}`:''].filter(Boolean).join(' · ')}</small></div></li>`}});
}

/* ---------- food (Beli) ---------- */
// Beli ranks each category separately, so restaurants and bakeries get their own rankings.
// Places without a score (Beli's padlock: fewer than 10 ratings in that category) are left out for now.
const scoreClass=s=>s>=6.8?'hi':s>=3.5?'mid':'lo';
const FOOD_CATS=[['Restaurant','Restaurants','restaurants'],['Bakery','Bakeries','bakeries'],['Ice Cream & Dessert','Dessert','desserts']];
const TOP_FOOD=20; // tiles shown at first; "Show more" adds 20 at a time
function renderFood(doc,geo){
  const root=$('foodView');
  const places=((doc&&doc.places)||[]).filter(p=>p.score!=null).sort((a,b)=>a.rank-b.rank);
  if(!places.length){root.innerHTML='<p class="empty">No places yet.</p>';return}
  const byCat=Object.fromEntries(FOOD_CATS.map(([c])=>[c,places.filter(p=>(p.category||'Restaurant')===c).sort((a,b)=>b.score-a.score||a.rank-b.rank).map((p,i)=>({...p,pos:i+1}))]));
  const rest=byCat.Restaurant,bak=byCat.Bakery,des=byCat['Ice Cream & Dessert'];
  const cities=count(places,p=>p.city),countries=count(places,p=>p.country);
  const cuis=count(rest,p=>p.cuisines).slice(0,8);
  let html=`<div class="tiles">${tile(nf(places.length),`places ranked (${FOOD_CATS.filter(([c])=>byCat[c].length).map(([c,,n])=>`${nf(byCat[c].length)} ${n}`).join(', ')})`)}${tile(nf(cities.length),'cities')}${tile(nf(countries.length),'countries')}${rest.length?tile(esc(rest[0].name),`favourite restaurant (${esc(rest[0].city)})`):''}${bak.length?tile(esc(bak[0].name),`favourite bakery (${esc(bak[0].city)})`):''}${des.length?tile(esc(des[0].name),`favourite dessert (${esc(des[0].city)})`):''}</div><div id="foodMap" class="foodmap"></div><div class="charts">`;
  if(cuis.length)html+=chart('What I eat',bars(cuis,{hot:top(cuis)}),'restaurant cuisines, a place can have several');
  const cityAvg=count(rest,p=>p.city).map(([c,n])=>[c,avg(rest.filter(p=>p.city===c).map(p=>p.score)),n]).sort((a,b)=>b[1]-a[1]||b[2]-a[2]);
  const best=cityAvg.filter(([,,n])=>n>=3).slice(0,6),everyCity=cityAvg.slice(0,8);
  const scoreRows=rows=>rows.map(([c,v,n])=>[c,v,`${v.toFixed(1)} <small>(${n})</small>`]);
  if(best.length)html+=chart('Best food cities',bars(scoreRows(best),{max:10,hot:top(best)}),'average restaurant score, cities with 3+ restaurants');
  html+='</div>';
  html+=more(chart('Every city, by score',bars(scoreRows(everyCity),{max:10,hot:top(everyCity)}),'average restaurant score, number of restaurants in brackets')+chart('Places per city',bars(cities.slice(0,10),{hot:top(cities.slice(0,10))}))+chart('Countries',bars(countries,{hot:top(countries)})));
  html+=`<h3 class="gh">Ranked, best first</h3><div class="cats" role="group" aria-label="Category">${FOOD_CATS.filter(([c])=>byCat[c].length).map(([c,label],i)=>`<button type="button" data-cat="${esc(c)}" aria-pressed="${i===0}">${esc(label)}</button>`).join('')}</div><div id="foodTiles"></div>`;
  root.innerHTML=html;
  if(window.foodMap)window.foodMap.render($('foodMap'),places,geo);else $('foodMap').hidden=true;
  const show=cat=>{
    const items=byCat[cat];
    root.querySelectorAll('.cats button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.cat===cat));
    tileGrid($('foodTiles'),{items,noun:FOOD_CATS.find(([c])=>c===cat)[2],listClass:'plates',page:TOP_FOOD,bare:true,search:()=>'',
      render:p=>`<li><span class="rk">${window.foodMap?window.foodMap.doodle(p):''}<b>${esc(p.pos)}</b></span><span class="sc ${scoreClass(p.score)}">${esc(p.score.toFixed(1))}</span><div class="pn">${esc(p.name)}</div><small>${[esc(p.city),esc(p.country)].join(', ')}</small>${(p.cuisines&&p.cuisines.length)||p.price?`<small>${[p.price?esc(p.price):'',esc((p.cuisines||[]).join(', '))].filter(Boolean).join(' · ')}</small>`:''}</li>`});
  };
  root.querySelectorAll('.cats button').forEach(b=>b.addEventListener('click',()=>show(b.dataset.cat)));
  show(rest.length?'Restaurant':'Bakery');
}

/* ---------- travel ---------- */
function renderTravel(doc){
  const root=$('travelView');
  const list=(doc&&doc.countries)||[];
  if(!list.length){root.innerHTML='<p class="empty">No countries yet.</p>';return}
  const regions=count(list,c=>c.region||'Elsewhere');
  // passport stamps, in the order I first went; tapping one turns the globe to that country
  const first=c=>{const v=(c.visits||[]).map(x=>x==='born'?'0':x.replace('moved-',''));return v.sort()[0]||'9'};
  const when=v=>window.foodMap?window.foodMap.when(v):v;
  const stamp=c=>`<li><button type="button" class="stamp" data-country="${esc(c.name)}" aria-pressed="false"><b>${esc(c.name)}</b>${(c.visits||[]).length?`<small>${c.visits.map((v,i,l)=>`<span>${esc(when(v))}${i<l.length-1?' ·':''}</span>`).join(' ')}</small>`:''}</button></li>`;
  root.innerHTML=`<div class="tiles">${tile(nf(list.length),'countries visited')}${tile(nf(regions.length),regions.length===1?'continent':'continents')}</div>
    <div class="tm-box"></div>
    <div class="tm-lists">${regions.map(([r])=>`<div><h4>${esc(r)}</h4><ul class="stamps">${list.filter(c=>(c.region||'Elsewhere')===r).sort((a,b)=>first(a)<first(b)?-1:first(a)>first(b)?1:a.name.localeCompare(b.name)).map(stamp).join('')}</ul></div>`).join('')}</div>`;
  const box=root.querySelector('.tm-box');
  if(!window.foodMap){box.hidden=true;return}
  window.foodMap.travelMap(box,list.map(c=>c.name),list).then(globe=>{
    const stamps=[...root.querySelectorAll('.stamp')],clear=()=>stamps.forEach(s=>s.setAttribute('aria-pressed','false'));
    stamps.forEach(s=>s.addEventListener('click',()=>{
      const on=s.getAttribute('aria-pressed')!=='true';clear();s.setAttribute('aria-pressed',on);
      globe.choose(on?s.dataset.country:null);
      if(on)box.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
    }));
    // the tour and the year slider take over the globe, so let go of the stamp
    box.querySelector('.tg-tour')?.addEventListener('click',clear);
    box.querySelector('.tg-years input')?.addEventListener('input',()=>{if(stamps.some(s=>s.getAttribute('aria-pressed')==='true')){clear()}});
  }).catch(()=>{box.innerHTML='<p class="empty">The map couldn\'t load right now.</p>'});
}

let loaded=false;
const loadData=async()=>{
  if(loaded)return;loaded=true;
  const [films,anime,feeds,food,foodGeo,filmOv,travel]=await Promise.all([getJson('data/films.json'),getJson('data/anime.json'),getJson('data/feeds.json'),getJson('data/food.json'),getJson('data/food-geo.json'),getJson('data/film-overrides.json'),getJson('data/travel.json')]);
  renderFilms(films,feeds,filmOv);renderAnime(anime);renderFood(food,foodGeo);renderTravel(travel);
};

/* ---------- opening, closing and switching pages ---------- */
const secret=$('secret');let lastFocus=null;
const VIEWS=['secret','films','anime','food','travel'];
const route=()=>{
  const view=location.hash.slice(1);
  const open=VIEWS.includes(view);
  if(open){
    if(secret.hidden){
      loadData();lastFocus=document.activeElement;secret.hidden=false;
      requestAnimationFrame(()=>secret.classList.add('on'));document.body.style.overflow='hidden';
      if(view==='secret')toast('You found the secret page.');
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

console.log('%cHello, curious person!','font:bold 16px sans-serif','\nYou found the console. There is a secret page on this site: try ↑ ↑ ↓ ↓ ← → ← → B A, or click the monogram five times fast.');
})();
