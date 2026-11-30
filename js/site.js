// kevinkurienalex.com: main page behaviour.
// Theme toggle, toast messages, monogram fun facts, and the gerrymandering puzzle.
// The secret page and the film and anime stats live in js/secret.js.
(()=>{
const $=id=>document.getElementById(id);
const root=document.documentElement;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- theme toggle ---------- */
const themeBtn=$('theme');
const isDark=()=>root.dataset.theme?root.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;
const syncTheme=()=>{themeBtn.textContent=isDark()?'Light mode':'Dark mode'};
syncTheme();
themeBtn.addEventListener('click',()=>{root.dataset.theme=isDark()?'light':'dark';try{localStorage.setItem('kka-theme',root.dataset.theme)}catch(e){}syncTheme()});

/* ---------- toast ---------- */
let toastT;
const toast=window.siteToast=t=>{const el=$('toast');el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),3200)};

/* ---------- monogram fun facts ---------- */
const facts=[
  'The word "gerrymander" comes from Governor Elbridge Gerry, whose 1812 Massachusetts district map had a district shaped like a salamander.',
  'Any 5 points in the plane, no three on a line, contain 4 that form a convex quadrilateral. It is called the Happy Ending problem because it led to George Szekeres marrying Esther Klein.',
  'Erdős and Szekeres conjectured that 2^(n−2) + 1 points always contain a convex n-gon. It is still open in general.',
  'Parameterized complexity asks: is this problem only hard because some small number in it is large? If so, we can often solve it fast anyway.',
  'Some say there is a secret blackboard on this site. Keep clicking me…',
  'With 40% of the votes, Red can win 60% of the seats in the puzzle below. Real maps are much bigger, and finding the worst map can be computationally hard.'
];
let fi=0,turns=0;const mark=$('mark'),bubble=$('bubble');let bT;
let clicks=[];
mark.addEventListener('click',()=>{
  const now=Date.now();clicks=clicks.filter(t=>now-t<2500);clicks.push(now);
  if(clicks.length>=5){clicks=[];location.hash='secret';return}
  turns++;mark.querySelector('svg').style.transform=`rotate(${turns*360}deg)`;
  bubble.textContent=facts[fi];fi=(fi+1)%facts.length;bubble.classList.add('on');
  clearTimeout(bT);bT=setTimeout(()=>bubble.classList.remove('on'),7000);
});

/* ---------- gerrymandering puzzle ---------- */
const N=5;
const voters=Array.from({length:25},(_,i)=>i%N<2?'b':'o');
const P={cols:Array.from({length:25},(_,i)=>i%N),blue:[0,0,0,0,3,0,1,1,1,3,1,1,2,3,3,2,2,2,3,4,2,4,4,4,4]};
let plan=P.cols.slice(),brush=0,down=false,won=false;const hist=[];
const tint=['#f5c542','#3fb8a9','#5b9cf0','#9b7bea','#ec7ec4']; // keep in step with .t0–.t4 in css/site.css
const grid=$('grid'),tools=$('tools');

grid.innerHTML=voters.map((v,i)=>`<button type="button" class="cell ${v}" data-i="${i}"><span></span></button>`).join('');
const cells=[...grid.children];
tools.insertAdjacentHTML('beforeend',tint.map((c,d)=>`<button type="button" class="sw" data-d="${d}" style="background:${c};color:#16141c" aria-pressed="${d===0}" aria-label="District ${d+1}">${d+1}</button>`).join(''));
const sws=[...tools.querySelectorAll('.sw')];
const setBrush=d=>{brush=d;sws.forEach((s,k)=>s.setAttribute('aria-pressed',k===d))};
sws.forEach(s=>s.addEventListener('click',()=>setBrush(+s.dataset.d)));

const contiguous=idx=>{
  if(!idx.length)return false;const set=new Set(idx),seen=new Set([idx[0]]),q=[idx[0]];
  while(q.length){const i=q.pop(),r=Math.floor(i/N),c=i%N;
    for(const j of [r>0?i-N:-1,r<N-1?i+N:-1,c>0?i-1:-1,c<N-1?i+1:-1])if(j>=0&&set.has(j)&&!seen.has(j)){seen.add(j);q.push(j)}}
  return seen.size===idx.length;
};

const confetti=()=>{
  if(reduce)return;
  for(let k=0;k<40;k++){const s=document.createElement('i');s.className='conf';
    s.style.left=Math.random()*100+'vw';s.style.background=['#d90a0a','#111111','#ffffff','#ff4a3d','#111111'][k%5];
    s.style.animationDelay=Math.random()*.5+'s';s.style.animationDuration=1.4+Math.random()+'s';
    document.body.appendChild(s);setTimeout(()=>s.remove(),3000)}
};

const draw=()=>{
  cells.forEach((el,i)=>{
    const d=plan[i],r=Math.floor(i/N),c=i%N,th=3,tn=.5;
    el.className=`cell ${voters[i]} t${d}`;
    el.style.borderTopWidth=(r===0||plan[i-N]!==d?th:tn)+'px';
    el.style.borderBottomWidth=(r===N-1||plan[i+N]!==d?th:tn)+'px';
    el.style.borderLeftWidth=(c===0||plan[i-1]!==d?th:tn)+'px';
    el.style.borderRightWidth=(c===N-1||plan[i+1]!==d?th:tn)+'px';
    el.firstChild.textContent=d+1;
    el.setAttribute('aria-label',`Row ${r+1}, column ${c+1}: ${voters[i]==='b'?'red':'black'} voter, district ${d+1}`);
  });
  let sb=0,so=0,ok=true;const rows=[],seatCols=[];
  for(let d=0;d<N;d++){
    const idx=plan.map((x,i)=>x===d?i:-1).filter(i=>i>=0);
    const b=idx.filter(i=>voters[i]==='b').length,o=idx.length-b;
    const valid=idx.length===N&&contiguous(idx);
    let w;
    if(!valid){ok=false;w=`<span class="bad">${idx.length!==N?`${idx.length} of 5 squares`:'not connected'}</span>`}
    else if(b>o){sb++;seatCols.push('var(--blue)');w='<span style="color:var(--blue)">Red</span>'}
    else{so++;seatCols.push('#111');w='<span style="color:var(--ink)">Black</span>'}
    rows.push(`<li><span class="n" style="background:${tint[d]};color:#16141c">${d+1}</span><span>${b} red · ${o} black</span><span class="w">${w}</span></li>`);
  }
  $('dl').innerHTML=rows.join('');
  $('sb').textContent=ok?sb:'–';$('so').textContent=ok?so:'–';
  const seatEls=[...$('seats').children];
  const sorted=ok?[...Array(so).fill('#111'),...Array(sb).fill('var(--blue)')]:[];
  seatEls.forEach((s,k)=>s.style.background=sorted[k]||'');
  let m;
  if(!ok)m='Every district needs exactly 5 connected squares before the votes are counted.';
  else if(sb>=3)m=`Red wins ${sb} seats with only 40% of the vote. That's a gerrymander. Nicely (and slightly worryingly) done.`;
  else if(so===5)m='Black wins every seat with 60% of the vote. Also a gerrymander, the other way. Now try to make Red win.';
  else m=`Black ${so}, Red ${sb}. Keep redrawing: can Red get 3?`;
  $('msg').textContent=m;
  if(ok&&sb>=3&&!won){won=true;confetti()}
  if(!(ok&&sb>=3))won=false;
};

const paint=el=>{if(!el||!el.classList.contains('cell'))return;const i=+el.dataset.i;if(plan[i]!==brush){plan[i]=brush;draw()}};
const snap=()=>{hist.push(plan.slice());if(hist.length>100)hist.shift()};
grid.addEventListener('pointerdown',e=>{const el=e.target.closest('.cell');if(!el)return;e.preventDefault();snap();down=true;paint(el)});
grid.addEventListener('pointermove',e=>{if(down)paint(document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell'))});
window.addEventListener('pointerup',()=>{down=false});
grid.addEventListener('click',e=>{if(e.detail===0){const el=e.target.closest('.cell');if(el){snap();paint(el)}}});
document.addEventListener('keydown',e=>{if(/^[1-5]$/.test(e.key)&&e.target.closest&&e.target.closest('.play'))setBrush(+e.key-1)});
$('undo').addEventListener('click',()=>{if(hist.length){plan=hist.pop();draw()}});
$('reset').addEventListener('click',()=>{snap();plan=P.cols.slice();draw()});
$('hintbtn').addEventListener('click',()=>{snap();plan=P.blue.slice();draw()});
draw();
})();
