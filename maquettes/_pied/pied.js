/* MAKENA footer v3 "the record": self-contained, works on every mockup. */
(()=>{const ft=document.getElementById('vyrc');if(!ft)return;
 const q=s=>ft.querySelector(s),qa=s=>[...ft.querySelectorAll(s)],RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const track=(event,d={})=>{(window.dataLayer=window.dataLayer||[]).push({event,...d})};
 const say=m=>{let t=document.getElementById('toast');
  if(!t){t=document.createElement('div');t.id='vytoast';t.setAttribute('role','status');t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99;padding:12px 18px;border-radius:99px;background:#1A1410;color:#FBF7EF;font:600 14px system-ui;opacity:0;transition:opacity .2s';document.body.append(t);t.on=()=>t.style.opacity=1;t.off=()=>t.style.opacity=0}
  t.textContent=m;t.on?t.on():t.classList.add('on');clearTimeout(say.t);say.t=setTimeout(()=>t.off?t.off():t.classList.remove('on'),2600)};
 /* clicks inside the footer: tracking, and the mockup links that lead nowhere yet */
 ft.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;
  if(a.dataset.vyev)track(a.dataset.vyev,a.dataset.s?{s:a.dataset.s}:{});
  if(a.dataset.a)track('footer_track',{k:a.dataset.k||(a.querySelector('b')||a).textContent});
  if(a.getAttribute('href')==='#'){e.preventDefault();e.stopPropagation();say(a.id==='vymfwa'?'Opens the WhatsApp community (mockup)':'Opens '+((a.querySelector('b')||a).textContent.trim()||a.getAttribute('aria-label'))+' (mockup)')}});
 /* sticky bar: keep the last row clear of it */
 let pb=0;const pad=()=>{const bar=document.querySelector('#sb,.sb');if(!bar||getComputedStyle(bar).position!=='fixed')return;
  const r=bar.getBoundingClientRect(),fr=ft.getBoundingClientRect();
  if(r.height&&r.top<innerHeight-1&&fr.top<innerHeight&&r.height+8>pb){pb=r.height+8;ft.style.setProperty('--vy-pb',pb+'px')}};/* only grows, so the page never jumps back and forth */
 let tk=0;addEventListener('scroll',()=>{if(!tk){tk=1;requestAnimationFrame(()=>{tk=0;pad()})}},{passive:true});addEventListener('resize',pad);
 /* the record: the tone arm follows the track you point at; the disc spins while the footer is in view */
 const arm=q('#vyarm'),npt=q('#vynpt'),nps=q('#vynps'),REST=-26;let cur=null;
 const play=a=>{arm.style.transform='rotate('+(a?+a.dataset.a:REST)+'deg)';qa('.vy-cur').forEach(x=>x.classList.remove('vy-cur'));
  if(a){a.classList.add('vy-cur');npt.textContent=(a.querySelector('b')||a).textContent;nps.textContent=a.dataset.sub||''}};
 const home=()=>play(cur);
 qa('#vytrk a,.vy-sb2 a').forEach(a=>{a.addEventListener('pointerenter',()=>play(a));a.addEventListener('focus',()=>play(a));a.addEventListener('pointerleave',home);a.addEventListener('blur',home)});
 new IntersectionObserver(es=>es.forEach(e=>{ft.classList.toggle('vy-on',e.isIntersecting);pad();if(e.isIntersecting&&!cur){cur=q('#vytrk a');setTimeout(()=>play(cur),RM?0:350)}}),{threshold:.25}).observe(ft);
 /* guest list sign-up: validation on blur and submit, cleared while typing */
 const f=q('#vyglform');if(!f)return;const m=q('#vyglm'),er=q('#vygle'),box=q('#vyglf');
 const bad=v=>!v.trim()?'Enter your email to get the code.':!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())?'Check the email: it looks incomplete.':'';
 const show=msg=>{er.textContent=msg;if(msg){m.setAttribute('aria-invalid','true');box.dataset.bad=''}else{m.removeAttribute('aria-invalid');delete box.dataset.bad}};
 m.addEventListener('blur',()=>{if(m.value)show(bad(m.value))});m.addEventListener('input',()=>{if(m.getAttribute('aria-invalid'))show('')});
 f.addEventListener('submit',e=>{e.preventDefault();const msg=bad(m.value);show(msg);if(msg){m.focus();return}
  const v=m.value.trim(),at=v.indexOf('@');q('#vyglto').textContent=v.slice(0,1)+'•••'+v.slice(at);f.hidden=true;q('#vyglok').hidden=false;track('footer_signup')})})();
