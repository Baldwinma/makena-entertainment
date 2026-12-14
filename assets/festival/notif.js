/* Get notified : le formulaire Join the list de la page Sign up s'ouvre dans une feuille qui monte du bas, sans quitter la page.
   Sans script, ou si Sign up ne répond pas, le lien mène à la page Sign up comme avant. */
(() => {
 const liens = [...document.querySelectorAll('a[data-nt]')];
 if (!liens.length || typeof HTMLDialogElement !== 'function') return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d) => String(TX[k] || d);
 const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
 let pret = null;

 const style = href => new Promise(ok => {
  if ([...document.styleSheets].some(s => s.href && s.href.endsWith(href))) { ok(); return; }
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
  l.onload = l.onerror = ok; document.head.append(l);
 });
 const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.body.append(s); });

 async function preparer(adresse) {
  const r = await fetch(adresse, { headers: { accept: 'text/html' } });
  if (!r.ok) throw new Error('sign-up ' + r.status);
  const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  const carte = doc.querySelector('.fo-carte');
  if (!carte || !carte.querySelector('form[data-formulaire]')) throw new Error('formulaire absent');
  carte.querySelectorAll('.fo-mc').forEach(x => x.remove()); /* seulement le formulaire, sans la carte membre */
  carte.removeAttribute('id');
  const h = carte.querySelector('h2'); if (h) h.id = 'nt-h';
  const css = [...doc.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href')).filter(x => /^\/assets\/site\/[a-z-]+\.css/.test(x));
  /* les styles du formulaire dépendent des classes de la page Sign up : la feuille les reprend */
  const portee = ((doc.querySelector('main') || {}).className || '').split(/\s+/).filter(c => c && c !== 'fs').join(' ');
  const js = [...doc.querySelectorAll('script[src]')].map(x => x.getAttribute('src')).find(x => /^\/assets\/site\/formulaire\.js/.test(x)) || '/assets/site/formulaire.js';
  await Promise.all(css.map(style));
  const d = document.createElement('dialog');
  d.className = 'nt-sh mk-glisse';
  d.setAttribute('aria-labelledby', 'nt-h');
  d.innerHTML = `<div class="nt-in"><div class="nt-hd"><span class="nt-grip" aria-hidden="true"></span><button type="button" class="nt-x" aria-label="${T('commun.fermer', 'Close')}">${X}</button></div><div class="nt-bd ${portee}"></div></div>`;
  d.querySelector('.nt-bd').append(document.adoptNode(carte));
  document.body.append(d);
  await script(js);
  const fermer = () => (window.MK && window.MK.fermer ? window.MK.fermer(d) : d.close());
  d.querySelector('.nt-x').addEventListener('click', fermer);
  d.addEventListener('click', ev => { if (ev.target === d) fermer(); }); /* toucher le voile ferme */
  d.addEventListener('close', () => { document.documentElement.classList.remove('nt-bloque'); d.querySelector('.nt-in').style.transform = ''; });
  /* glisser la poignée vers le bas ferme la feuille */
  const hd = d.querySelector('.nt-hd'), boite = d.querySelector('.nt-in');
  let y0 = null, dy = 0;
  hd.addEventListener('pointerdown', ev => { if (ev.target.closest('.nt-x')) return; y0 = ev.clientY; dy = 0; hd.setPointerCapture(ev.pointerId); boite.style.transition = 'none'; });
  hd.addEventListener('pointermove', ev => { if (y0 == null) return; dy = Math.max(0, ev.clientY - y0); boite.style.transform = `translateY(${dy}px)`; });
  const lacher = () => { if (y0 == null) return; y0 = null; boite.style.transition = ''; if (dy > 90) fermer(); else boite.style.transform = ''; };
  hd.addEventListener('pointerup', lacher); hd.addEventListener('pointercancel', lacher);
  return d;
 }

 liens.forEach(a => a.addEventListener('click', ev => {
  if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  a.setAttribute('aria-busy', 'true');
  pret = pret || preparer(a.href);
  pret.then(d => {
   a.removeAttribute('aria-busy');
   document.documentElement.classList.add('nt-bloque');
   d.showModal();
  }, () => { pret = null; location.assign(a.href); });
 }));
})();
