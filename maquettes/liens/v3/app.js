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

/* ───── 1 · Ciel : l'heure du ciel suit la soirée affichée ───── */
M[1]=()=>{const T=$('#t1'),vue=$('.vue',T),bar=$('.barre',T),rail=$('.jours',T);
 vue.innerHTML=`<section class="ouv"><header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena Entertainment</div><button class="tous press">All links</button></header><h1>The most iconic parties of your life</h1><p>Portimão, Jun 5–13, 2027</p><button class="descend press">Start on Saturday night</button></section>${P.map(p=>`<section class="so${p.long?' long':''}"><img src="${p.i}" alt="" loading="lazy"><h2>${p.n}</h2><p>${quand(p)}<br>${p.h}</p></section>`).join('')}${plus()}`;
 rail.insertAdjacentHTML('beforeend',JR.map(j=>`<button data-j="${j}" aria-label="June ${j}">${j}</button>`).join(''));
 const so=$$('.so',T),pl=$('.plus',T);
 const H=[19.6];P.forEach(p=>{let h=(p.j-5)*24+(p.nuit?23:14);H.push(h)});H.push(H.at(-1)+6.4);
 const K=[[0,[14,9,46],[43,20,92],[86,36,122]],[4.8,[24,14,66],[84,34,122],[190,70,120]],[6.5,[66,60,150],[226,104,130],[250,170,110]],[9,[18,98,176],[52,136,204],[130,190,220]],[16,[12,92,176],[38,128,202],[120,186,218]],[18.6,[60,66,150],[208,86,104],[250,160,80]],[20,[56,28,106],[188,44,108],[248,120,72]],[21.6,[26,14,66],[84,28,108],[176,54,118]],[24,[14,9,46],[43,20,92],[86,36,122]]];
 const ciel=h=>{h=((h%24)+24)%24;let i=0;while(K[i+1][0]<h)i++;const a=K[i],b=K[i+1],t=(h-a[0])/(b[0]-a[0]);return[1,2,3].map(n=>a[n].map((v,c)=>Math.round(mel(v,b[n][c],t))))};
 const rgb=(c,a=1)=>`rgba(${c.map(v=>Math.round(v)).join(',')},${a})`,sombre=(c,k)=>c.map(v=>v*k);
 const et=Array.from({length:110},(_,i)=>[Math.abs(Math.sin(i*127.1)*43758.5)%1,(Math.abs(Math.sin(i*311.7)*24634.6)%1)*.8,.6+((i*.271)%1)*1.3,i]);
 let h=H[0],ids=[],cur=-2;
 const mes=()=>{ids=[0,...so.map(s=>s.offsetTop+s.offsetHeight/2-vue.clientHeight*.47),pl.offsetTop-60]};
 const lire=()=>{const y=vue.scrollTop;let i=0;while(i<ids.length-2&&ids[i+1]<=y)i++;const t=borne((y-ids[i])/(ids[i+1]-ids[i]||1),0,1);
  const c=y>pl.offsetTop-vue.clientHeight*.55?-1:borne(t>.5?i:i-1,-1,P.length-1);if(c!==cur){cur=c;const p=P[c];bar.innerHTML=`<span class="neuf"><b>${p?p.n:'Makena in Portimão'}</b><small>${p?quand(p)+', '+p.h:'13 parties, tickets on sale'}</small></span><em>${p?'from €15':'Get tickets'}</em>`;
   const j=p?p.j:5;rail.querySelector('i').style.transform=`translateY(${JR.indexOf(j)*44}px)`;$$('button',rail).forEach(b=>b.setAttribute('aria-current',+b.dataset.j===j));rail.style.opacity=p?1:0;rail.style.pointerEvents=p?'':'none'}
  so.forEach((s,k)=>{const d=(y-ids[k+1])/vue.clientHeight;if(Math.abs(d)<1.2&&!calme)s.firstChild.style.transform=`translateY(${d*46}px) scale(${1-Math.min(.12,Math.abs(d)*.12)})`});
  const e=t*t*(3-2*t);return mel(H[i],H[i+1],e)};
 const c=$('canvas',T);
 const dess=ms=>{const but=lire();h+=(but-h)*(calme?1:.12);const [x,w,ht]=toile(c),sk=ciel(h),hr=((h%24)+24)%24,hz=ht*.74;
  let g=x.createLinearGradient(0,0,0,hz);g.addColorStop(0,rgb(sk[0]));g.addColorStop(.62,rgb(sk[1]));g.addColorStop(1,rgb(sk[2]));x.fillStyle=g;x.fillRect(0,0,w,hz+1);
  const nuit=borne(hr<12?(6.4-hr)/2:(hr-19.8)/2,0,1);
  if(nuit>0){x.fillStyle='#fff';for(const[a,b,r,n]of et){x.globalAlpha=nuit*(.35+.5*Math.abs(Math.sin(ms/1300+n)));x.beginPath();x.arc(a*w,b*hz,r,0,7);x.fill()}x.globalAlpha=1}
  const astre=(t,r,col,halo,a)=>{if(t<-.12||t>1.12)return null;const X=mel(w*.06,w*.94,t),Y=hz-Math.sin(Math.PI*t)*hz*.8+(t<0||t>1?26:0);const G=x.createRadialGradient(X,Y,r*.5,X,Y,r*4.6);G.addColorStop(0,halo);G.addColorStop(1,halo.replace(/[\d.]+\)$/,'0)'));x.fillStyle=G;x.fillRect(0,0,w,hz);x.fillStyle=col;x.beginPath();x.arc(X,Y,r,0,7);x.fill();return[X,Y,a]};
  const s1=astre((hr-6)/14.8,46,hr>17.5||hr<8?'#FFD977':'#FFF6D8','rgba(255,214,120,.55)',.75);
  const tn=((hr-20.4+24)%24)/9.4;let s2=null;if(tn<=1.1){s2=astre(tn,30,'#FFF3DC','rgba(255,236,214,.3)',.5);if(s2){x.fillStyle='rgba(214,190,190,.35)';for(const[a,b,r]of[[-9,-6,7],[8,8,5],[10,-12,3.500]]){x.beginPath();x.arc(s2[0]+a,s2[1]+b,r,0,7);x.fill()}}}
  x.save();x.beginPath();x.rect(0,hz,w,ht-hz);x.clip();g=x.createLinearGradient(0,hz,0,ht);g.addColorStop(0,rgb(sombre(sk[1],.62)));g.addColorStop(1,rgb(sombre(sk[0],.62)));x.fillStyle=g;x.fillRect(0,hz,w,ht-hz);
  for(const s of[s1,s2])if(s){x.fillStyle=s===s1?'#FFDf94':'#FFEEDD';for(let i=0;i<22;i++){const y=hz+3+i*i*.42+i*2.4;if(y>ht)break;const l=(26+i*5)*(.55+.45*Math.sin(ms/520+i*1.7));x.globalAlpha=s[2]*(1-i/24)*.8;x.beginPath();x.roundRect(s[0]-l/2+Math.sin(ms/800+i)*5,y,Math.max(4,l),2.6,2);x.fill()}}
  x.globalAlpha=1;x.restore();
  const ro=rgb(sombre(sk[1],.4));x.fillStyle=ro;x.beginPath();x.moveTo(w*.66,hz+7);x.lineTo(w*.685,hz-34);x.quadraticCurveTo(w*.7,hz-58,w*.735,hz-56);x.lineTo(w*.75,hz-30);x.quadraticCurveTo(w*.765,hz-8,w*.775,hz+7);x.closePath();x.fill();
  x.beginPath();x.moveTo(w*.82,hz+9);x.lineTo(w*.835,hz-70);x.quadraticCurveTo(w*.9,hz-104,w+4,hz-98);x.lineTo(w+4,hz+9);x.closePath();x.fill();
  x.beginPath();x.moveTo(-2,hz+6);x.lineTo(-2,hz-30);x.quadraticCurveTo(w*.08,hz-34,w*.13,hz-12);x.lineTo(w*.19,hz+6);x.closePath();x.fill()};
 let id=0;const boucle=ms=>{dess(ms);if(!calme)id=requestAnimationFrame(boucle)};
 const va=i=>vue.scrollTo({top:ids[i],behavior:calme?'auto':'smooth'});
 $('.descend',T).onclick=()=>va(1);rail.onclick=e=>{const b=e.target.closest('button');if(b)va(1+P.findIndex(p=>p.j===+b.dataset.j))};
 if(calme)vue.addEventListener('scroll',()=>dess(0));addEventListener('resize',()=>{if(T.classList.contains('on')){mes();calme&&dess(0)}});
 return{on(){mes();cancelAnimationFrame(id);id=requestAnimationFrame(boucle)},off(){cancelAnimationFrame(id)}}};

/* ───── 2 · Globe ───── */
M[2]=()=>{const T=$('#t2'),vue=$('.vue',T),c=$('canvas',T),R=Math.PI/180;vue.insertAdjacentHTML('beforeend',plus());
 $('.villes',T).innerHTML=V.map((v,i)=>`<button data-i="${i}">${v.k}</button>`).join('');
 const v3=(lo,la)=>[Math.cos(la*R)*Math.sin(lo*R),Math.sin(la*R),Math.cos(la*R)*Math.cos(lo*R)];
 const D=[];for(let i=0;i<DOTS.length;i+=2)D.push(v3(DOTS[i],DOTS[i+1]));const PV=V.map(v=>v3(...v.ll));
 let lo=-60,la=12,blo=8.5,bla=28,vx=0,tenu=null,cv=0,arc=null,ar0=0,id=0,pins=[];
 const choisir=i=>{const de=cv;cv=i;const t=-V[i].ll[0];blo=lo+((((t-lo)%360)+540)%360-180);bla=borne(V[i].ll[1]-8,-10,45);vx=0;arc=de===i?null:[PV[de],PV[i]];ar0=performance.now();
  $$('.villes button',T).forEach((b,k)=>b.setAttribute('aria-pressed',k===i));const v=V[i],f=$('.fiche',T);f.scrollLeft=0;
  f.innerHTML=i?`<a class="vg large press" style="--i:0" href="#"><img src="${v.i}" alt=""><span><b>${v.k}</b>${v.d}<br>${v.t}</span></a>`:P.map((p,k)=>`<a class="vg press" style="--i:${Math.min(k,4)}" href="#"><img src="${p.i}" alt=""><em>${p.s} ${p.j}</em><span><b>${p.n}</b>${p.h}<br>from €15</span></a>`).join('');
  $('.go',T).innerHTML=i?`<span>${v.b}</span><span>${v.d.split(',')[0]}</span>`:'<span>All 13 parties</span><span>from €15</span>';calme&&(lo=blo,la=bla,dess(0))};
 const dess=ms=>{if(!tenu){if(Math.abs(vx)>.02){blo+=vx;vx*=.95}lo+=(blo-lo)*.07;la+=(bla-la)*.07}
  const [x,w,h]=toile(c),r=Math.min(w*.43,h*.49),X=w/2,Y=h/2,cl=Math.cos(lo*R),sl=Math.sin(lo*R),ca=Math.cos(la*R),sa=Math.sin(la*R);
  const pj=(p,k=1)=>{const a=p[0]*cl+p[2]*sl,z=-p[0]*sl+p[2]*cl,b=p[1]*ca-z*sa,z2=p[1]*sa+z*ca;return[X+a*r*k,Y-b*r*k,z2]};
  x.clearRect(0,0,w,h);x.fillStyle='#0B3B2E';x.beginPath();x.arc(X,Y,r,0,7);x.fill();let g=x.createRadialGradient(X-r*.4,Y-r*.5,r*.1,X,Y,r);g.addColorStop(0,'#1f7a5c');g.addColorStop(.6,'#1f7a5c33');g.addColorStop(1,'#1f7a5c00');x.fillStyle=g;x.fill();
  x.fillStyle='#F9C22E';for(const p of D){const q=pj(p);if(q[2]<.04)continue;x.globalAlpha=.35+q[2]*.65;x.beginPath();x.arc(q[0],q[1],.7+q[2]*1.500*r/170,0,7);x.fill()}x.globalAlpha=1;
  if(arc){const t=calme?1:borne((ms-ar0)/1300,0,1),[a,b]=arc,dt=Math.acos(borne(a[0]*b[0]+a[1]*b[1]+a[2]*b[2],-1,1)),hc=.1+dt*.16;x.strokeStyle='#fff';x.lineWidth=3;x.lineCap='round';x.beginPath();let nv=1,q;for(let i=0;i<=48*t;i++){const u=i/48,k1=Math.sin((1-u)*dt)/Math.sin(dt),k2=Math.sin(u*dt)/Math.sin(dt);q=pj([0,1,2].map(n=>a[n]*k1+b[n]*k2),1+Math.sin(u*Math.PI)*hc);if(q[2]<-.1){nv=1;continue}nv?x.moveTo(q[0],q[1]):x.lineTo(q[0],q[1]);nv=0}x.stroke();if(q&&t<1){x.fillStyle='#fff';x.beginPath();x.arc(q[0],q[1],6,0,7);x.fill()}}
  pins=[];for(const i of[0,1,2,3].filter(k=>k!==cv).concat(cv)){const q=pj(PV[i]);if(q[2]<.08)continue;const on=i===cv,u=(ms/1600)%1;if(on&&!calme){x.strokeStyle='#E5247B';x.lineWidth=3;x.globalAlpha=1-u;x.beginPath();x.arc(q[0],q[1],9+u*26,0,7);x.stroke();x.globalAlpha=1}x.fillStyle='#fff';x.beginPath();x.arc(q[0],q[1],on?11:8,0,7);x.fill();x.fillStyle='#E5247B';x.beginPath();x.arc(q[0],q[1],on?7:5,0,7);x.fill();
   if(on){x.font='700 16px "DM Sans"';const l=x.measureText(V[i].k).width+22;x.fillStyle='#fff';x.beginPath();x.roundRect(q[0]-l/2,q[1]-48,l,30,15);x.fill();x.fillStyle='#0B3B2E';x.textAlign='center';x.fillText(V[i].k,q[0],q[1]-27.500)}pins[i]=q}};
 const boucle=ms=>{dess(ms);if(!calme)id=requestAnimationFrame(boucle)};
 c.onpointerdown=e=>{tenu={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY};c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(!tenu)return;const dx=e.clientX-tenu.x,dy=e.clientY-tenu.y;tenu.x=e.clientX;tenu.y=e.clientY;lo+=dx*.38;la=borne(la+dy*.3,-40,60);blo=lo;bla=la;vx=dx*.38;calme&&dess(0)};
 c.onpointerup=e=>{if(!tenu)return;const b=Math.hypot(e.clientX-tenu.x0,e.clientY-tenu.y0)<8;tenu=null;if(b){const r=c.getBoundingClientRect();let m=1e9,k=-1;pins.forEach((q,i)=>{if(!q)return;const d=Math.hypot(q[0]-e.clientX+r.left,q[1]-e.clientY+r.top);if(d<m){m=d;k=i}});if(m<36)choisir(k)}};
 c.onpointercancel=()=>tenu=null;$('.villes',T).onclick=e=>{const b=e.target.closest('button');if(b)choisir(+b.dataset.i)};choisir(0);
 return{on(){cancelAnimationFrame(id);id=requestAnimationFrame(boucle)},off(){cancelAnimationFrame(id)}}};

/* ───── 3 · Billets ───── */
M[3]=()=>{const T=$('#t3'),vue=$('.vue',T),tb=$('.table',T);vue.insertAdjacentHTML('beforeend',plus());
 $('.jr',T).innerHTML=JR.map(j=>`<button data-j="${j}"><b>${j}</b>${P.find(p=>p.j===j).s}</button>`).join('');
 const TIR=tr('<path d="M12 4v14M6 12l6 6 6-6"/>');let n=0,cartes=[],id=0,rx=0,ry=0,brx=0,bry=0,g=null,ret=false;
 const faire=i=>{const p=P[i],d=document.createElement('div');d.className='bil';d.dataset.i=i;d.innerHTML=`<div class="face av"><div class="corps${p.long?' long':''}"><img src="${p.i}" alt=""><div class="foil"></div><div class="txt"><h2>${p.n}</h2><p>${quand(p)}, ${p.h}</p></div></div><a class="talon" href="#" data-t><span><b>from €15</b><small>Pull down to get tickets</small></span>${TIR}</a></div><div class="face dos"><div class="corps"><h2>${p.n}</h2><dl><div><dt>When</dt><dd>${quand(p)}, 2027</dd></div><div><dt>Doors</dt><dd>${p.h}</dd></div><div><dt>Where</dt><dd>Portimão, Portugal</dd></div><div><dt>Age</dt><dd>18 and over</dd></div></dl></div><a class="talon" href="#"><span><b>See the party</b><small>Photos, prices, venue</small></span>${tr('<path d="M5 12h14M13 6l6 6-6 6"/>')}</a></div>`;return d};
 const pose=()=>{cartes.forEach((c,k)=>{c.style.zIndex=9-k;c.style.transform=k?`translate3d(0,${k*9}px,${-k*70}px) rotate(${k===1?4.500:-5}deg)`:'';c.style.opacity=k>2?0:1;c.inert=k>0});const j=P[n].j;$$('.jr button',T).forEach(b=>b.setAttribute('aria-pressed',+b.dataset.j===j));ret=false;brx=bry=0};
 const remplir=()=>{tb.innerHTML='';cartes=[0,1,2,3].map(k=>faire((n+k)%P.length));cartes.slice().reverse().forEach(c=>tb.append(c));pose()};
 const suite=s=>{const c=cartes[0];c.classList.remove('prend');if(s>0){cartes.shift();n=(n+1)%P.length;const z=faire((n+3)%P.length);z.style.opacity=0;z.style.transform='translate3d(0,27px,-210px)';tb.prepend(z);cartes.push(z);c.style.transform='translateX(-130%) rotate(-18deg)';c.style.opacity=0;c.inert=true;setTimeout(()=>c.remove(),500)}else{n=(n-1+P.length)%P.length;const z=faire(n);z.style.transform='translateX(-130%) rotate(-18deg)';tb.append(z);z.offsetWidth;cartes.unshift(z);const f=cartes.pop();f.remove()}vibre(8);requestAnimationFrame(pose)};
 const dechire=t=>{t.classList.remove('prend');t.classList.add('part');vibre([12,30,18]);const r=t.getBoundingClientRect(),o=T.getBoundingClientRect();if(!calme)for(let i=0;i<26;i++){const q=document.createElement('i');q.className='confet';q.style.cssText=`left:${r.left-o.left+Math.random()*r.width}px;top:${r.top-o.top}px;background:${['#FFB3D9','#fff','#FFE66B','#5FF0FF'][i%4]}`;T.append(q);q.animate([{transform:'none'},{transform:`translate(${(Math.random()-.5)*240}px,${-60-Math.random()*190}px) rotate(${Math.random()*500}deg)`,offset:.4,easing:'ease-in'},{transform:`translate(${(Math.random()-.5)*330}px,420px) rotate(900deg)`,opacity:0}],{duration:1300+Math.random()*500,easing:'cubic-bezier(.2,.8,.4,1)'}).onfinish=()=>q.remove()}
  dit('Maquette : ici, la billetterie s’ouvre');setTimeout(()=>{t.style.transform='';t.style.transition='none';t.classList.remove('part');t.offsetWidth;t.style.transition=''},1500)};
 tb.addEventListener('pointerdown',e=>{const c=cartes[0];if(!c.contains(e.target)||(e.button))return;g={x:e.clientX,y:e.clientY,t:e.target.closest('[data-t]'),c,m:0,id:e.pointerId}});
 addEventListener('pointermove',e=>{if(!T.classList.contains('on')||!g)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.m&&Math.hypot(dx,dy)<7)return;if(!g.m){g.m=g.t&&dy>Math.abs(dx)?'tire':'glisse'}
  if(g.m==='tire'){const k=borne(dy,0,120);g.t.classList.add('prend');g.t.style.transform=`translateY(${k*.6}px) rotate(${k*.09}deg)`;g.k=k}
  else{g.c.classList.add('prend');g.dx=dx;g.c.style.transform=`translateX(${dx}px) rotate(${dx*.06}deg) rotateY(${ret?180:0}deg)`}});
 const lache=e=>{if(!g)return;const q=g;g=null;if(q.m==='tire'){if(e.type==='pointerup'&&q.k>56)dechire(q.t);else{q.t.classList.remove('prend');q.t.style.transform=''}}else if(q.m==='glisse'){q.c.classList.remove('prend');if(e.type==='pointerup'&&Math.abs(q.dx)>70)suite(q.dx<0?1:-1),q.dx>0&&(q.c.style.transform='');else q.c.style.transform=ret?'rotateY(180deg)':''}if(q.m)q.c.dataset.sc=performance.now()};
 addEventListener('pointerup',lache);addEventListener('pointercancel',lache);
 tb.addEventListener('click',e=>{const c=cartes[0];if(performance.now()-(c.dataset.sc||-999)<350||!e.target.closest('.bil')){e.preventDefault();e.stopPropagation();return}const t=e.target.closest('.talon');if(t){if(t.dataset.t!==undefined){e.preventDefault();e.stopPropagation();dechire(t)}return}ret=!ret;c.style.transform=ret?'rotateY(180deg)':''});
 T.addEventListener('pointermove',e=>{const r=tb.getBoundingClientRect();bry=borne((e.clientX-r.left)/r.width-.5,-.5,.5)*16;brx=-borne((e.clientY-r.top)/r.height-.5,-.5,.5)*12});
 $('.jr',T).onclick=e=>{const b=e.target.closest('button');if(b){n=P.findIndex(p=>p.j===+b.dataset.j);remplir()}};
 const boucle=ms=>{const c=cartes[0],ox=Math.sin(ms/1500)*5,oy=Math.cos(ms/1900)*3.500;rx+=(brx+oy-rx)*.07;ry+=(bry+ox-ry)*.07;if(c){const a=$('.av',c);a.style.transform=`rotateX(${rx}deg) rotateY(${ry}deg)`;const f=$('.foil',c);f.style.setProperty('--fx',ry*2.400+'%');f.style.setProperty('--fy',rx*2+'%');f.style.setProperty('--fo',.18+Math.abs(ry)*.028)}if(!calme)id=requestAnimationFrame(boucle)};
 remplir();return{on(){cancelAnimationFrame(id);id=requestAnimationFrame(boucle)},off(){cancelAnimationFrame(id);g=null}}};

/* ───── 4 · Vinyle ───── */
M[4]=()=>{const T=$('#t4'),vue=$('.vue',T),pl=$('.plat',T),tour=$('.tour',T),nom=$('.nom',T),bras=$('.bras',T),PAS=360/P.length;vue.insertAdjacentHTML('beforeend',plus());
 tour.innerHTML=P.map((p,k)=>`<button style="--k:${k}" aria-label="${p.n}, June ${p.j}"><img src="${p.i}" alt=""></button>`).join('');const bt=$$('button',tour);
 let a=0,but=0,v=0,g=null,cur=-1,id=0,sc=0;
 const montre=()=>{const k=((Math.round(-a/PAS)%P.length)+P.length)%P.length;if(k!==cur){cur=k;const p=P[k];nom.className='nom'+(p.long?' long':'');nom.innerHTML=`<div class="neuf"><h1>${p.n}</h1><p>${quand(p)}, ${p.h}</p></div>`;bt.forEach((b,i)=>b.classList.toggle('la',i===k));vibre(6)}
  bt.forEach((b,i)=>{let d=((i*PAS+a)%360+540)%360-180;b.style.setProperty('--s',(1+.3*Math.max(0,1-Math.abs(d)/PAS)).toFixed(3))});tour.style.transform=`rotate(${a}deg)`};
 const boucle=()=>{if(!g){if(Math.abs(v)>.25){a+=v;v*=.955;but=Math.round(a/PAS)*PAS}else{v=0;a+=(but-a)*(calme?1:.13)}}bras.classList.toggle('leve',!!g||Math.abs(but-a)>3||v!==0);montre();id=requestAnimationFrame(boucle)};
 const ang=e=>{const r=$('.dis',T).getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI};
 pl.addEventListener('pointerdown',e=>{if(e.target.closest('.flq')||e.button)return;g={p:ang(e),x:e.clientX,m:0};v=0});
 addEventListener('pointermove',e=>{if(!g)return;if(!g.m&&Math.abs(e.clientX-g.x)<6)return;const p=ang(e);let d=p-g.p;d=(d+540)%360-180;if(!g.m){g.m=1;g.p=p;return}g.p=p;a+=d;v=v*.5+d*.5;sc=performance.now()});
 const lache=()=>{if(!g)return;g=null;but=Math.round(a/PAS)*PAS;v=borne(v,-9,9)};addEventListener('pointerup',lache);addEventListener('pointercancel',lache);
 const pas=n=>{v=0;but=Math.round(but/PAS)*PAS-n*PAS};const[f1,f2]=$$('.flq',T);f1.onclick=()=>pas(-1);f2.onclick=()=>pas(1);
 tour.onclick=e=>{const b=e.target.closest('button');if(!b||performance.now()-sc<250)return;let d=((bt.indexOf(b)*PAS+a)%360+540)%360-180;v=0;but=Math.round((a-d)/PAS)*PAS};
 return{on(){cancelAnimationFrame(id);id=requestAnimationFrame(boucle)},off(){cancelAnimationFrame(id);g=null}}};

/* ───── 5 · Reels ───── */
M[5]=()=>{const T=$('#t5'),vue=$('.vue',T),sem=$('.sem',T),fe=$('.feuille',T),mes=new Set;let cv=0,io;
 $('.tabs',T).innerHTML=V.map((v,i)=>`<button data-i="${i}">${v.k}</button>`).join('');
 const PART=tr('<path d="M12 15V4M8 7.500 12 4l4 3.500M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>');
 const rl=(i,n,p,b,e,k)=>`<article class="rl" data-k="${k}"><img src="${i}" alt="" loading="lazy"><div class="act">${k<0?'':`<button data-c aria-pressed="${mes.has(k)}"><i>${COEUR}</i>I’m in</button>`}<button data-p><i>${PART}</i>Share</button><button data-l><i>${tr('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500"/>')}</i>Links</button></div><div class="bas${n.length>21?' long':''}"><h2>${n}</h2><p>${p}</p><a class="press" href="#"><span>${b}</span><span>${e}</span></a></div></article>`;
 const fil=i=>{cv=i;$$('.tabs button',T).forEach((b,k)=>b.setAttribute('aria-pressed',k===i));vue.innerHTML=(i?rl(V[i].i,V[i].k,`${V[i].d}<br>${V[i].t}`,V[i].b,V[i].d.split(',')[0],-1):P.map((p,k)=>rl(p.i,p.n,`${quand(p)}<br>${p.h}`,'Get tickets','from €15',k)).join(''))+plus();vue.scrollTop=0;io&&io.disconnect();io=new IntersectionObserver(L=>L.forEach(e=>e.target.classList.toggle('vit',e.isIntersecting)),{root:vue,threshold:.6});$$('.rl',vue).forEach(r=>io.observe(r))};
 const garde=(k,on)=>{on?mes.add(k):mes.delete(k);const b=$(`[data-k="${k}"] [data-c]`,vue);b&&b.setAttribute('aria-pressed',on);$('b',sem).textContent=mes.size;sem.classList.remove('saut');sem.offsetWidth;sem.classList.add('saut');vibre(10)};
 const eclat=(r,x,y)=>{const o=r.getBoundingClientRect(),d=document.createElement('div');d.className='coeur';d.style.left=x-o.left+'px';d.style.top=y-o.top+'px';d.innerHTML=COEUR.replace('fill="none"','fill="currentColor"');r.append(d);setTimeout(()=>d.remove(),950)};
 let der=0;vue.addEventListener('click',e=>{const r=e.target.closest('.rl');if(!r)return;const k=+r.dataset.k;if(e.target.closest('[data-c]'))return garde(k,!mes.has(k));if(e.target.closest('[data-p]'))return dit('Maquette : ici, le partage s’ouvre');if(e.target.closest('[data-l]'))return $('.plus',vue).scrollIntoView({behavior:'smooth'});if(e.target.closest('a'))return;const t=performance.now();if(t-der<320&&k>=0){eclat(r,e.clientX,e.clientY);garde(k,true)}der=t});
 vue.addEventListener('scroll',()=>$('.sur',T).classList.toggle('plein',$('.plus',vue).getBoundingClientRect().top<vue.getBoundingClientRect().top+130),{passive:true});$('.tabs',T).onclick=e=>{const b=e.target.closest('button');if(b)fil(+b.dataset.i)};
 const ferme=()=>{fe.classList.add('off');sem.focus({preventScroll:true})};
 sem.onclick=()=>{const L=[...mes].sort((a,b)=>a-b).map(k=>P[k]);$('div',fe).innerHTML=`<h2>${L.length?'My week':'Your week is empty'}</h2><p>${L.length?'The parties you’re in for.':'Tap the heart on a party, or double-tap the photo, to add it here.'}</p><div class="lg">${L.map(p=>ligne(p.i,p.n,`${quand(p)}, ${p.h}`,'from €15')).join('')}</div>${L.length?`<a class="go press" href="#">Get tickets for ${L.length} ${L.length>1?'parties':'party'}</a>`:''}<button class="fer">Keep looking</button>`;fe.classList.remove('off');$('.fer',fe).onclick=ferme;$('.fer',fe).focus({preventScroll:true})};
 fe.onclick=e=>{if(e.target===fe)ferme()};fe.onkeydown=e=>{if(e.key==='Escape')ferme()};fil(0);return{on(){},off(){}}};

const DE={1:'Chaque soirée a son heure. Tu descends : le soleil se lève, se couche, les étoiles sortent. Le bouton du bas suit la soirée affichée.',2:'Un vrai globe à faire tourner. Tu touches une ville, il vole jusqu’à elle et ses soirées arrivent.',3:'Un paquet de billets brillants. Glisse pour changer, touche pour retourner, tire le talon pour acheter.',4:'Les couleurs de ton Linktree. Le disque tourne sous le doigt, la soirée sous l’aiguille s’affiche.',5:'Plein écran, comme TikTok. Double-toucher ajoute la soirée à « My week », puis un seul bouton pour tout prendre.'};
const pret={};let act=0;
const vue=n=>{if(act)pret[act].off();act=n;$$('.choix button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===n));$$('.tel').forEach(t=>t.classList.toggle('on',t.id==='t'+n));$('.desc').textContent=DE[n];pret[n]??=M[n]();pret[n].on()};
$('.choix').onclick=e=>{const b=e.target.closest('button');if(b){vue(+b.dataset.v);try{history.replaceState(null,'','#'+b.dataset.v)}catch{}}};
document.addEventListener('click',e=>{const t=e.target.closest('.tous');if(t)$('.plus',t.closest('.tel')).scrollIntoView({behavior:calme?'auto':'smooth'});const a=e.target.closest('a');if(a){e.preventDefault();dit('Maquette : ici, le lien s’ouvre')}});
document.addEventListener('dragstart',e=>e.preventDefault());
document.addEventListener('submit',e=>{e.preventDefault();e.target.reset();dit('Maquette : ici, le code part par e-mail')});
vue(/^#[1-5]$/.test(location.hash)?+location.hash[1]:1);
}
