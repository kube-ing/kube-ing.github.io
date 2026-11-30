// kevinkurienalex.com: maps and doodles for the Food tab on the secret blackboard.
//   window.foodMap.render(root, places, geo): a chalk map of countries (click one to zoom in to its
//     cities), plus a dark street map with a pin per place for any city you click.
//   window.foodMap.doodle(place): a small chalk drawing for a tile, picked from the cuisine.
//   window.foodMap.travelMap(box, countryNames): chalk world map for the Travel tab.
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
function sizeSvg(box,svg,ratio,maxH){
  const W=box.clientWidth,H=Math.round(Math.max(260,Math.min(maxH,W*ratio)));
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.height=H+'px';
  return [W,H];
}
// Text labels ("Birmingham 26") placed so they don't collide; ones with no room are left out.
function labelsSvg(items,W,H,fs,attrs){
  const boxes=[],out=[];
  const hit=b=>b[0]<4||b[2]>W-4||b[1]<4||b[3]>H-4||boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
  for(const it of items){
    const text=`${it.name} ${it.n}`,w=text.length*fs*.46,h=fs;
    for(const [dx,dy] of [[0,0],[0,h],[0,-h],[w*.55,0],[-w*.55,0]]){
      const x=it.x+dx,y=it.y+dy+h*.33,b=[x-w/2,y-h,x+w/2,y+3];
      if(!hit(b)){boxes.push(b);out.push(`<g class="cm-pick" tabindex="0" role="button" ${attrs(it)}><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="cm-lbl" style="font-size:${fs}px">${esc(it.name)} <tspan>${it.n}</tspan></text><title>${esc(it.title||text)}</title></g>`);break}
    }
  }
  return out.join('');
}
// One chalk map. Countries where I've eaten are filled in (deeper red = more places); hovering lights
// a country up and clicking zooms into it, where its cities appear as labels. Clicking a city label
// opens the street map.
async function drawChalk(box,cities,onPick){
  await loadScript(LIB.d3array);await loadScript(LIB.d3geo);
  const features=await loadCountries();
  const d3=window.d3,avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const feat=name=>features.find(f=>sameName(f.properties.name,name));
  const countries=[...new Set(cities.map(c=>c.country))].map(name=>{const cs=cities.filter(c=>c.country===name);return {name,cities:cs,n:cs.reduce((t,c)=>t+c.n,0),f:feat(name)}}).sort((a,b)=>b.n-a.n);
  const panel=box.closest('.cm-panel'),svg=box.querySelector('svg'),back=panel.querySelector('.cm-back'),title=panel.querySelector('.cm-title');
  const max=countries.length?countries[0].n:1;
  // far-away countries (Japan) are left out of the overview framing so Europe stays readable
  const near=countries.filter(c=>c.cities.some(x=>x.ll[1]>-30&&x.ll[1]<45&&x.ll[0]>30)),far=countries.filter(c=>!near.includes(c));
  let zoomed=null;
  const draw=()=>{
    const [W,H]=sizeSvg(box,svg,.62,540),fs=W<500?15:19;
    back.hidden=!zoomed;title.textContent=zoomed?zoomed.name:'Where I\'ve eaten';
    if(zoomed){
      const proj=fitTo(d3,W,H,zoomed.cities.map(c=>[c.ll[1],c.ll[0]]),[W*.14,H*.16],zoomed.cities.length>1?160:120),path=d3.geoPath(proj);
      const items=zoomed.cities.map(c=>{const [x,y]=proj([c.ll[1],c.ll[0]]);return {x,y,n:c.n,name:c.city,key:c.key}});
      svg.innerHTML=CHALK_FILTER+features.map(f=>`<path d="${path(f)||''}" class="cm-land${f===zoomed.f?' on':''}" filter="url(#chalkF)"/>`).join('')
        +items.map(it=>`<path d="M${(it.x-5).toFixed(1)},${(it.y-5).toFixed(1)}l10,10m0,-10l-10,10" class="cm-x"/>`).join('')
        +labelsSvg(items.map(it=>({...it,y:it.y-16})),W,H,fs,it=>`data-key="${esc(it.key)}" data-label="${esc(it.name)}" aria-label="${esc(it.name)}: ${it.n} places. Show on the street map"`);
      return;
    }
    const proj=fitTo(d3,W,H,near.flatMap(c=>c.cities.map(x=>[x.ll[1],x.ll[0]])),[W*.08,H*.1],700),path=d3.geoPath(proj);
    const items=near.map(c=>{let [x,y]=c.f?path.centroid(c.f):[NaN,NaN];
      const [cx,cy]=proj([avg(c.cities.map(k=>k.ll[1])),avg(c.cities.map(k=>k.ll[0]))]);
      if(!(x>0&&x<W&&y>0&&y<H)||Math.hypot(x-cx,y-cy)>Math.min(W,H)*.22){x=cx;y=cy}
      return {x,y,n:c.n,name:c.name}});
    svg.innerHTML=CHALK_FILTER+features.map(f=>{const c=near.find(k=>k.f===f);
      return `<path d="${path(f)||''}" class="cm-land${c?' has':''}" ${c?`data-country="${esc(c.name)}" style="--heat:${(.18+.5*c.n/max).toFixed(2)}"`:''} filter="url(#chalkF)"><title>${c?`${esc(c.name)}: ${c.n}`:''}</title></path>`}).join('')
      +labelsSvg(items,W,H,fs,it=>`data-country="${esc(it.name)}" aria-label="${esc(it.name)}: ${it.n} places. Zoom in"`)
      +far.map((c,i)=>`<g class="cm-far" tabindex="0" role="button" data-country="${esc(c.name)}" aria-label="${esc(c.name)}: ${c.n} places, far away. Zoom in" transform="translate(${W-150},${H-24-i*44})"><text x="0" y="-8" class="cm-lbl" style="font-size:${fs}px">${esc(c.name)} <tspan>${c.n}</tspan></text><path d="M0,0 H110 M103,-6 L111,0 L103,6" class="cm-arrow"/></g>`).join('');
  };
  const light=(name,on)=>svg.querySelectorAll(`path[data-country="${CSS.escape(name)}"]`).forEach(p=>p.classList.toggle('lit',on));
  draw();
  let t;new ResizeObserver(()=>{clearTimeout(t);t=setTimeout(draw,150)}).observe(box);
  const act=e=>{
    const g=e.target.closest('[data-key],[data-country]');if(!g)return;
    if(g.dataset.key)return onPick(g.dataset.key,g.dataset.label);
    zoomed=countries.find(c=>c.name===g.dataset.country)||null;draw();
    if(e.type==='keydown'){const first=svg.querySelector('.cm-pick');if(first)first.focus()}
  };
  svg.addEventListener('click',act);
  svg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();act(e)}});
  const hover=on=>e=>{if(zoomed)return;const g=e.target.closest('[data-country]');if(g)light(g.dataset.country,on)};
  svg.addEventListener('mouseover',hover(true));svg.addEventListener('mouseout',hover(false));
  svg.addEventListener('focusin',hover(true));svg.addEventListener('focusout',hover(false));
  back.addEventListener('click',()=>{zoomed=null;draw()});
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
  root.innerHTML=`<div class="cm-panel"><div class="cm-head"><span class="cm-title">Where I've eaten</span><button type="button" class="cm-back" hidden>← All countries</button></div><div class="cm-box"><svg class="cm" role="img" aria-label="Chalk map of the countries where I've eaten"></svg></div></div>
    <p class="cm-hint">Click a country to zoom in, and a city to see its places on a street map.</p>
    <div class="sm" hidden><div class="sm-bar"><span class="sm-title"></span><span class="sm-note"></span><button type="button" class="sm-all">All places</button><button type="button" class="sm-close" aria-label="Close street map">Close</button></div><div class="sm-map"></div></div>`;
  const panel=root.querySelector('.sm');
  const go=(key,label)=>{openStreet(panel,places,geo,key,label);panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'})};
  root.querySelector('.sm-all').addEventListener('click',()=>openStreet(panel,places,geo,null));
  root.querySelector('.sm-close').addEventListener('click',()=>{panel.hidden=true});
  drawChalk(root.querySelector('.cm-box'),cities,go).catch(()=>{
    root.querySelector('.cm-panel').innerHTML='<p class="empty">The chalk map couldn\'t load right now.</p>';
    root.querySelector('.cm-hint').innerHTML='<button type="button" class="sm-all">Open the street map instead</button>';
    root.querySelector('.cm-hint .sm-all').addEventListener('click',()=>openStreet(panel,places,geo,null));
  });
}

/* ---------------- travel map ---------------- */
// Chalk world map with the countries I've been to filled in. Hover a country to see its name.
const ALIASES={'czech republic':'czechia','uae':'united arab emirates','uk':'united kingdom','great britain':'united kingdom'};
const norm=n=>{const k=String(n||'').toLowerCase().trim();return ALIASES[k]||k};
async function travelMap(box,names){
  await loadScript(LIB.d3array);await loadScript(LIB.d3geo);
  const features=await loadCountries();
  const d3=window.d3,want=new Set(names.map(norm));
  const visited=features.filter(f=>want.has(norm(f.properties.name)));
  const svg=box.querySelector('svg');
  const draw=()=>{
    const [W,H]=sizeSvg(box,svg,.5,540);
    const proj=d3.geoNaturalEarth1().fitExtent([[W*.04,H*.08],[W*.96,H*.92]],{type:'FeatureCollection',features:visited}).clipExtent([[0,0],[W,H]]);
    const path=d3.geoPath(proj);
    svg.innerHTML=CHALK_FILTER+features.map(f=>{const v=want.has(norm(f.properties.name));
      return `<path d="${path(f)||''}" class="tm-land${v?' been':''}" filter="url(#chalkF)">${v?`<title>${esc(f.properties.name)}</title>`:''}</path>`}).join('');
  };
  draw();
  let t;new ResizeObserver(()=>{clearTimeout(t);t=setTimeout(draw,150)}).observe(box);
  return names.filter(n=>!features.some(f=>norm(f.properties.name)===norm(n))); // names the map didn't recognise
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

window.foodMap={render,doodle,travelMap};
})();
