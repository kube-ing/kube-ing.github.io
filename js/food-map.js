// kevinkurienalex.com: maps and doodles for the Food tab on the secret blackboard.
//   window.foodMap.render(root, places, geo): two chalk maps (UK cities; other countries, which
//     zoom in when clicked), plus a dark street map with a pin per place for any city you click.
//   window.foodMap.doodle(place): a small chalk drawing for a tile, picked from the cuisine.
// Libraries and map data load from CDNs only when the Food tab is opened. If they fail,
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

/* ---------------- chalk maps ---------------- */
// Two chalk maps side by side:
//   UK: every city as its own dot.
//   Everywhere else: one dot per country. Hovering a country lights it up; clicking zooms
//   into it and shows its cities. Clicking a city (on either map) opens the street map.
const HOME='United Kingdom';
function cityStats(places,geo){
  const m=new Map();
  for(const p of places){
    const k=`${p.city}, ${p.country}`,c=geo.cities&&geo.cities[k];
    if(!c)continue;
    if(!m.has(k))m.set(k,{key:k,city:p.city,country:p.country,ll:c,n:0});
    m.get(k).n++;
  }
  return [...m.values()].sort((a,b)=>b.n-a.n);
}
const sameName=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const CHALK_FILTER='<defs><filter id="chalkF" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/></filter></defs>';
// Fit a projection to some points, but never closer in than minKm across.
function fitTo(d3,W,H,pts,pad,minKm){
  const lon=pts.map(p=>p[0]),lat=pts.map(p=>p[1]);
  const cx=(Math.min(...lon)+Math.max(...lon))/2,cy=(Math.min(...lat)+Math.max(...lat))/2;
  const dLat=minKm/111/2,dLon=minKm/(111*Math.cos(cy*Math.PI/180))/2;
  const box=[...pts,[cx-dLon,cy-dLat],[cx+dLon,cy+dLat]];
  return d3.geoMercator().fitExtent([[pad[0],pad[1]],[W-pad[0],H-pad[1]]],{type:'MultiPoint',coordinates:box}).clipExtent([[0,0],[W,H]]);
}
// Dots for cities, grouped if they'd touch, with labels placed so they don't collide.
function cityDots(cities,proj,W,H,small){
  const r=n=>4+Math.sqrt(n)*(small?2.4:3.2),gap=small?4:6;
  const base=cities.map(c=>{const [x,y]=proj([c.ll[1],c.ll[0]]);return {c,x,y,r:r(c.n)}});
  const parent=base.map((_,i)=>i),root=i=>parent[i]===i?i:(parent[i]=root(parent[i]));
  for(let a=0;a<base.length;a++)for(let b=a+1;b<base.length;b++){const A=base[a],B=base[b];if(Math.hypot(A.x-B.x,A.y-B.y)<A.r+B.r+gap)parent[root(a)]=root(b)}
  const groups=new Map();base.forEach((p,i)=>{const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p)});
  const pts=[...groups.values()].map(ms=>{ms.sort((a,b)=>b.c.n-a.c.n);const n=ms.reduce((t,m)=>t+m.c.n,0);
    return {x:ms[0].x,y:ms[0].y,n,r:r(n),name:ms[0].c.city,extra:ms.length-1,keys:ms.map(m=>m.c.key).join('|'),who:ms.map(m=>`${m.c.city} ${m.c.n}`).join(', ')}}).sort((a,b)=>b.n-a.n);
  return dotsSvg(pts,W,H,small,'city');
}
function dotsSvg(pts,W,H,small,kind){
  const max=pts.length?pts[0].n:0,fs=small?15:19,boxes=pts.map(p=>[p.x-p.r,p.y-p.r,p.x+p.r,p.y+p.r]),labels=[];
  const hit=b=>b[0]<4||b[2]>W-4||b[1]<4||b[3]>H-4||boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
  const inside=p=>p.r>=12;
  for(const p of pts){
    const text=p.name+(p.extra?` +${p.extra}`:'')+(inside(p)?'':` ${p.n}`),w=text.length*fs*.46,h=fs;
    for(const [x,y,a] of [[p.x+p.r+6,p.y+h*.33,'start'],[p.x-p.r-6,p.y+h*.33,'end'],[p.x,p.y+p.r+h,'middle'],[p.x,p.y-p.r-6,'middle']]){
      const x0=a==='start'?x:a==='end'?x-w:x-w/2,b=[x0,y-h,x0+w,y+3];
      if(!hit(b)){boxes.push(b);labels.push({p,x,y,a});break}
    }
  }
  return pts.map(p=>`<g class="cm-city${p.n===max?' hot':''}" tabindex="0" role="button" ${kind==='country'?`data-country="${esc(p.name)}"`:`data-key="${esc(p.keys)}" data-label="${esc(p.name+(p.extra?` and ${p.extra} nearby`:''))}"`} aria-label="${esc(p.who)} places. ${kind==='country'?'Zoom in':'Show on the street map'}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" filter="url(#chalkF)"/>${inside(p)?`<text x="${p.x.toFixed(1)}" y="${(p.y+p.r*.36).toFixed(1)}" text-anchor="middle" class="cm-num" style="font-size:${Math.round(p.r*1.05)}px">${p.n}</text>`:''}<title>${esc(p.who)}</title></g>`).join('')
   +labels.map(l=>`<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" text-anchor="${l.a}" class="cm-lbl" style="font-size:${fs}px">${esc(l.p.name)}${l.p.extra?`<tspan class="more"> +${l.p.extra}</tspan>`:''}${inside(l.p)?'':` <tspan>${l.p.n}</tspan>`}</text>`).join('');
}
function sizeSvg(box,svg,ratio,maxH){
  const W=box.clientWidth,H=Math.round(Math.max(260,Math.min(maxH,W*ratio)));
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.height=H+'px';
  return [W,H];
}
async function drawChalk(ukBox,worldBox,cities,onPick){
  await loadScript(LIB.d3array);await loadScript(LIB.d3geo);
  const features=await loadCountries();
  const d3=window.d3;
  const feat=name=>features.find(f=>sameName(f.properties.name,name));
  const uk=cities.filter(c=>c.country===HOME),rest=cities.filter(c=>c.country!==HOME);
  const countries=[...new Set(rest.map(c=>c.country))].map(name=>{const cs=rest.filter(c=>c.country===name);return {name,cities:cs,n:cs.reduce((t,c)=>t+c.n,0),f:feat(name)}}).sort((a,b)=>b.n-a.n);
  let zoomed=null;

  // UK map
  const ukSvg=ukBox.querySelector('svg');
  const drawUK=()=>{
    if(!uk.length){ukBox.closest('.cm-panel').hidden=true;return}
    const [W,H]=sizeSvg(ukBox,ukSvg,1.05,520),small=W<420;
    const proj=fitTo(d3,W,H,uk.map(c=>[c.ll[1],c.ll[0]]),[W*.16,H*.14],420),path=d3.geoPath(proj);
    ukSvg.innerHTML=CHALK_FILTER+features.map(f=>`<path d="${path(f)||''}" class="cm-land${sameName(f.properties.name,HOME)?' home':''}" filter="url(#chalkF)"/>`).join('')+cityDots(uk,proj,W,H,small);
  };

  // Rest of the world: countries, or one country's cities when zoomed in
  const wSvg=worldBox.querySelector('svg'),back=worldBox.closest('.cm-panel').querySelector('.cm-back'),wTitle=worldBox.closest('.cm-panel').querySelector('.cm-title');
  const near=countries.filter(c=>c.cities.some(x=>Math.abs(x.ll[1])<45&&x.ll[0]>30)),far=countries.filter(c=>!near.includes(c));
  const drawWorld=()=>{
    if(!countries.length){worldBox.closest('.cm-panel').hidden=true;return}
    const [W,H]=sizeSvg(worldBox,wSvg,.78,520),small=W<420;
    back.hidden=!zoomed;wTitle.textContent=zoomed?zoomed.name:'Everywhere else';
    if(zoomed){
      const proj=fitTo(d3,W,H,zoomed.cities.map(c=>[c.ll[1],c.ll[0]]),[W*.16,H*.16],220),path=d3.geoPath(proj);
      wSvg.innerHTML=CHALK_FILTER+features.map(f=>{const me=f===zoomed.f;return `<path d="${path(f)||''}" class="cm-land${me?' on':''}" filter="url(#chalkF)"/>`}).join('')+cityDots(zoomed.cities,proj,W,H,small);
      return;
    }
    const pts=(near.length?near:countries).flatMap(c=>c.cities.map(x=>[x.ll[1],x.ll[0]]));
    const proj=fitTo(d3,W,H,pts,[W*.1,H*.12],600),path=d3.geoPath(proj);
    const dots=near.map(c=>{const [x,y]=c.f?path.centroid(c.f):proj([avg(c.cities.map(k=>k.ll[1])),avg(c.cities.map(k=>k.ll[0]))]);
      // a country whose middle is off-screen (or far from its cities) gets its dot at its cities instead
      const [cx,cy]=proj([avg(c.cities.map(k=>k.ll[1])),avg(c.cities.map(k=>k.ll[0]))]);
      const ok=x>0&&x<W&&y>0&&y<H&&Math.hypot(x-cx,y-cy)<Math.min(W,H)*.25;
      return {x:ok?x:cx,y:ok?y:cy,n:c.n,r:4+Math.sqrt(c.n)*(small?2.4:3.2),name:c.name,extra:0,who:`${c.name}: ${c.n}`}}).sort((a,b)=>b.n-a.n);
    wSvg.innerHTML=CHALK_FILTER+features.map(f=>{const c=near.find(k=>k.f===f);
      return `<path d="${path(f)||''}" class="cm-land${c?' has':''}${sameName(f.properties.name,HOME)?' muted':''}" ${c?`data-country="${esc(c.name)}"`:''} filter="url(#chalkF)"/>`}).join('')
      +dotsSvg(dots,W,H,small,'country')
      +far.map((c,i)=>`<g class="cm-far" tabindex="0" role="button" data-country="${esc(c.name)}" aria-label="${esc(c.name)}: ${c.n} places, far away. Zoom in" transform="translate(${W-150},${H-24-i*44})"><text x="0" y="-8" class="cm-lbl" style="font-size:${small?15:19}px">${esc(c.name)} <tspan>${c.n}</tspan></text><path d="M0,0 H110 M103,-6 L111,0 L103,6" class="cm-arrow"/></g>`).join('');
  };
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const light=(name,on)=>wSvg.querySelectorAll(`path[data-country="${CSS.escape(name)}"]`).forEach(p=>p.classList.toggle('lit',on));

  drawUK();drawWorld();
  let t;new ResizeObserver(()=>{clearTimeout(t);t=setTimeout(()=>{drawUK();drawWorld()},150)}).observe(worldBox.closest('.cm-wrap'));
  const act=e=>{
    const g=e.target.closest('[data-key],[data-country]');if(!g)return;
    if(g.dataset.key)return onPick(g.dataset.key,g.dataset.label);
    zoomed=countries.find(c=>c.name===g.dataset.country)||null;drawWorld();
    const first=wSvg.querySelector('.cm-city');if(first&&e.type==='keydown')first.focus();
  };
  for(const svg of [ukSvg,wSvg]){
    svg.addEventListener('click',act);
    svg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();act(e)}});
  }
  // hovering or focusing a country's dot or shape lights the whole country up
  const hover=on=>e=>{if(zoomed)return;const g=e.target.closest('[data-country]');if(g)light(g.dataset.country,on)};
  wSvg.addEventListener('mouseover',hover(true));wSvg.addEventListener('mouseout',hover(false));
  wSvg.addEventListener('focusin',hover(true));wSvg.addEventListener('focusout',hover(false));
  back.addEventListener('click',()=>{zoomed=null;drawWorld()});
}

/* ---------------- street map ---------------- */
let street=null;
async function openStreet(panel,places,geo,cityKey,label){
  // cityKey: one or more "City, Country" keys joined with |, or null for everything
  const keys=cityKey?new Set(cityKey.split('|')):null,inKeys=p=>!keys||keys.has(`${p.city}, ${p.country}`);
  panel.hidden=false;
  const title=panel.querySelector('.sm-title'),note=panel.querySelector('.sm-note'),el=panel.querySelector('.sm-map');
  const city=keys&&geo.cities[[...keys][0]];
  title.textContent=label||(cityKey?cityKey.split('|')[0].split(',')[0]:'All my places');
  try{await loadCss(LIB.leafletCss);await loadScript(LIB.leafletJs)}
  catch(e){el.innerHTML='<p class="empty">The street map couldn\'t load. Try again later.</p>';return}
  const L=window.L;
  const pinned=places.map(p=>({p,g:geo.places&&geo.places[`${p.name}|${p.city}`]})).filter(x=>x.g&&x.g.lat!=null);
  if(!street){
    street=L.map(el,{scrollWheelZoom:false,zoomControl:true,attributionControl:true});
    L.tileLayer(LIB.tiles,{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(street);
    for(const {p,g} of pinned){
      // approximate pins (only the neighbourhood is known) are hollow and dashed
      L.circleMarker([g.lat,g.lon],{radius:7,weight:2,color:'#f4f2ee',dashArray:g.approx?'3 3':null,fillColor:p.category==='Bakery'?'#f4f2ee':'#e3241b',fillOpacity:g.approx?.15:.95})
        .bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.score.toFixed(1))} · ${esc(p.category==='Bakery'?'Bakery':'Restaurant')}${p.cuisines&&p.cuisines.length?' · '+esc(p.cuisines.join(', ')):''}${g.approx?'<br><i>Rough location: somewhere in this area</i>':''}`)
        .addTo(street);
    }
  }
  street.invalidateSize();
  const inCity=pinned.filter(x=>inKeys(x.p));
  const missing=places.filter(inKeys).length-inCity.length;
  if(inCity.length>1)street.fitBounds(inCity.map(x=>[x.g.lat,x.g.lon]),{padding:[30,30],maxZoom:15});
  else if(inCity.length===1)street.setView([inCity[0].g.lat,inCity[0].g.lon],14);
  else if(city)street.setView(city,12);
  else{const all=pinned.filter(x=>inEurope([x.g.lat,x.g.lon]));if(all.length)street.fitBounds(all.map(x=>[x.g.lat,x.g.lon]),{padding:[30,30]});else street.setView([52,5],4)}
  const rough=inCity.filter(x=>x.g.approx).length;
  note.textContent=!pinned.length?'Pins appear after the next weekly update.':['Red: restaurants. White: bakeries.',rough?'Hollow pins are rough locations.':'',missing>0?`${missing} not on the map.`:''].filter(Boolean).join(' ');
}

function render(root,places,geo){
  geo=geo||{cities:{},places:{}};
  const cities=cityStats(places,geo);
  if(!cities.length){root.hidden=true;return}
  root.innerHTML=`<div class="cm-wrap">
      <div class="cm-panel"><div class="cm-head"><span class="cm-title">United Kingdom</span></div><div class="cm-box"><svg class="cm" role="img" aria-label="Chalk map of the UK cities where I've eaten"></svg></div></div>
      <div class="cm-panel"><div class="cm-head"><span class="cm-title">Everywhere else</span><button type="button" class="cm-back" hidden>← All countries</button></div><div class="cm-box"><svg class="cm" role="img" aria-label="Chalk map of the other countries where I've eaten"></svg></div></div>
    </div>
    <p class="cm-hint">Click a country to zoom in, and a city to see its places on a street map.</p>
    <div class="sm" hidden><div class="sm-bar"><span class="sm-title"></span><span class="sm-note"></span><button type="button" class="sm-all">All places</button><button type="button" class="sm-close" aria-label="Close street map">Close</button></div><div class="sm-map"></div></div>`;
  const panel=root.querySelector('.sm');
  const go=(key,label)=>{openStreet(panel,places,geo,key,label);panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'})};
  root.querySelector('.sm-all').addEventListener('click',()=>openStreet(panel,places,geo,null));
  root.querySelector('.sm-close').addEventListener('click',()=>{panel.hidden=true});
  const boxes=root.querySelectorAll('.cm-box');
  drawChalk(boxes[0],boxes[1],cities,go).catch(()=>{
    root.querySelector('.cm-wrap').innerHTML='<p class="empty">The chalk maps couldn\'t load right now.</p>';
    root.querySelector('.cm-hint').innerHTML='<button type="button" class="sm-all">Open the street map instead</button>';
    root.querySelector('.cm-hint .sm-all').addEventListener('click',()=>openStreet(panel,places,geo,null));
  });
}

/* ---------------- doodles ---------------- */
// Simple chalk line drawings, 40x40. The first matching rule wins.
const D={
  bowl:'<path d="M5 19h30c0 9-7 15-15 15S5 28 5 19z"/><path d="M14 34h12"/><path d="M22 18 35 5M26 18 38 8"/><path d="M12 15q3-4 0-8M18 15q3-4 0-8"/>',
  croissant:'<path d="M4 26q4-14 16-15 12 1 16 15-6-3-9-2-3-8-7-8-4 0-7 8-3-1-9 2z"/><path d="M13 16l3 9M20 13v12M27 16l-3 9"/>',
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
  const text=[...(p.cuisines||[]),p.category==='Bakery'?'bakery':''].join(' ').toLowerCase();
  const key=(RULES.find(([re])=>re.test(text))||[0,'cutlery'])[1];
  return `<svg class="doodle" viewBox="0 0 40 40" aria-hidden="true">${D[key]}</svg>`;
}

window.foodMap={render,doodle};
})();
