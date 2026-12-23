/* Page /links : la carte d'une destination se retourne (une seule à la fois), toucher dans le vide la referme,
   le haut fait défiler ses photos en fondu, chaque clic utile est mesuré (PostHog via window.mkMesure). */
(() => {
  const d = document;
  const lent = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mesurer = (nom, s) => { try { if (typeof window.mkMesure === 'function') window.mkMesure(nom, { s }); } catch (e) { /* la mesure ne casse jamais la page */ } };

  const basculer = (li, ouvrir) => {
    li.classList.toggle('retourne', ouvrir); li.removeAttribute('data-defaut');
    const bt = li.querySelector('.lk-bt'); if (bt) bt.setAttribute('aria-expanded', String(ouvrir));
    const dos = li.querySelector('.lk-dos'); if (dos) dos.setAttribute('aria-hidden', String(!ouvrir));
  };

  const tourner = (li, ouvrir) => {
    if (!li || li.classList.contains('retourne') === ouvrir || li.dataset.tourne) return;
    const carte = li.querySelector('.lk-carte');
    if (lent() || !carte || !carte.animate) {
      basculer(li, ouvrir);
      if (carte && carte.animate) carte.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    } else {
      li.dataset.tourne = '1';
      const e = 'cubic-bezier(.22,1,.36,1)';
      carte.animate([{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 220, easing: 'ease-in' }).finished.then(() => {
        basculer(li, ouvrir);
        return carte.animate([{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0deg)' }], { duration: 380, easing: e }).finished;
      }).catch(() => basculer(li, ouvrir)).finally(() => { delete li.dataset.tourne; });
    }
    if (ouvrir) d.querySelectorAll('.lk-ligne.retourne').forEach(x => { if (x !== li) tourner(x, false); });
  };

  d.addEventListener('click', ev => {
    const bt = ev.target.closest('.lk-bt');
    if (bt) { const li = bt.closest('.lk-ligne'); mesurer('liens_ouvrir', li.dataset.ref); tourner(li, true); return; }
    const ret = ev.target.closest('.lk-ret');
    if (ret) { tourner(ret.closest('.lk-ligne'), false); return; }
    const a = ev.target.closest('[data-lk-ev]');
    if (a && a.dataset.lkEv !== 'liens_ouvrir') mesurer(a.dataset.lkEv, a.dataset.s || '');
  });
  /* toucher ailleurs que sur une carte : la carte ouverte se referme, sauf celle ouverte à l'arrivée (faire défiler la fermerait) */
  d.addEventListener('pointerdown', ev => {
    if (ev.target.closest('.lk-ligne')) return;
    d.querySelectorAll('.lk-ligne.retourne:not([data-defaut])').forEach(li => tourner(li, false));
  });
  d.addEventListener('keydown', ev => { if (ev.key === 'Escape') d.querySelectorAll('.lk-ligne.retourne').forEach(li => tourner(li, false)); });

  /* diaporama du haut */
  let minuterie;
  const diaporama = () => {
    clearInterval(minuterie);
    const dia = d.querySelector('.lk-dia');
    const ph = dia ? [...dia.querySelectorAll('.lk-dia-ph')] : [];
    if (ph.length < 2) return;
    const duree = Math.max(1, Number(dia.dataset.duree) || 5) * 1000;
    minuterie = setInterval(() => {
      if (d.hidden) return;
      const i = ph.findIndex(x => x.classList.contains('on'));
      ph[i]?.classList.remove('on');
      ph[(i + 1) % ph.length].classList.add('on');
    }, duree);
  };
  window.addEventListener('lk-dia', diaporama);
  diaporama();
})();
