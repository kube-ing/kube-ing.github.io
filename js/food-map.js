// kevinkurienalex.com: maps and doodles for the Food tab on the secret blackboard.
//   window.foodMap.render(root, places, geo): chalk-drawn map of cities, plus a dark street map
//     with a pin per place that opens when you click a city.
//   window.foodMap.doodle(place): a small chalk drawing for a tile, picked from the cuisine.
// Libraries and map data load from CDNs only when the Food tab is opened. If they fail,
// the map quietly says so and the rest of the tab still works.
(()=>{
const LIB={
  d3array:'https://cdn.jsdelivr.net/npm/d3-array@3.2.4/dist/d3-array.min.js',
  d3geo:'https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/dist/d3-geo.min.js',
  land:'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json',
  leafletJs:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js',
  leafletCss:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css',
  // OpenStreetMap's own tiles (no key needed); css/site.css darkens them to match the blackboard.
  tiles:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const loaded={};
const loadScript=src=>loaded[src]||(loaded[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Could not load '+src));document.head.appendChild(s)}));
const loadCss=href=>loaded[href]||(loaded[href]=new Promise(ok=>{const l=document.createElement('link');l.rel='stylesheet';l.href=href;l.onload=ok;l.onerror=ok;document.head.appendChild(l)}));
let landPromise=null;
const loadLand=()=>landPromise||(landPromise=fetch(LIB.land).then(r=>{if(!r.ok)throw new Error('map data '+r.status);return r.json()}));

// Minimal TopoJSON to GeoJSON (the world-atlas land outline), so no extra library is needed.
function topoToGeo(topo,obj){
  const t=topo.transform,arcs=topo.arcs.map(a=>{let x=0,y=0;return a.map(p=>t?(x+=p[0],y+=p[1],[x*t.scale[0]+t.translate[0],y*t.scale[1]+t.translate[1]]):p)});
  const arc=i=>i<0?arcs[~i].slice().reverse():arcs[i];
  const ring=ids=>{const pts=[];ids.forEach((i,k)=>{const a=arc(i);pts.push(...(k?a.slice(1):a))});return pts};
  const geom=g=>g.type==='GeometryCollection'?g.geometries.flatMap(geom):g.type==='Polygon'?[{type:'Polygon',coordinates:g.arcs.map(ring)}]:g.type==='MultiPolygon'?[{type:'MultiPolygon',coordinates:g.arcs.map(p=>p.map(ring))}]:[];
  return {type:'FeatureCollection',features:geom(obj).map(g=>({type:'Feature',properties:{},geometry:g}))};
}

/* ---------------- chalk map ---------------- */
const inEurope=([lat,lon])=>lat>30&&lat<72&&lon>-30&&lon<45;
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
async function drawChalk(box,cities,onPick){
  await loadScript(LIB.d3array);await loadScript(LIB.d3geo);
  const land=await loadLand();
  const d3=window.d3;
  const near=cities.filter(c=>inEurope(c.ll)),far=cities.filter(c=>!inEurope(c.ll));
  const svg=box.querySelector('svg');
  const draw=()=>{
    const W=box.clientWidth,H=Math.round(Math.max(300,Math.min(520,W*.6)));
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.height=H+'px';
    const pad=Math.max(36,W*.06),padX=Math.max(70,W*.12),padY=Math.max(50,H*.12);
    const proj=d3.geoMercator().fitExtent([[padX,padY],[W-padX,H-padY]],{type:'MultiPoint',coordinates:near.map(c=>[c.ll[1],c.ll[0]])}).clipExtent([[0,0],[W,H]]);
    const path=d3.geoPath(proj);
    const max=Math.max(...cities.map(c=>c.n));
    const r=n=>4+Math.sqrt(n)*(W<600?3.2:4.6);
    // biggest first, so smaller cities nearby stay on top and clickable
    const pts=near.map(c=>{const [x,y]=proj([c.ll[1],c.ll[0]]);return {...c,x,y,r:r(c.n)}}).sort((a,b)=>b.n-a.n);
    // labels: try right, left, below, above; skip if every spot overlaps something
    const boxes=pts.map(p=>[p.x-p.r,p.y-p.r,p.x+p.r,p.y+p.r]);
    const hit=b=>b[0]<4||b[2]>W-4||b[1]<4||b[3]>H-4||boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
    const fs=W<600?14:18,labels=[];
    for(const p of [...pts].sort((a,b)=>b.n-a.n)){
      const text=`${p.city} ${p.n}`,w=text.length*fs*.5,h=fs;
      const spots=[[p.x+p.r+5,p.y+h*.35,'start'],[p.x-p.r-5,p.y+h*.35,'end'],[p.x,p.y+p.r+h,'middle'],[p.x,p.y-p.r-5,'middle']];
      for(const [x,y,a] of spots){
        const x0=a==='start'?x:a==='end'?x-w:x-w/2,b=[x0,y-h,x0+w,y+3];
        if(!hit(b)){boxes.push(b);labels.push({p,x,y,a});break}
      }
    }
    const grat=path(d3.geoGraticule10());
    svg.innerHTML=`<defs><filter id="chalkF" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/></filter></defs>
      <path d="${grat}" class="cm-grat"/>
      <path d="${path(topoToGeo(land,land.objects.land))}" class="cm-land" filter="url(#chalkF)"/>
      ${pts.map(p=>`<g class="cm-city${p.n===max?' hot':''}" tabindex="0" role="button" data-key="${esc(p.key)}" aria-label="${esc(p.city)}: ${p.n} places. Show on the street map"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" filter="url(#chalkF)"/><title>${esc(p.city)}: ${p.n}</title></g>`).join('')}
      ${labels.map(l=>`<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" text-anchor="${l.a}" class="cm-lbl" style="font-size:${fs}px">${esc(l.p.city)} <tspan>${l.p.n}</tspan></text>`).join('')}
      ${far.map((c,i)=>`<g class="cm-far" tabindex="0" role="button" data-key="${esc(c.key)}" aria-label="${esc(c.city)}: ${c.n} places, far away. Show on the street map" transform="translate(${W-pad-120},${H-24-i*44})"><text x="0" y="-8" class="cm-lbl" style="font-size:${fs}px">${esc(c.city)} <tspan>${c.n}</tspan></text><path d="M0,0 H100 M93,-6 L101,0 L93,6" class="cm-arrow"/></g>`).join('')}`;
  };
  draw();
  let t;new ResizeObserver(()=>{clearTimeout(t);t=setTimeout(draw,150)}).observe(box);
  const pick=e=>{const g=e.target.closest('[data-key]');if(g)onPick(g.dataset.key)};
  svg.addEventListener('click',pick);
  svg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(e)}});
}

/* ---------------- street map ---------------- */
let street=null;
async function openStreet(panel,places,geo,cityKey){
  panel.hidden=false;
  const title=panel.querySelector('.sm-title'),note=panel.querySelector('.sm-note'),el=panel.querySelector('.sm-map');
  const city=cityKey&&geo.cities[cityKey];
  title.textContent=cityKey?cityKey.split(',')[0]:'All my places';
  try{await loadCss(LIB.leafletCss);await loadScript(LIB.leafletJs)}
  catch(e){el.innerHTML='<p class="empty">The street map couldn\'t load. Try again later.</p>';return}
  const L=window.L;
  const pinned=places.map(p=>({p,g:geo.places&&geo.places[`${p.name}|${p.city}`]})).filter(x=>x.g&&x.g.lat!=null);
  if(!street){
    street=L.map(el,{scrollWheelZoom:false,zoomControl:true,attributionControl:true});
    L.tileLayer(LIB.tiles,{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(street);
    for(const {p,g} of pinned){
      L.circleMarker([g.lat,g.lon],{radius:7,weight:2,color:'#f4f2ee',fillColor:p.category==='Bakery'?'#f4f2ee':'#e3241b',fillOpacity:.95})
        .bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.score.toFixed(1))} · ${esc(p.category==='Bakery'?'Bakery':'Restaurant')}${p.cuisines&&p.cuisines.length?' · '+esc(p.cuisines.join(', ')):''}`)
        .addTo(street);
    }
  }
  street.invalidateSize();
  const inCity=pinned.filter(x=>!cityKey||`${x.p.city}, ${x.p.country}`===cityKey);
  const missing=places.filter(p=>!cityKey||`${p.city}, ${p.country}`===cityKey).length-inCity.length;
  if(inCity.length>1)street.fitBounds(inCity.map(x=>[x.g.lat,x.g.lon]),{padding:[30,30],maxZoom:15});
  else if(inCity.length===1)street.setView([inCity[0].g.lat,inCity[0].g.lon],14);
  else if(city)street.setView(city,12);
  else{const all=pinned.filter(x=>inEurope([x.g.lat,x.g.lon]));if(all.length)street.fitBounds(all.map(x=>[x.g.lat,x.g.lon]),{padding:[30,30]});else street.setView([52,5],4)}
  note.textContent=!pinned.length?'Pins appear after the next weekly update.':missing>0?`${missing} place${missing>1?'s':''} here couldn't be pinned.`:'Red: restaurants. White: bakeries.';
}

function render(root,places,geo){
  geo=geo||{cities:{},places:{}};
  const cities=cityStats(places,geo);
  if(!cities.length){root.hidden=true;return}
  root.innerHTML=`<div class="cm-box"><svg class="cm" role="img" aria-label="Chalk map of the cities where I've eaten"></svg></div>
    <p class="cm-hint">Click a city to see its places on a street map.</p>
    <div class="sm" hidden><div class="sm-bar"><span class="sm-title"></span><span class="sm-note"></span><button type="button" class="sm-all">All places</button><button type="button" class="sm-close" aria-label="Close street map">Close</button></div><div class="sm-map"></div></div>`;
  const panel=root.querySelector('.sm');
  const go=key=>{openStreet(panel,places,geo,key);panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'})};
  root.querySelector('.sm-all').addEventListener('click',()=>openStreet(panel,places,geo,null));
  root.querySelector('.sm-close').addEventListener('click',()=>{panel.hidden=true});
  drawChalk(root.querySelector('.cm-box'),cities,go).catch(()=>{
    root.querySelector('.cm-box').innerHTML='<p class="empty">The chalk map couldn\'t load right now.</p>';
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
