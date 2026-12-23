const FERM=tr('<path d="M6 6l12 12M18 6 6 18"/>'),SOL=tr('<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>','class="so"'),LUN=tr('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" fill="currentColor"/>','class="lu"'),BIL=tr('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 3"/>');
const COURT=['Welcome Party','Brunch & Day','Sunday Funday','Official Kick-Off','All White Day','All White Night','Amapiano v Afro','Soca & Dancehall','Red Flag Party','RnB Day Party','Throwback 2000','Brunch & Day','Closing Night'];
const MUS=[[],[],[],[],[],[],['Amapiano','Afrobeat'],['Soca','Dancehall','Kompa','Reggaeton'],[],['RnB'],['2000s hits'],[],[]];
/* une case devient un panneau plein écran, et y retourne */
const panneau=(T,src,html,style='')=>{const o=T.getBoundingClientRect(),r=src.getBoundingClientRect(),d=document.createElement('div');d.className='pan';d.style.cssText=style;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.innerHTML=`<button class="fer press" aria-label="Close">${FERM}</button>${html}`;T.append(d);
 const de=`inset(${Math.max(0,r.top-o.top)}px ${o.right-r.right}px ${Math.max(0,o.bottom-r.bottom)}px ${r.left-o.left}px round 28px)`,t={duration:calme?1:520,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'};
 d.animate([{clipPath:de},{clipPath:'inset(0 0 0 0 round 0)'}],t);const f=$('.fer',d);f.focus({preventScroll:true});$('.vue',T).inert=true;
 const ferme=()=>{$('.vue',T).inert=false;d.animate([{clipPath:'inset(0 0 0 0 round 0)'},{clipPath:de}],{...t,duration:calme?1:340}).onfinish=()=>d.remove();src.focus({preventScroll:true})};f.onclick=ferme;d.onkeydown=e=>{if(e.key==='Escape')ferme()};return d};
const fiche=p=>`<div class="ph"><img src="${p.i}" alt=""></div><div class="in"><h2>${p.n}</h2><p>${quand(p)}, 2027<br>${p.h}<br>Portimão, 18 and over</p><a class="go press" href="#"><span>Get tickets</span><span>from €15</span></a></div>`;
const ficheV=v=>`<div class="ph"><img src="${v.i}" alt=""></div><div class="in"><h2>${v.k}</h2><p>${v.d}<br>${v.t}</p><a class="go press" href="#"><span>${v.b}</span></a></div>`;
const toutes=()=>`<div class="in"><h2 style="padding-right:60px">13 parties in Portimão</h2><p>Jun 5–13, 2027, from €15</p><div class="lg">${P.map(p=>ligne(p.i,p.n,`${quand(p)}, ${p.h}`,'€15')).join('')}</div><a class="go press" href="#"><span>Get tickets</span><span>from €15</span></a></div>`;

/* ───── 1 · Tableau ───── */
M[1]=()=>{const T=$('#t1'),vue=$('.vue',T);
 vue.innerHTML=`<header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena Entertainment</div><button class="tous press">All links</button></header><div class="vil" role="group" aria-label="City">${V.map((v,i)=>`<button data-i="${i}">${v.k}</button>`).join('')}</div><div class="tab"></div><div class="pied"><span>${SOL} Day, 12–8 PM</span><span>${LUN} Night, 10 PM–4 AM</span><span>From €15</span></div>${plus()}`;
 const tab=$('.tab',T),cel=n=>'<i> </i>'.repeat(n);let id=0,L=[],ville=0;
 const AL='ABCDEFGHIJKLMNOPRSTUVY0123456789';
 const tourne=()=>{clearInterval(id);let t=0;const I=$$('.lig i',tab).map((c,k)=>({c,b:c.dataset.b,f:calme?0:3+Math.floor((k%22)*.42+Math.floor(k/22)*.9+Math.random()*4)}));
  const pas=()=>{let reste=0;for(const x of I){if(x.ok)continue;if(t>=x.f){x.c.textContent=x.b;x.c.style.transform='';x.ok=1}else{reste=1;if(x.b!==' '||t<4){x.c.textContent=AL[Math.random()*AL.length|0];x.c.style.transform=t%2?'scaleY(.72)':''}}}t++;if(!reste)clearInterval(id)};pas();if(!calme)id=setInterval(pas,55)};
 const met=i=>{ville=i;$$('.vil button',T).forEach((b,k)=>b.setAttribute('aria-pressed',k===i));const v=V[i];
  const R=i?[{d:v.d.slice(0,3)+v.d.match(/\d+/)[0].padStart(2),n:v.t.length>17?'Fête Musique':v.t,p:'   ',a:`${v.k}, ${v.d}`,im:v.i,t:v.t,s:v.d,b:v.b}]:P.map((p,k)=>({d:p.s+String(p.j).padStart(2),n:COURT[k],p:'€15',a:`${p.n}, ${quand(p)}, ${p.h}, from €15`,im:p.i,t:p.n,s:`${quand(p)}, ${p.h}`,b:'Get tickets',nuit:p.nuit}));
  const sp=(s,n)=>[...s.toUpperCase().padEnd(n).slice(0,n)].map(c=>`<i data-b="${c}"> </i>`).join('');
  tab.innerHTML=R.map((r,k)=>`<button class="lig" aria-expanded="${!!i}" aria-label="${r.a}"><span aria-hidden="true">${sp(r.d,5)}</span><span aria-hidden="true">${sp(r.n,17)}</span>${i?'':r.nuit?LUN:SOL}</button><div class="dep${i?' ouv':''}"${i?'':' inert'}><div><a href="#"${i?' style="height:380px"':''}><img src="${r.im}" alt="" loading="lazy"><b>${r.t}<small>${r.s}</small></b><em>${r.b}</em></a></div></div>`).join('');tourne()};
 tab.onclick=e=>{const b=e.target.closest('.lig');if(!b||ville)return;const on=b.getAttribute('aria-expanded')!=='true';$$('.lig',tab).forEach(x=>{const o=x===b&&on;x.setAttribute('aria-expanded',o);x.nextElementSibling.classList.toggle('ouv',o);x.nextElementSibling.inert=!o});if(on)setTimeout(()=>b.nextElementSibling.scrollIntoView({block:'nearest',behavior:calme?'auto':'smooth'}),calme?0:380)};
 $('.vil',T).onclick=e=>{const b=e.target.closest('button');if(b)met(+b.dataset.i)};
 return{on(){met(ville)},off(){clearInterval(id)}}};

/* ───── 2 · Bento ───── */
M[2]=()=>{const T=$('#t2'),vue=$('.vue',T),g=[0,3,6,8,12];let id=0,k=0;
 vue.innerHTML=`<header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena Entertainment</div><button class="tous press">All links</button></header><div class="ben"><button class="g l" data-o="p">${g.map((n,i)=>`<img class="${i?'':'v'}" src="${i?P[n].i:'img/v-portimao.webp'}" alt="">`).join('')}<span class="tx"><span><b>Portimão</b>Jun 5–13, 2027</span><em>Get tickets</em></span></button>
 <button class="cal" data-o="p"><b>All 13 parties</b><div>${JR.map(j=>`<i>${j}</i>`).join('')}<i>June</i></div></button><button class="g" data-o="1"><img src="${V[1].i}" alt=""><span class="tx"><b>Paris</b>Jun 18–22, Fête de la Musique</span></button>
 ${[2,3].map(i=>`<button class="g d2" data-o="${i}"><img src="${V[i].i}" alt=""><span class="tx"><b>${V[i].k}</b>${V[i].d.split(',')[0]}</span></button>`).join('')}<a class="pas d2" href="#">${BIL}<span class="tx"><b>Passes</b>One pass, more parties</span></a>
 <button class="wa" data-o="w">${WA}<span><b>Group chats</b>WhatsApp</span></button><button class="off" data-o="m"><strong>10%</strong><span>off your first party</span></button><nav aria-label="Social">${S.map(([l,p])=>`<a class="press" href="#" aria-label="${l}">${p}</a>`).join('')}</nav></div>${plus()}`;
 $('.ben',T).onclick=e=>{const b=e.target.closest('[data-o]');if(!b)return;const o=b.dataset.o;
  panneau(T,b,o==='p'?toutes():o==='w'?`<div class="in"><h2>Group chats</h2><p>Meet the crew before you land.</p><div class="lg">${ligne(WA,'Portimão chat','WhatsApp','Join')}${ligne(WA,'Fête de la Musique chat','WhatsApp','Join')}</div></div>`:o==='m'?`<div class="in"><h2>10% off your first party</h2><p>We’ll send the code to your inbox.</p><form class="mail"><input type="email" required placeholder="your@email.com" aria-label="Email"><button>Get my code</button></form></div>`:ficheV(V[o]),o==='w'?'--pn:#0FA958;--pnf:#04240f':o==='m'?'--pn:#FFD23F':'--pn:#fff')};
 const im=$$('.l img',T);return{on(){clearInterval(id);if(!calme)id=setInterval(()=>{im[k].classList.remove('v');k=(k+1)%im.length;im[k].classList.add('v')},2600)},off(){clearInterval(id)}}};

/* ───── 3 · Semaine ───── */
M[3]=()=>{const T=$('#t3'),vue=$('.vue',T);
 const N={3:'Official Kick-Off',6:'Amapiano vs Afrobeat',7:'Soca & Dancehall',10:'Throwback 2000 Hits',12:'Closing Night'};
 const c=(p,k)=>p?`<button class="cel press ${p.nuit?'n':'j'}" style="--k:${k}" data-p="${P.indexOf(p)}" aria-label="${p.n}, ${quand(p)}, ${p.h}"><img src="${p.i}" alt=""><span>${N[P.indexOf(p)]||p.n}</span></button>`:'<span></span>';
 vue.innerHTML=`<header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena in<br>Portimão</div><button class="tous press">All links</button></header><div class="tt"><div><i class="s"></i><b>Day</b>12–8 PM</div><div><i class="m"></i><b>Night</b>10 PM–4 AM</div></div>${JR.map((j,k)=>`<div class="jour">${c(P.find(p=>p.j===j&&!p.nuit),k)}<div class="dt"><b>${j}</b>${P.find(p=>p.j===j).s}</div>${c(P.find(p=>p.j===j&&p.nuit),k)}</div>`).join('')}<a class="pri press" href="#"><span>Get tickets</span><span>from €15</span></a>${plus()}`;
 vue.onclick=e=>{const b=e.target.closest('.cel');if(b){const p=P[b.dataset.p];panneau(T,b,fiche(p),p.nuit?'--pn:#1C1250;--pnf:#fff':'--pn:#FFC62E;--pnf:#1C1250;--pa:#1C1250;--paf:#fff')}};
 return{on(){},off(){}}};

/* ───── 4 · Recherche : une phrase à compléter ───── */
M[4]=()=>{const T=$('#t4'),vue=$('.vue',T);
 vue.innerHTML=`<header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena Entertainment</div><button class="tous press">All links</button></header><h1 class="fr"></h1><div class="rail opt" role="group" aria-label="Choices"></div><div class="nb" role="status"></div><div class="bas"><div class="res"></div></div>${plus()}`;
 const O={q:['a party','another city','the group chat','10% off'],m:['day or night','by day','at night'],z:['any music','Amapiano','Afrobeat','Soca','Dancehall','Kompa','Reggaeton','RnB','2000s hits'],j:['any day',...JR.map(j=>`${P.find(p=>p.j===j).s} ${j}`)]};
 const E={q:0,m:0,z:0,j:0};let ac='q';
 const res=()=>{if(E.q===1)return V.slice(1).map(v=>({c:v.k,h:`<a class="rs press" href="#"><img src="${v.i}" alt=""><span><b>${v.k}</b><small>${v.d}<br>${v.t}</small></span><em>${v.b.replace(' ','<br>')}</em></a>`}));
  if(E.q===2)return['Portimão chat','Fête de la Musique chat'].map(t=>({c:t,h:`<a class="rs press" href="#"><i>${WA}</i><span><b>${t}</b><small>WhatsApp</small></span><em>Join</em></a>`}));
  if(E.q===3)return[{c:'m',h:'<form><b>Get 10% off your first party</b><div class="mail"><input type="email" required placeholder="your@email.com" aria-label="Email"><button>Get my code</button></div></form>'}];
  return P.map((p,k)=>({p,k})).filter(({p,k})=>(!E.m||(E.m===2)===!!p.nuit)&&(!E.z||MUS[k].includes(O.z[E.z]))&&(!E.j||p.j===JR[E.j-1])).map(({p,k})=>({c:'p'+k,h:`<a class="rs press" href="#"><img src="${p.i}" alt=""><span><b>${p.n}</b><small>${quand(p)}, ${p.h.replaceAll(' – ','–')}</small></span><em>from<br>€15</em></a>`}))};
 const mot=k=>`<button data-k="${k}" aria-expanded="${k===ac}">${O[k][E[k]]}</button>`;
 const dess=(vis=1)=>{$('.fr',T).innerHTML=`I want ${mot('q')}`+(E.q?'':`, ${mot('m')}, ${mot('j')}, ${mot('z')}`);
  if(vis){const o=$('.opt',T);o.innerHTML=O[ac].map((t,i)=>`<button data-i="${i}" style="--k:${i}" aria-pressed="${i===E[ac]}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('');o.scrollLeft=0}else $$('.opt button',T).forEach((b,i)=>b.setAttribute('aria-pressed',i===E[ac]));
  const box=$('.res',T),av={};[...box.children].forEach(c=>av[c.dataset.c]=c.getBoundingClientRect().top);const L=res();box.innerHTML=L.map(r=>r.h.replace(/^<(\w+)/,`<$1 data-c="${r.c}"`)).join('');
  if(!calme)[...box.children].forEach((c,i)=>{const y=av[c.dataset.c];y===undefined?c.animate([{transform:'translateY(26px) scale(.94)',opacity:0},{transform:'none',opacity:1}],{duration:380,delay:Math.min(i,7)*30,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}):c.animate([{transform:`translateY(${y-c.getBoundingClientRect().top}px)`},{transform:'none'}],{duration:480,easing:'cubic-bezier(.22,1,.36,1)'})});
  const f=E.m||E.z||E.j;$('.nb',T).innerHTML=E.q?'':L.length?`<span>${L.length} ${L.length>1?'parties':'party'} in Portimão</span>${f?'<button>Start over</button>':''}`:'<span>No party like that. Try another day or music.</span><button>Start over</button>'};
 $('.fr',T).onclick=e=>{const b=e.target.closest('button');if(b){ac=b.dataset.k;dess()}};
 $('.opt',T).onclick=e=>{const b=e.target.closest('button');if(!b)return;E[ac]=+b.dataset.i;if(ac==='q')E.m=E.z=E.j=0;vibre(6);dess(0);if(vue.scrollTop>90)vue.scrollTo({top:90,behavior:'smooth'})};
 $('.nb',T).onclick=e=>{if(e.target.closest('button')){E.m=E.z=E.j=0;dess(0)}};dess();return{on(){},off(){}}};

/* ───── 5 · Cartes ───── */
M[5]=()=>{const T=$('#t5'),vue=$('.vue',T);
 const C=['#6C3BD1','#FFC94D','#E0457B','#7A2E9E','#FFF4DF','#33348E','#0E7C86','#D8342B','#A3122F','#FF9D3D','#C23AA5','#FFDF7A','#1D1B4C'];
 vue.innerHTML=`<header class="haut"><div class="marque"><img src="img/logo.webp" alt="">Makena in Portimão</div><button class="tous press">All links</button></header><div class="pile">${P.map((p,k)=>`<article class="ct" style="--c:${C[k]};--f:${p.nuit?'#fff':'#0A2A31'}"><button aria-expanded="false"><span>${k===7?'Soca, Dancehall, Kompa':p.n}</span><span>${p.s} ${p.j} ${p.nuit?LUN:SOL}</span></button><div class="im"><img src="${p.i}" alt="" loading="lazy"><div>${p.n}<small>${quand(p)}, ${p.h}</small></div></div><a href="#"><span>Get tickets</span><span>from €15</span></a></article>`).join('')}</div>${plus()}`;
 const pile=$('.pile',T),ct=$$('.ct',T);let la=-1;
 const pose=()=>{const H=pile.clientHeight,h=la<0?Math.min(54,(H-54)/(ct.length-1)):0;let r=0;ct.forEach((c,k)=>{const on=k===la;let y=k*h;if(la>=0)y=on?0:H-(ct.length-1-r++)*15-52;c.style.transform=`translateY(${y}px)`;c.style.transitionDelay=la<0?k*14+'ms':on?'0ms':r*10+'ms';c.classList.toggle('la',on);c.firstChild.setAttribute('aria-expanded',on);$('a',c).inert=!on})};
 pile.onclick=e=>{if(e.target.closest('a'))return;const i=ct.indexOf(e.target.closest('.ct'));if(i<0)return;la=la>=0?-1:i;vibre(8);pose()};
 let y0=null;pile.addEventListener('pointerdown',e=>y0=la>=0?e.clientY:null);
 addEventListener('resize',()=>T.classList.contains('on')&&pose());
 return{on(){la=-1;ct.forEach(c=>{c.style.transition='none';c.style.transform=`translateY(${pile.clientHeight+20}px)`});pile.offsetWidth;ct.forEach(c=>c.style.transition='');pose()},off(){}}};

const DE={1:'Le tableau d’un aéroport. Les 13 soirées sur un seul écran : le jour, le nom, soleil ou lune. Tu touches une ligne, elle s’ouvre.',2:'Tout sur un seul écran, chaque chose dans sa case. Tu touches une case, elle s’ouvre en grand.',3:'La semaine d’un coup d’œil : le jour à gauche, la nuit à droite. Impossible de se tromper de soirée.',4:'Une phrase à compléter : « I want a party, at night, Sat 12 ». La liste se trie toute seule.',5:'Comme les cartes dans ton téléphone. Les 13 noms sont visibles, tu touches, la carte sort du paquet.'};
