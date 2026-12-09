// kevinkurienalex.com: maps and doodles for the Food tab on the secret blackboard.
//   window.foodMap.render(root, places, geo): the Food tab's globe. Countries where I've eaten are red;
//     clicking one opens a little guide to it: my places there, best first, and a street map of them.
//   window.foodMap.doodle(place): a small chalk drawing for a tile, picked from the cuisine.
//   window.foodMap.travelMap(box, countryNames): the same globe for the Travel tab, with flight lines from home.
// the map quietly says so and the rest of the tab still works.
(()=>{
const LIB={
  d3array:'https://cdn.jsdelivr.net/npm/d3-array@3.2.4/dist/d3-array.min.js',
  d3geo:'https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/dist/d3-geo.min.js',
  countries:'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json',
  leafletJs:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js',
  leafletCss:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css',
  // OpenStreetMap's own tiles (no key needed); css/site.css darkens them to match the blackboard.
  tiles:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const loaded={};
const loadScript=src=>loaded[src]||(loaded[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Could not load '+src));document.head.appendChild(s)}));
const loadCss=href=>loaded[href]||(loaded[href]=new Promise(ok=>{const l=document.createElement('link');l.rel='stylesheet';l.href=href;l.onload=ok;l.onerror=ok;document.head.appendChild(l)}));
let countriesPromise=null;
const loadCountries=()=>countriesPromise||(countriesPromise=fetch(LIB.countries).then(r=>{if(!r.ok)throw new Error('map data '+r.status);return r.json()}).then(t=>topoToGeo(t,t.objects.countries).features));

// Minimal TopoJSON to GeoJSON (world-atlas country outlines), so no extra library is needed.
function topoToGeo(topo,obj){
  const t=topo.transform,arcs=topo.arcs.map(a=>{let x=0,y=0;return a.map(p=>t?(x+=p[0],y+=p[1],[x*t.scale[0]+t.translate[0],y*t.scale[1]+t.translate[1]]):p)});
  const arc=i=>i<0?arcs[~i].slice().reverse():arcs[i];
  const ring=ids=>{const pts=[];ids.forEach((i,k)=>{const a=arc(i);pts.push(...(k?a.slice(1):a))});return pts};
  const geom=g=>g.type==='GeometryCollection'?g.geometries.flatMap(geom):g.type==='Polygon'?[{type:'Polygon',coordinates:g.arcs.map(ring),properties:g.properties}]:g.type==='MultiPolygon'?[{type:'MultiPolygon',coordinates:g.arcs.map(p=>p.map(ring)),properties:g.properties}]:[];
  return {type:'FeatureCollection',features:geom(obj).map(({properties,...g})=>({type:'Feature',properties:properties||{},geometry:g}))};
}

/* ---------------- the globe (Food and Travel) ---------------- */
// A chalk globe drawn on a canvas so spinning stays smooth. It turns slowly on its own; drag to
// spin it; hover or tap a country for its name. Arrow keys spin it too.
const ALIASES={'czech republic':'czechia','uae':'united arab emirates','uk':'united kingdom','great britain':'united kingdom','england':'united kingdom','scotland':'united kingdom','wales':'united kingdom','usa':'united states of america','united states':'united states of america','us':'united states of america'};
const norm=n=>{const k=String(n||'').toLowerCase().trim();return ALIASES[k]||k};
const HOME=[-1.8904,52.4862];   // Birmingham
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
async function loadGlobe(){await loadScript(LIB.d3array);await loadScript(LIB.d3geo);return loadCountries()}

// opts: names (countries to colour red), weight (name -> number, deeper red = more),
// lines (draw flight lines from home), label(feature, isHit) for the hover text,
// onPick(name) when a red country is clicked, hint, aria.
function makeGlobe(box,features,opts){
  const d3=window.d3,hits=new Set(opts.names.map(norm)),isHit=f=>hits.has(norm(f.properties.name));
  const red=features.filter(isHit);
  const maxW=Math.max(1,...Object.values(opts.weight||{}));
  const wt=f=>{const w=opts.weight&&opts.weight[norm(f.properties.name)];return w?.5+.42*Math.sqrt(w/maxW):.88};
  const targets=opts.lines?red.filter(f=>norm(f.properties.name)!=='united kingdom').map(f=>d3.geoCentroid(f)):[];
  box.innerHTML=`<canvas class="tg" role="img"></canvas><p class="tg-name" aria-live="polite"></p><p class="tg-hint">${esc(opts.hint||'drag to spin')}</p>`;
  const cv=box.querySelector('canvas'),ctx=cv.getContext('2d'),label=box.querySelector('.tg-name');
  cv.setAttribute('aria-label',opts.aria||'Globe');
  const sphere={type:'Sphere'},grat=d3.geoGraticule10();
  let rot=(opts.start||[-30,-28]).concat(0),W=0,R=0,dpr=1,hover=null,chosen=null,dragging=null,auto=!reduceMotion(),idleAt=0,anim=null;
  const proj=d3.geoOrthographic().clipAngle(90).precision(.4);
  const size=()=>{W=Math.min(box.clientWidth||560,560);dpr=Math.min(2,window.devicePixelRatio||1);cv.width=W*dpr;cv.height=W*dpr;cv.style.width=cv.style.height=W+'px';R=W/2-6;proj.translate([W/2,W/2]).scale(R)};
  const draw=()=>{
    proj.rotate(rot);const path=d3.geoPath(proj,ctx);
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,W);
    const g=ctx.createRadialGradient(W*.4,W*.35,R*.1,W/2,W/2,R);g.addColorStop(0,'#262626');g.addColorStop(1,'#111');
    ctx.beginPath();path(sphere);ctx.fillStyle=g;ctx.fill();
    ctx.beginPath();path(grat);ctx.strokeStyle='rgba(244,242,238,.07)';ctx.lineWidth=.8;ctx.stroke();
    ctx.beginPath();for(const f of features)if(!isHit(f))path(f);
    ctx.fillStyle='rgba(244,242,238,.05)';ctx.fill();ctx.strokeStyle='rgba(244,242,238,.42)';ctx.lineWidth=.6;ctx.stroke();
    for(const f of red){ctx.beginPath();path(f);ctx.fillStyle=f===hover||f===chosen?'#ff4a3d':`rgba(227,36,27,${wt(f).toFixed(2)})`;ctx.fill();ctx.strokeStyle=f===chosen?'#f4f2ee':'#ff8a80';ctx.lineWidth=f===chosen?1.6:.9;ctx.stroke()}
    if(hover&&!isHit(hover)){ctx.beginPath();path(hover);ctx.fillStyle='rgba(244,242,238,.16)';ctx.fill()}
    if(targets.length){
      ctx.setLineDash([2,6]);ctx.lineCap='round';ctx.strokeStyle='rgba(244,242,238,.8)';ctx.lineWidth=1.5;
      for(const t of targets){ctx.beginPath();path({type:'LineString',coordinates:[HOME,t]});ctx.stroke()}
      ctx.setLineDash([]);
      if(d3.geoDistance(HOME,[-rot[0],-rot[1]])<Math.PI/2){const [x,y]=proj(HOME);ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fillStyle='#f4f2ee';ctx.fill();
        ctx.font='22px "Nothing You Could Do",cursive';ctx.textAlign='right';ctx.fillText('home',x-8,y-8)}
    }
    ctx.beginPath();path(sphere);ctx.strokeStyle='#f4f2ee';ctx.lineWidth=2;ctx.stroke();
  };
  const at=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
  const pick=xy=>{const ll=proj.invert(xy);if(!ll||d3.geoDistance(ll,[-rot[0],-rot[1]])>Math.PI/2)return null;return features.find(f=>d3.geoContains(f,ll))||null};
  const show=f=>{hover=f;label.textContent=f?opts.label(f,isHit(f)):(chosen?opts.label(chosen,true):'')};
  cv.addEventListener('pointerdown',e=>{dragging={xy:at(e),rot:rot.slice(),t:performance.now(),moved:false};anim=null;auto=false;cv.setPointerCapture(e.pointerId);show(pick(at(e)));draw()});
  cv.addEventListener('pointermove',e=>{
    if(dragging){const [x,y]=at(e),k=90/R;if(Math.hypot(x-dragging.xy[0],y-dragging.xy[1])>5)dragging.moved=true;
      rot=[dragging.rot[0]+(x-dragging.xy[0])*k,Math.max(-80,Math.min(80,dragging.rot[1]-(y-dragging.xy[1])*k)),0];draw();return}
    const f=pick(at(e));if(f!==hover){show(f);draw();cv.style.cursor=f&&isHit(f)&&opts.onPick?'pointer':''}
  });
  const end=e=>{
    const d=dragging;dragging=null;idleAt=performance.now();auto=!reduceMotion()&&!chosen;
    if(d&&!d.moved&&e.type==='pointerup'&&opts.onPick){const f=pick(at(e));if(f&&isHit(f))opts.onPick(f.properties.name)}
  };
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
  cv.addEventListener('pointerleave',()=>{if(!dragging){show(null);draw()}});
  cv.tabIndex=0;cv.addEventListener('keydown',e=>{const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,8],ArrowDown:[0,-8]}[e.key];if(!d)return;e.preventDefault();auto=false;anim=null;rot=[rot[0]+d[0],Math.max(-80,Math.min(80,rot[1]+d[1])),0];draw()});
  let last=performance.now();
  const tick=t=>{
    const dt=Math.min(64,t-last);last=t;
    const visible=box.isConnected&&!box.closest('[hidden]');
    if(anim&&visible){const k=Math.min(1,(t-anim.t0)/anim.ms),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
      rot=[anim.from[0]+(anim.to[0]-anim.from[0])*e,anim.from[1]+(anim.to[1]-anim.from[1])*e,0];draw();if(k>=1)anim=null}
    else if(auto&&!dragging&&!hover&&t-idleAt>1500&&visible){rot[0]+=dt*.006;draw()}
    requestAnimationFrame(tick);
  };
  size();draw();requestAnimationFrame(tick);
  let rt;new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(()=>{size();draw()},120)}).observe(box);
  if(document.fonts)document.fonts.ready.then(draw);
  return {
    // turn the globe to face a country and outline it (null to let go and resume spinning)
    choose(name){
      chosen=name?features.find(f=>norm(f.properties.name)===norm(name))||null:null;
      auto=!reduceMotion()&&!chosen;idleAt=performance.now();
      if(chosen){const c=d3.geoCentroid(chosen);let to=[-c[0],Math.max(-60,Math.min(60,-c[1]))];
        while(to[0]-rot[0]>180)to[0]-=360;while(rot[0]-to[0]>180)to[0]+=360;
        if(reduceMotion()){rot=[...to,0];draw()}else anim={from:rot.slice(),to,t0:performance.now(),ms:800}}
      show(null);draw();
    },
    missing:()=>opts.names.filter(n=>!features.some(f=>norm(f.properties.name)===norm(n))),
  };
}

/* ---------------- Food: globe + country guide ---------------- */
const byScore=(a,b)=>b.score-a.score||a.rank-b.rank;
const scoreCls=s=>s>=9?'hi':s>=7.5?'mid':'lo';
let street=null,pins=new Map();
const PIN={'Bakery':'#f4f2ee','Ice Cream & Dessert':'#f5c542'},KIND={'Bakery':'Bakery','Ice Cream & Dessert':'Dessert'};
// One Leaflet map, made the first time a guide opens. Every place gets a pin once; opening a
// country or city just moves the view.
async function streetMap(el,places,geo){
  await loadCss(LIB.leafletCss);await loadScript(LIB.leafletJs);
  const L=window.L;
  if(!street){
    street=L.map(el,{scrollWheelZoom:false,zoomControl:true,attributionControl:true});
    L.tileLayer(LIB.tiles,{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(street);
    for(const p of places){
      const g=geo.places&&geo.places[`${p.name}|${p.city}`];if(!g||g.lat==null)continue;
      // approximate pins (only the neighbourhood is known) are hollow and dashed
      const m=L.circleMarker([g.lat,g.lon],{radius:7,weight:2,color:'#f4f2ee',dashArray:g.approx?'3 3':null,fillColor:PIN[p.category]||'#e3241b',fillOpacity:g.approx?.15:.95})
        .bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.score.toFixed(1))} · ${esc(KIND[p.category]||'Restaurant')}${p.cuisines&&p.cuisines.length?' · '+esc(p.cuisines.join(', ')):''}${g.approx?'<br><i>Rough location: somewhere in this area</i>':''}`)
        .addTo(street);
      pins.set(`${p.name}|${p.city}`,{m,g});
    }
  }
  street.invalidateSize();
  return street;
}

function render(root,places,geo){
  geo=geo||{cities:{},places:{}};
  if(!places.length){root.hidden=true;return}
  const countries=[...new Set(places.map(p=>p.country))].map(name=>({name,list:places.filter(p=>p.country===name)})).sort((a,b)=>b.list.length-a.list.length);
  root.innerHTML=`<div class="tm-box fm-globe"></div>
    <div class="fg-jump" role="group" aria-label="Pick a country">${countries.map(c=>`<button type="button" data-country="${esc(c.name)}">${esc(c.name)} <b>${c.list.length}</b></button>`).join('')}</div>
    <section class="fg" hidden aria-label="Food guide">
      <div class="fg-head"><h3 class="fg-title"></h3><span class="fg-sub"></span><button type="button" class="fg-close">Close</button></div>
      <div class="fg-cities" role="group" aria-label="Pick a city"></div>
      <div class="fg-body"><div class="fg-list"></div><div class="sm"><div class="sm-map"></div><p class="sm-note"></p></div></div>
    </section>`;
  const guide=root.querySelector('.fg'),jump=root.querySelector('.fg-jump');
  let globe=null;
  const open=(country,city)=>{
    const c=countries.find(k=>norm(k.name)===norm(country));if(!c)return;
    const cities=[...new Set(c.list.map(p=>p.city))].map(n=>({n,k:c.list.filter(p=>p.city===n).length})).sort((a,b)=>b.k-a.k);
    city=city===undefined?(cities.length>1?cities[0].n:null):city;
    const list=c.list.filter(p=>!city||p.city===city);
    jump.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.country===c.name));
    guide.hidden=false;
    guide.querySelector('.fg-title').textContent=city||c.name;
    guide.querySelector('.fg-sub').textContent=city?`${c.name} · ${list.length} ${list.length===1?'place':'places'}`:`${c.list.length} ${c.list.length===1?'place':'places'}${cities.length>1?` in ${cities.length} cities`:''}`;
    guide.querySelector('.fg-cities').innerHTML=cities.length>1?[`<button type="button" data-city="" aria-pressed="${!city}">All of ${esc(c.name)} <b>${c.list.length}</b></button>`,...cities.map(x=>`<button type="button" data-city="${esc(x.n)}" aria-pressed="${x.n===city}">${esc(x.n)} <b>${x.k}</b></button>`)].join(''):'';
    guide.querySelectorAll('.fg-cities button').forEach(b=>b.addEventListener('click',()=>open(c.name,b.dataset.city||null)));
    const item=p=>{const g=geo.places&&geo.places[`${p.name}|${p.city}`];
      return `<li><button type="button" data-key="${esc(`${p.name}|${p.city}`)}"><span class="fg-sc ${scoreCls(p.score)}">${esc(p.score.toFixed(1))}</span><span class="fg-pn">${esc(p.name)}</span><small>${[!city&&cities.length>1?esc(p.city):'',p.area?esc(p.area):'',esc((p.cuisines||[]).join(', ')),p.price?esc(p.price):''].filter(Boolean).join(' · ')}${g&&g.approx?' · <i>rough pin</i>':''}</small></button></li>`};
    const of=c=>list.filter(p=>(p.category||'Restaurant')===c).sort(byScore);
    guide.querySelector('.fg-list').innerHTML=[['Restaurant','Where to eat'],['Bakery','Bakeries'],['Ice Cream & Dessert','Something sweet']].map(([c,h])=>{const l=of(c);return l.length?`<h4>${h}</h4><ol>${l.map(item).join('')}</ol>`:''}).join('');
    if(globe)globe.choose(c.name);
    const el=guide.querySelector('.sm-map'),note=guide.querySelector('.sm-note');
    streetMap(el,places,geo).then(map=>{
      const here=list.map(p=>pins.get(`${p.name}|${p.city}`)).filter(Boolean);
      if(here.length>1)map.fitBounds(here.map(x=>[x.g.lat,x.g.lon]),{padding:[30,30],maxZoom:15});
      else if(here.length===1)map.setView([here[0].g.lat,here[0].g.lon],14);
      else{const ll=geo.cities&&geo.cities[`${city||cities[0].n}, ${c.name}`];if(ll)map.setView(ll,12)}
      const missing=list.length-here.length,rough=here.filter(x=>x.g.approx).length;
      note.textContent=!pins.size?'Pins appear after the next weekly update.':['Red: restaurants. White: bakeries. Yellow: dessert.',rough?'Hollow pins are rough locations.':'',missing>0?`${missing} not on the map.`:''].filter(Boolean).join(' ');
      guide.querySelectorAll('.fg-list button').forEach(b=>b.addEventListener('click',()=>{const x=pins.get(b.dataset.key);if(x){map.setView([x.g.lat,x.g.lon],Math.max(map.getZoom(),15));x.m.openPopup()}}));
    }).catch(()=>{el.innerHTML='<p class="empty">The street map couldn\'t load. Try again later.</p>'});
  };
  const scrollTo=el=>el.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'nearest'});
  jump.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{open(b.dataset.country);scrollTo(guide)}));
  guide.querySelector('.fg-close').addEventListener('click',()=>{guide.hidden=true;jump.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));if(globe)globe.choose(null)});
  const box=root.querySelector('.fm-globe'),weight={};
  for(const c of countries)weight[norm(c.name)]=c.list.length;
  loadGlobe().then(features=>{
    globe=makeGlobe(box,features,{names:countries.map(c=>c.name),weight,start:[-10,-42],
      hint:'drag to spin · tap a red country',aria:`Globe showing the ${countries.length} countries where I've eaten. Use the country buttons below to open each one.`,
      label:(f,hit)=>{if(!hit)return f.properties.name;const c=countries.find(k=>norm(k.name)===norm(f.properties.name));return `${f.properties.name} · ${c.list.length} ${c.list.length===1?'place':'places'}`},
      onPick:name=>{open(name);scrollTo(guide)}});
  }).catch(()=>{box.innerHTML='<p class="empty">The globe couldn\'t load right now. The buttons below still work.</p>'});
}

/* ---------------- Travel ---------------- */
async function travelMap(box,names){
  const features=await loadGlobe();
  return makeGlobe(box,features,{names,lines:true,aria:`Globe showing the ${names.length} countries I've been to, with flight lines from home`,
    label:(f,hit)=>f.properties.name+(hit?' ✓':'')}).missing();
}

/* ---------------- doodles ---------------- */
// Simple chalk line drawings, 40x40. The first matching rule wins.
const D={
  bowl:'<path d="M5 19h30c0 9-7 15-15 15S5 28 5 19z"/><path d="M14 34h12"/><path d="M22 18 35 5M26 18 38 8"/><path d="M12 15q3-4 0-8M18 15q3-4 0-8"/>',
  croissant:'<path d="M4 26q4-14 16-15 12 1 16 15-6-3-9-2-3-8-7-8-4 0-7 8-3-1-9 2z"/><path d="M13 16l3 9M20 13v12M27 16l-3 9"/>',
  cone:'<path d="M12 17l8 20 8-20"/><path d="M14 22l10 6M16 28l7-4"/><path d="M10 17q0-11 10-11t10 11z"/><path d="M17 9q2-2 4 0"/>',
  cake:'<path d="M9 21h22l-3 14H12z"/><path d="M8 21q0-9 12-9t12 9"/><path d="M20 12V7"/><circle cx="20" cy="5" r="2"/>',
  burger:'<path d="M6 17q0-10 14-10t14 10z"/><path d="M5 21h30"/><path d="M6 25q3 2 6 0t6 0 6 0 6 0 5 0"/><path d="M7 29h26q0 5-5 5H12q-5 0-5-5z"/>',
  chicken:'<path d="M22 6c8 0 12 7 9 13s-9 7-13 6l-6 6"/><path d="M22 6c-7 1-10 8-6 14"/><path d="M12 31l-4 1 1 3 3-1M12 31l-1 4 3 1 1-3"/>',
  cup:'<path d="M7 15h22v9q0 9-11 9T7 24z"/><path d="M29 18h3q4 0 4 4t-4 4h-4"/><path d="M5 36h28"/><path d="M14 11q2-3 0-6M20 11q2-3 0-6"/>',
  pizza:'<path d="M6 8q14-5 28 0L20 36z"/><path d="M8 13q12-4 24 0"/><circle cx="17" cy="18" r="2"/><circle cx="24" cy="21" r="2"/><circle cx="20" cy="27" r="1.6"/>',
  sushi:'<ellipse cx="20" cy="15" rx="13" ry="5"/><path d="M7 15v11q0 5 13 5t13-5V15"/><ellipse cx="20" cy="15" rx="6" ry="2.4"/>',
  curry:'<path d="M5 20h30q-1 13-15 13T5 20z"/><path d="M3 20h34"/><path d="M11 16q2-4 0-8M19 16q2-4 0-8M27 16q2-4 0-8"/>',
  fish:'<path d="M5 20q9-11 22-4l7-5v18l-7-5Q14 31 5 20z"/><circle cx="12" cy="18" r="1.4"/><path d="M18 15q3 5 0 10"/>',
  sandwich:'<path d="M5 15 20 7l15 8-15 8z"/><path d="M5 15v4l15 8 15-8v-4"/><path d="M5 22v4l15 8 15-8v-4"/>',
  cutlery:'<path d="M12 5v12q0 4 3 5v13M9 5v9M15 5v9"/><path d="M28 5q-5 4-5 12h5v18"/>',
};
const RULES=[
  [/ramen|noodle|pho|vietnamese|dumpling/,'bowl'],
  [/sushi|poke/,'sushi'],
  [/pizza|italian/,'pizza'],
  [/burger|american|fast food|hot dog|barbecue/,'burger'],
  [/fried chicken|chicken/,'chicken'],
  [/seafood|fish/,'fish'],
  [/indian|keralan|nepalese|pakistani|thai|ethiopian|curry|lebanese|yemeni|georgian|korean|asian/,'curry'],
  [/sandwich|bagel|deli|empanada|kebab|falafel/,'sandwich'],
  [/dessert|cake|gelato|ice cream|chocolate|waffle/,'cake'],
  [/bakery|pastry|croissant|bread/,'croissant'],
  [/coffee|caf|breakfast|brunch|tea/,'cup'],
  [/japanese/,'bowl'],
];
function doodle(p){
  const text=(p.category==='Ice Cream & Dessert'?'dessert ':'')+[...(p.cuisines||[]),p.category==='Bakery'?'bakery':''].join(' ').toLowerCase();
  if(p.category==='Ice Cream & Dessert')return `<svg class="doodle" viewBox="0 0 40 40" aria-hidden="true">${D[/ice cream|gelato|waffle/.test(text)?'cone':/bakery|pastry/.test(text)?'croissant':'cake']}</svg>`;
  const key=(RULES.find(([re])=>re.test(text))||[0,'cutlery'])[1];
  return `<svg class="doodle" viewBox="0 0 40 40" aria-hidden="true">${D[key]}</svg>`;
}

window.foodMap={render,doodle,travelMap};
})();
