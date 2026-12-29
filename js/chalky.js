// kevinkurienalex.com: the little chalk figure on the secret page's Welcome tab.
// The first time the Welcome tab opens, it walks in, chalks up the heading, dusts off its hands,
// hops down to the ledge under the subtitle and strolls around. Tap it and it waves and says something.
// With reduced motion on, it just stands on the ledge (and still talks when tapped).
(()=>{
const view=document.querySelector('.view[data-view="secret"]');
if(!view)return;
const h2=view.querySelector('#secret-title'),aside=view.querySelector('.aside'),sub=view.querySelector('.sub');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const LINES=["Hi! I live on this board.","Chalk dust gets everywhere.","Psst: try ↑ ↑ ↓ ↓ ← → ← → B A","Ask me about the films.","The Travel globe does a tour…","Have you tried the Food globe?","Shh. Don't tell the CV.","I wrote that heading myself.","I could go for some ramen."];

// the figure: head, body, two arms and two legs, each a group so it can move
const fig=document.createElement('button');
fig.type='button';fig.className='chalky';fig.setAttribute('aria-label','A chalk doodle. Tap it to say hi.');
fig.innerHTML=`<svg viewBox="0 0 60 100" aria-hidden="true"><g class="ck" filter="url(#chalkF)">
  <circle cx="30" cy="14" r="9"/><g class="eyes"><circle cx="27" cy="13" r=".9"/><circle cx="33" cy="13" r=".9"/></g><path class="smile" d="M26.5 17.5q3.5 3 7 0"/>
  <path d="M30 23V58"/><g class="armL"><path d="M30 30L17 47"/></g><g class="armR"><path d="M30 30L43 47"/></g>
  <g class="legL"><path d="M30 58L21 90"/></g><g class="legR"><path d="M30 58L39 90"/></g></g></svg>
  <span class="ck-bubble" aria-live="polite"></span><span class="ck-dust" aria-hidden="true"></span>`;
const ledge=document.createElement('div');ledge.className='ck-ledge';ledge.setAttribute('aria-hidden','true');
sub.after(ledge);view.appendChild(fig);
const bubble=fig.querySelector('.ck-bubble');

let x=0,y=0,face=1,busy=true,timer=0;
const H=()=>fig.offsetHeight||96;
const place=()=>{fig.style.transform=`translate(${x}px,${y}px)`;fig.classList.toggle('left',face<0)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// walk to (tx,ty) at a steady pace
const walk=async(tx,ty,speed=110)=>{
  face=tx<x?-1:1;const d=Math.hypot(tx-x,ty-y),ms=reduce?0:Math.max(250,d/speed*1000);
  fig.style.transition=`transform ${ms}ms linear`;fig.classList.add('walk');x=tx;y=ty;place();
  await sleep(ms);fig.classList.remove('walk');
};
const ledgeY=()=>ledge.offsetTop+ledge.offsetHeight-H()-2;
const ledgeX=()=>ledge.offsetLeft;
const ledgeW=()=>Math.max(0,ledge.offsetWidth-fig.offsetWidth);

// the heading's real text width (not the whole line)
const textBox=()=>{const r=document.createRange();r.selectNodeContents(h2);const b=r.getBoundingClientRect(),v=view.getBoundingClientRect();return {l:b.left-v.left,t:b.top-v.top,w:b.width,h:b.height}};

async function intro(){
  if(reduce){x=ledgeX()+ledgeW()*.7;y=ledgeY();place();fig.classList.add('on');busy=false;return}
  const tb=textBox(),ty=tb.t+tb.h-H()+6;
  h2.style.clipPath='inset(-30% 100% -30% 0)';aside.classList.add('ck-hide');
  x=tb.l-90;y=ty;face=1;fig.style.transition='none';place();fig.classList.add('on');
  await walk(tb.l-10,ty,140);
  // write: the heading appears left to right as the figure moves along it
  fig.classList.add('write');face=-1;place();
  const ms=2400,t0=performance.now();
  await new Promise(done=>{const step=t=>{const p=Math.min(1,(t-t0)/ms);
    h2.style.clipPath=`inset(-30% ${(1-p)*100}% -30% 0)`;x=tb.l-10+tb.w*p+16;fig.style.transition='none';place();
    p<1?requestAnimationFrame(step):done()};requestAnimationFrame(step)});
  h2.style.clipPath='';fig.classList.remove('write');
  // dust off hands
  fig.classList.add('dust');await sleep(900);fig.classList.remove('dust');
  aside.classList.remove('ck-hide');aside.classList.add('ck-pop');
  await sleep(500);
  await walk(Math.min(ledgeX()+ledgeW(),x+40),ledgeY(),160);
  busy=false;idle();
}
// stroll along the ledge now and then
function idle(){
  clearTimeout(timer);if(reduce)return;
  timer=setTimeout(async()=>{
    if(!busy&&fig.offsetParent){busy=true;await walk(ledgeX()+Math.random()*ledgeW(),ledgeY(),70+Math.random()*40);busy=false}
    idle();
  },3500+Math.random()*5000);
}
let last=-1;
fig.addEventListener('click',()=>{
  let i;do i=Math.floor(Math.random()*LINES.length);while(i===last&&LINES.length>1);last=i;
  bubble.textContent=LINES[i];bubble.style.setProperty('--bx','0px');fig.classList.add('talk');
  // keep the bubble inside the board
  const b=bubble.getBoundingClientRect(),v=view.getBoundingClientRect(),pad=8;
  bubble.style.setProperty('--bx',`${Math.round(b.left<v.left+pad?v.left+pad-b.left:b.right>v.right-pad?v.right-pad-b.right:0)}px`);
  if(!busy){fig.classList.add('wave');setTimeout(()=>fig.classList.remove('wave'),1400)}
  clearTimeout(fig._b);fig._b=setTimeout(()=>fig.classList.remove('talk'),3200);
});
// keep it on the ledge if the window changes size
addEventListener('resize',()=>{if(busy)return;x=Math.min(Math.max(x,ledgeX()),ledgeX()+ledgeW());y=ledgeY();fig.style.transition='none';place()});

// start the first time the Welcome tab is actually on screen (fonts loaded, so the heading is measured right)
let started=false;
const check=()=>{if(started)return;if(view.offsetParent&&!view.hidden){started=true;(document.fonts?document.fonts.ready:Promise.resolve()).then(()=>setTimeout(intro,400))}else setTimeout(check,300)};
check();
})();
