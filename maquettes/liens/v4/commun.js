{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const calme=matchMedia('(prefers-reduced-motion:reduce)').matches;
const borne=(x,a,b)=>Math.min(b,Math.max(a,x)),mel=(a,b,t)=>a+(b-a)*t;
const P=[['welcome-party','Welcome Party',5,'Sat',1],['brunch-day-party-june-6','Brunch & Day Party',6,'Sun',0],['sunday-funday','Sunday Funday',6,'Sun',1],['festival-kick-off','Official Festival Kick-Off',7,'Mon',1],['all-white-day','All White Day',8,'Tue',0],['all-white-night','All White Night',8,'Tue',1],['amapiano-vs-afrobeat','Amapiano vs Afrobeat Night',9,'Wed',1],['soca-dancehall-kompa-reggaeton','Soca, Dancehall, Kompa, Reggaeton',10,'Thu',1],['red-flag-party','Red Flag Party',11,'Fri',1],['rnb-day-party','RnB Day Party',12,'Sat',0],['throwback-2000-hits','Throwback 2000 Hits',12,'Sat',1],['brunch-day-party-june-13','Brunch & Day Party',13,'Sun',0],['closing-night','Makena Closing Night',13,'Sun',1]]
 .map(([i,n,j,s,nuit])=>({i:`img/${i}.webp`,n,j,s,nuit,h:nuit?'10 PM – 4 AM':'12 PM – 8 PM',long:n.length>21}));
const V=[{k:'Portimão',i:'img/v-portimao.webp',d:'Jun 5–13, 2027',t:'13 day and night parties',b:'Get tickets',ll:[-8.5,37.1]},{k:'Paris',i:'img/v-paris.webp',d:'Jun 18–22, 2027',t:'Fête de la Musique',b:'Get notified',ll:[2.35,48.9]},{k:'D.C.',i:'img/v-dc.webp',d:'Sep 2–6, 2027',t:'AfroPlusFest',b:'Get notified',ll:[-77,38.9]},{k:'Jamaica',i:'img/v-jamaica.webp',d:'Apr 21–27, 2027',t:'Group trip',b:'Join the list',ll:[-77.3,18.1]}];
const JR=[...new Set(P.map(p=>p.j))],quand=p=>`${p.s}, Jun ${p.j}`;
const tr=(d,x='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${x}>${d}</svg>`;
const WA=tr('<path d="M12 3a9 9 0 0 0-7.800 13.500L3 21l4.600-1.200A9 9 0 1 0 12 3z"/><path d="M9 8.500c0 3.500 3 6.500 6.500 6.500l1-2-2.200-1-1 1c-1.300-.6-2-1.300-2.600-2.600l1-1L10.700 7z" stroke-width="1.500"/>');
const S=[['Instagram',tr('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.600"/><path d="M16.700 7.300h.01"/>')],['TikTok',tr('<path d="M13 4v11.500a3.500 3.500 0 1 1-3.500-3.500M13 4c.3 3 2.200 4.800 5 5"/>')],['Snapchat',tr('<path d="M12 4c3 0 4.500 2 4.500 4.800V11l2 .6-2 1.600c.5 1.800 1.700 2.800 3.500 3.300l-3 1-.6 1.500c-1.800-.4-2.700 1-4.400 1s-2.600-1.400-4.400-1L7 17.500l-3-1c1.800-.5 3-1.500 3.500-3.300l-2-1.600 2-.6V8.800C7.500 6 9 4 12 4z"/>')],['WhatsApp',WA]];
const COEUR=tr('<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>');
const ligne=(i,b,s,e)=>`<a class="press" href="#">${i.startsWith('<')?`<i>${i}</i>`:`<img src="${i}" alt="" loading="lazy">`}<span><b>${b}</b><small>${s}</small></span><em>${e}</em></a>`;
const plus=()=>`<section class="plus"><h2>More places</h2><div class="lg">${V.slice(1).map(v=>ligne(v.i,v.k,`${v.d}, ${v.t}`,v.b)).join('')}</div><h2>Join the group chats</h2><div class="lg">${ligne(WA,'Portimão chat','WhatsApp','Join')}${ligne(WA,'Fête de la Musique chat','WhatsApp','Join')}</div><h2>First party? Get 10% off</h2><form class="mail"><input type="email" required placeholder="your@email.com" aria-label="Email"><button>Get my code</button></form><nav class="soc" aria-label="Social">${S.map(([l,p])=>`<a class="press" href="#" aria-label="${l}">${p}</a>`).join('')}</nav></section>`;
let to;const dit=t=>{const z=$('.toast');z.textContent=t;z.classList.add('on');clearTimeout(to);to=setTimeout(()=>z.classList.remove('on'),1900)};
const vibre=n=>{try{navigator.vibrate&&navigator.vibrate(n)}catch{}};
const toile=c=>{const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);if(c.width!==Math.round(r.width*d)||c.height!==Math.round(r.height*d)){c.width=Math.round(r.width*d);c.height=Math.round(r.height*d)}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);return[x,r.width,r.height]};
const M={};

/*M*/
const pret={};let act=0;
const vue=n=>{if(act)pret[act].off();act=n;$$('.choix button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===n));$$('.tel').forEach(t=>t.classList.toggle('on',t.id==='t'+n));$('.desc').textContent=DE[n];pret[n]??=M[n]();pret[n].on()};
$('.choix').onclick=e=>{const b=e.target.closest('button');if(b){vue(+b.dataset.v);try{history.replaceState(null,'','#'+b.dataset.v)}catch{}}};
document.addEventListener('click',e=>{const t=e.target.closest('.tous');if(t)$('.plus',t.closest('.tel')).scrollIntoView({behavior:calme?'auto':'smooth'});const a=e.target.closest('a');if(a){e.preventDefault();dit('Maquette : ici, le lien s’ouvre')}});
document.addEventListener('dragstart',e=>e.preventDefault());
document.addEventListener('submit',e=>{e.preventDefault();e.target.reset();dit('Maquette : ici, le code part par e-mail')});
vue(/^#[1-5]$/.test(location.hash)?+location.hash[1]:1);
}
