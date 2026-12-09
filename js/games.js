// kevinkurienalex.com: small games for papers and talks.
// A "Play" button on a paper or talk (data-game="roads" or "fair") opens its game in place.
//   roads: One-way streets, from the Strongly Connected Steiner Subgraph paper (2-SCSS with demands).
//   fair:  Fair districts, from the fair gerrymandering talks.
// The best scores were worked out in advance by checking every possibility (see the README).
(()=>{
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const confetti=()=>{
  if(reduce)return;
  for(let k=0;k<40;k++){const s=document.createElement('i');s.className='conf';
    s.style.left=Math.random()*100+'vw';s.style.background=['#d90a0a','#111111','#ffffff','#ff4a3d','#111111'][k%5];
    s.style.animationDelay=Math.random()*.5+'s';s.style.animationDuration=1.4+Math.random()+'s';
    document.body.appendChild(s);setTimeout(()=>s.remove(),3000)}
};

/* ---------------- One-way streets ---------------- */
// Buy lanes on one-way roads so people can get from Home to Work and back.
// Morning and evening commutes happen at different times, so they can share lanes: a road's cost
// is its price times its lanes, exactly the cost in the paper (max of forward and backward uses).
const NODES={H:[60,200,'Home'],W:[580,200,'Work'],a:[190,70],b:[190,200],c:[190,330],d:[320,135],e:[320,265],f:[450,70],g:[450,200],h:[450,330]};
const ROADS=[['H','a',2],['a','f',5],['f','W',2],['W','h',2],['h','c',5],['c','H',2],
  ['H','b',2],['b','H',2],['W','g',2],['g','W',2],['b','d',1],['g','d',1],['d','e',5],['e','b',1],['e','g',1],
  ['a','d',3],['e','h',3],['c','e',4],['f','g',3]];
const LEVELS=[
  {k1:1,k2:1,best:17,lanes:1,intro:'Get one car from <b>Home</b> to <b>Work</b> in the morning, and one back in the evening. Tap a road to build it; the number is its cost.',
   sol:{Hb:1,bH:1,Wg:1,gW:1,bd:1,gd:1,de:1,eb:1,eg:1}},
  {k1:2,k2:1,best:26,lanes:2,intro:'Now <b>two cars</b> drive to Work at the same time, and one comes back. A lane holds one car at a time: tap a road again for a second lane (twice the cost). The evening car can reuse morning lanes.',
   sol:{Ha:1,af:1,fW:1,Hb:1,bH:1,Wg:1,gW:1,bd:1,gd:1,de:1,eb:1,eg:1}},
];
// max number of cars from s to t, with each road carrying as many cars as it has lanes
function flow(lanes,s,t){
  const cap=new Map();ROADS.forEach(([x,y],i)=>{if(lanes[i])cap.set(x+y,(cap.get(x+y)||0)+lanes[i])});
  const res=new Map(cap),key=(x,y)=>x+y,r=(x,y)=>res.get(key(x,y))||0;
  let total=0;
  for(;;){
    const prev={[s]:null},q=[s];
    while(q.length&&!(t in prev)){const u=q.shift();for(const v in NODES)if(!(v in prev)&&r(u,v)>0){prev[v]=u;q.push(v)}}
    if(!(t in prev))return total;
    for(let v=t;prev[v]!==null;v=prev[v]){const u=prev[v];res.set(key(u,v),r(u,v)-1);res.set(key(v,u),r(v,u)+1)}
    total++;if(total>3)return total;
  }
}
function roads(root){
  let lv=0,lanes=ROADS.map(()=>0),won=false;
  root.innerHTML=`<div class="gm-top"><div class="gm-lv" role="group" aria-label="Level">${LEVELS.map((_,i)=>`<button type="button" class="btn" data-lv="${i}">Level ${i+1}</button>`).join('')}</div></div>
    <p class="gm-intro"></p>
    <div class="gm-board"><svg class="rd" viewBox="0 0 640 400" role="group" aria-label="Map of one-way roads"></svg>
      <div><div class="score"><b class="or rd-cost">0</b><span>cost</span><b class="bl rd-best"></b><span>best possible</span></div>
        <ul class="rd-checks"><li class="rd-am"></li><li class="rd-pm"></li></ul>
        <p class="msg rd-msg" aria-live="polite"></p>
        <div class="tools"><button class="btn rd-clear" type="button">Clear</button><button class="btn rd-show" type="button">Show the best</button></div>
        <p class="note">This is the problem my FCT 2025 paper studies: the Strongly Connected Steiner Subgraph problem on two terminals, with demands for how many routes each way. With one route each way it can be solved efficiently; we show exactly how hard it gets as the demands grow.</p></div></div>`;
  const svg=root.querySelector('svg');
  const pair=new Set(ROADS.map(([x,y])=>x+y));
  // roads: curved if there's a road the other way too, with an arrowhead and a price tag
  svg.innerHTML=`<defs><marker id="rdArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="context-stroke"/></marker></defs>`+
    ROADS.map(([x,y,w],i)=>{
      const [x1,y1]=NODES[x],[x2,y2]=NODES[y],dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,R=24;
      const sx=x1+ux*R,sy=y1+uy*R,ex=x2-ux*(R+4),ey=y2-uy*(R+4);
      const bend=pair.has(y+x)?22:0,mx=(sx+ex)/2-uy*bend,my=(sy+ey)/2+ux*bend;
      const lx=(sx+ex)/2-uy*(bend*1.1+(bend?10:14)),ly=(sy+ey)/2+ux*(bend*1.1+(bend?10:14));
      return `<g class="rd-road" data-i="${i}" tabindex="0" role="button" aria-label="Road from ${NODES[x][2]||'junction '+x} to ${NODES[y][2]||'junction '+y}, cost ${w}"><path class="rd-hit" d="M${sx},${sy}Q${mx},${my} ${ex},${ey}"/><path class="rd-line" d="M${sx},${sy}Q${mx},${my} ${ex},${ey}" marker-end="url(#rdArrow)"/><text class="rd-w" x="${lx}" y="${ly+5}">${w}</text></g>`}).join('')+
    Object.entries(NODES).map(([k,[x,y,name]])=>name?`<g class="rd-town"><circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y+5}">${name}</text></g>`:`<circle class="rd-node" cx="${x}" cy="${y}" r="9"/>`).join('');
  const els=[...svg.querySelectorAll('.rd-road')];
  const draw=()=>{
    const L=LEVELS[lv];
    root.querySelector('.gm-intro').innerHTML=L.intro;
    root.querySelectorAll('.gm-lv .btn').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.lv===lv));
    els.forEach((g,i)=>{g.setAttribute('class',`rd-road l${lanes[i]}`);g.setAttribute('aria-pressed',lanes[i]>0)});
    const cost=ROADS.reduce((t,[, ,w],i)=>t+w*lanes[i],0),am=flow(lanes,'H','W'),pm=flow(lanes,'W','H');
    const okA=am>=L.k1,okP=pm>=L.k2;
    root.querySelector('.rd-cost').textContent=cost;root.querySelector('.rd-best').textContent=L.best;
    root.querySelector('.rd-am').className='rd-am '+(okA?'ok':'');root.querySelector('.rd-am').textContent=`${okA?'✓':'✗'} Morning: ${L.k1===1?'a car':L.k1+' cars'} Home → Work${L.k1>1?` (now ${am})`:''}`;
    root.querySelector('.rd-pm').className='rd-pm '+(okP?'ok':'');root.querySelector('.rd-pm').textContent=`${okP?'✓':'✗'} Evening: a car Work → Home`;
    let m;
    if(!okA||!okP)m=cost?'Not connected yet. Keep building.':'Tap roads to build them.';
    else if(cost===L.best)m=lv===0?'Optimal! Both commutes share the express road, so it only counts once. The two cheapest routes alone would cost 18.':'Optimal! The second car gets its own route, and the evening car still shares the express road with the morning.';
    else m=`Everyone gets there, for ${cost}. The best possible is ${L.best}: can you get it lower?`;
    root.querySelector('.rd-msg').textContent=m;
    const win=okA&&okP&&cost===L.best;if(win&&!won)confetti();won=win;
  };
  const tap=i=>{lanes[i]=(lanes[i]+1)%(LEVELS[lv].lanes+1);draw()};
  svg.addEventListener('click',e=>{const g=e.target.closest('.rd-road');if(g)tap(+g.dataset.i)});
  svg.addEventListener('keydown',e=>{const g=e.target.closest('.rd-road');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();tap(+g.dataset.i)}});
  root.querySelectorAll('.gm-lv .btn').forEach(b=>b.addEventListener('click',()=>{lv=+b.dataset.lv;lanes=lanes.map(()=>0);won=false;draw()}));
  root.querySelector('.rd-clear').addEventListener('click',()=>{lanes=lanes.map(()=>0);draw()});
  root.querySelector('.rd-show').addEventListener('click',()=>{const s=LEVELS[lv].sol;lanes=ROADS.map(([x,y])=>s[x+y]||0);won=true;draw()});
  draw();
}

/* ---------------- Fair districts ---------------- */
// Same rules as the rigging puzzle at the top of the page, but here the map starts rigged
// (Black wins every seat) and the goal is a fair one: 40% of the vote, 40% of the seats.
const N=5,RED=new Set([0,2,6,8,12,14,15,16,23,24]);
const START=Array.from({length:25},(_,i)=>i%N);                 // columns: Black 5, Red 0
const FAIR=[0,0,1,2,2,0,1,1,2,2,0,1,1,2,3,0,4,4,3,3,4,4,4,3,3]; // one fair map
const TINT=['#f5c542','#3fb8a9','#5b9cf0','#9b7bea','#ec7ec4'];
function fair(root){
  let plan=START.slice(),brush=0,down=false,won=false;const hist=[];
  root.innerHTML=`<p class="gm-intro">Same 25 voters idea, new town: 10 red, 15 black. Whoever drew this map gave <b>Black every seat</b>. You're the independent commission: redraw it so the seats match the votes. Red has 40% of the vote, so it should win <b>2 of the 5 seats</b>.</p>
    <div class="board"><div><div class="grid fr-grid" aria-label="Voter map, 5 by 5"></div>
      <div class="tools fr-tools"><span class="lbl">Paint district</span>${TINT.map((c,d)=>`<button type="button" class="sw" data-d="${d}" style="background:${c};color:#16141c" aria-pressed="${d===0}" aria-label="District ${d+1}">${d+1}</button>`).join('')}</div>
      <div class="tools"><button class="btn fr-undo" type="button">Undo</button><button class="btn fr-reset" type="button">Reset</button><button class="btn fr-show" type="button">Show me a fair map</button></div></div>
      <div><div class="score"><b class="or fr-so">5</b><span>Black</span><b class="bl fr-sb">0</b><span>Red</span></div>
        <div class="seats fr-seats" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <p class="msg fr-msg" aria-live="polite"></p><ul class="dl fr-dl"></ul>
        <p class="note">Of the 4,006 ways to split this town into 5 districts, only 681 give Red its fair 2 seats. My recent talks are about this question in general: how fast can a computer find a fair map, when one exists?</p></div></div>`;
  const grid=root.querySelector('.fr-grid');
  grid.innerHTML=Array.from({length:25},(_,i)=>`<button type="button" class="cell ${RED.has(i)?'b':'o'}" data-i="${i}"><span></span></button>`).join('');
  const cells=[...grid.children],sws=[...root.querySelectorAll('.fr-tools .sw')];
  const setBrush=d=>{brush=d;sws.forEach((s,k)=>s.setAttribute('aria-pressed',k===d))};
  sws.forEach(s=>s.addEventListener('click',()=>setBrush(+s.dataset.d)));
  const contiguous=idx=>{if(!idx.length)return false;const set=new Set(idx),seen=new Set([idx[0]]),q=[idx[0]];
    while(q.length){const i=q.pop(),r=Math.floor(i/N),c=i%N;for(const j of [r>0?i-N:-1,r<N-1?i+N:-1,c>0?i-1:-1,c<N-1?i+1:-1])if(j>=0&&set.has(j)&&!seen.has(j)){seen.add(j);q.push(j)}}
    return seen.size===idx.length};
  const draw=()=>{
    cells.forEach((el,i)=>{const d=plan[i],r=Math.floor(i/N),c=i%N;
      el.className=`cell ${RED.has(i)?'b':'o'} t${d}`;
      el.style.borderTopWidth=(r===0||plan[i-N]!==d?3:.5)+'px';el.style.borderBottomWidth=(r===N-1||plan[i+N]!==d?3:.5)+'px';
      el.style.borderLeftWidth=(c===0||plan[i-1]!==d?3:.5)+'px';el.style.borderRightWidth=(c===N-1||plan[i+1]!==d?3:.5)+'px';
      el.firstChild.textContent=d+1;el.setAttribute('aria-label',`Row ${r+1}, column ${c+1}: ${RED.has(i)?'red':'black'} voter, district ${d+1}`)});
    let sb=0,so=0,ok=true;const rows=[];
    for(let d=0;d<N;d++){const idx=plan.map((x,i)=>x===d?i:-1).filter(i=>i>=0),b=idx.filter(i=>RED.has(i)).length,o=idx.length-b;let w;
      if(idx.length!==N||!contiguous(idx)){ok=false;w=`<span class="bad">${idx.length!==N?`${idx.length} of 5 squares`:'not connected'}</span>`}
      else if(b>o){sb++;w='<span style="color:var(--blue)">Red</span>'}else{so++;w='<span style="color:var(--ink)">Black</span>'}
      rows.push(`<li><span class="n" style="background:${TINT[d]};color:#16141c">${d+1}</span><span>${b} red · ${o} black</span><span class="w">${w}</span></li>`)}
    root.querySelector('.fr-dl').innerHTML=rows.join('');
    root.querySelector('.fr-sb').textContent=ok?sb:'–';root.querySelector('.fr-so').textContent=ok?so:'–';
    const seats=ok?[...Array(so).fill('#111'),...Array(sb).fill('var(--blue)')]:[];
    [...root.querySelector('.fr-seats').children].forEach((s,k)=>s.style.background=seats[k]||'');
    let m;
    if(!ok)m='Every district needs exactly 5 connected squares before the votes are counted.';
    else if(sb===2)m='Fair! Red has 40% of the votes and 40% of the seats. Commission approved.';
    else if(sb>2)m=`Red wins ${sb} seats with 40% of the vote. That's a gerrymander the other way. Aim for exactly 2.`;
    else m=`Black ${so}, Red ${sb}. Still unfair to Red: keep redrawing until Red gets 2.`;
    root.querySelector('.fr-msg').textContent=m;
    const win=ok&&sb===2;if(win&&!won)confetti();won=win;
  };
  const paint=el=>{if(!el||!el.classList.contains('cell')||!grid.contains(el))return;const i=+el.dataset.i;if(plan[i]!==brush){plan[i]=brush;draw()}};
  const snap=()=>{hist.push(plan.slice());if(hist.length>100)hist.shift()};
  grid.addEventListener('pointerdown',e=>{const el=e.target.closest('.cell');if(!el)return;e.preventDefault();snap();down=true;paint(el)});
  grid.addEventListener('pointermove',e=>{if(down)paint(document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell'))});
  window.addEventListener('pointerup',()=>{down=false});
  grid.addEventListener('click',e=>{if(e.detail===0){const el=e.target.closest('.cell');if(el){snap();paint(el)}}});
  root.addEventListener('keydown',e=>{if(/^[1-5]$/.test(e.key))setBrush(+e.key-1)});
  root.querySelector('.fr-undo').addEventListener('click',()=>{if(hist.length){plan=hist.pop();draw()}});
  root.querySelector('.fr-reset').addEventListener('click',()=>{snap();plan=START.slice();draw()});
  root.querySelector('.fr-show').addEventListener('click',()=>{snap();plan=FAIR.slice();won=true;draw()});
  draw();
}

/* ---------------- Play buttons ---------------- */
const GAMES={roads:[roads,'One-way streets'],fair:[fair,'Fair districts']};
document.querySelectorAll('.items li[data-game]').forEach(li=>{
  const [make,name]=GAMES[li.dataset.game]||[];if(!make)return;
  const btn=document.createElement('button');btn.type='button';btn.className='play-btn';btn.setAttribute('aria-expanded','false');
  btn.innerHTML=`<span aria-hidden="true">▶</span> Play: ${name}`;
  li.querySelector('div').appendChild(btn);
  let panel=null;
  btn.addEventListener('click',()=>{
    const open=btn.getAttribute('aria-expanded')!=='true';btn.setAttribute('aria-expanded',open);
    btn.innerHTML=open?'<span aria-hidden="true">✕</span> Close game':`<span aria-hidden="true">▶</span> Play: ${name}`;
    if(open&&!panel){panel=document.createElement('div');panel.className='gm';li.appendChild(panel);make(panel)}
    if(panel){panel.hidden=!open;if(open)panel.scrollIntoView({behavior:reduce?'auto':'smooth',block:'nearest'})}
  });
});
})();
