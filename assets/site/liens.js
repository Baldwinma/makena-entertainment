/* Page /links : barre du bas quand les billets sont passés, vagues qui penchent avec le défilement et couvrent l'écran au départ,
   prix de la release en cours, et chaque clic utile mesuré (PostHog via window.mkMesure). Sans script, tout reste utilisable. */
(() => {
  const d = document, page = d.querySelector('.lk');
  if (!page) return;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mesurer = (nom, s) => { try { if (typeof window.mkMesure === 'function') window.mkMesure(nom, { s }); } catch (e) { /* la mesure ne casse jamais la page */ } };

  /* départ : la page suivante se charge pendant que les vagues montent, aucune attente ajoutée */
  const voile = page.querySelector('.lk-ouvre');
  let retrait;
  const lever = () => { clearTimeout(retrait); if (voile) voile.classList.remove('on'); };
  addEventListener('pageshow', lever); /* retour arrière : la page revient sans le voile */
  d.addEventListener('click', ev => {
    const a = ev.target.closest('[data-lk-ev]');
    if (!a) return;
    mesurer(a.dataset.lkEv, a.dataset.s || '');
    if (calme || !voile || !/^https?:$/.test(a.protocol) || a.target === '_blank' || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    voile.classList.add('on');
    clearTimeout(retrait); retrait = setTimeout(lever, 8000); /* réseau coupé : la page redevient lisible */
  });

  const haut = page.querySelector('.lk-pr'), dock = page.querySelector('.lk-dock');
  if (dock && !haut) { dock.classList.add('la'); dock.inert = false; } /* bloc billets masqué : la barre est là tout de suite */
  if ('IntersectionObserver' in window) {
    if (haut && dock) new IntersectionObserver(([x]) => {
      const la = !x.isIntersecting && x.boundingClientRect.bottom <= 1;
      dock.classList.toggle('la', la); dock.inert = !la;
    }).observe(haut);
    /* vagues hors de l'écran : au repos (la marge garde celles qui débordent de leur bloc) */
    const veille = new IntersectionObserver(l => l.forEach(x => x.target.classList.toggle('dort', !x.isIntersecting)), { rootMargin: '140px' });
    page.querySelectorAll('.lk-co').forEach(x => veille.observe(x));
  }

  /* les vagues penchent un peu plus quand on descend vite, puis se reposent */
  if (!calme) {
    /* la pente est posée sur les fonds seuls, chacun sur sa couche : rien n'est redessiné pendant le défilement */
    const fonds = page.querySelectorAll('.lk-fd');
    let y = scrollY, v = 0, r = 0;
    const pas = () => {
      const dy = scrollY - y; y = scrollY;
      v += (Math.max(-1, Math.min(1, dy / 40)) - v) * .2;
      const pente = `skewY(${(-5 - v * 2).toFixed(2)}deg)`;
      fonds.forEach(f => { f.style.transform = pente; });
      r = Math.abs(v) > .01 || dy ? requestAnimationFrame(pas) : 0;
    };
    addEventListener('scroll', () => { if (!r) r = requestAnimationFrame(pas); }, { passive: true });
  }

  /* prix de la release en cours ; jamais de quantité. Sans réponse, le prix du catalogue reste. */
  const prix = (a, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: (c || 'eur').toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
  if (page.querySelector('[data-lk-prix],[data-lk-des]')) fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null)).then(j => {
    const par = new Map(((j && j.events) || []).map(x => [x.ticketId, x]));
    if (!par.size) return;
    page.querySelectorAll('[data-lk-prix]').forEach(x => {
      const b = par.get(x.dataset.lkPrix);
      if (!b) return;
      if (b.soldOut) { x.textContent = x.dataset.complet; x.classList.add('complet'); }
      else if (b.activeTier && !('muet' in x.dataset)) x.textContent = prix(b.activeTier.amount, b.activeTier.currency);
    });
    page.querySelectorAll('[data-lk-des]').forEach(x => {
      const connus = x.dataset.lkDes.split(' ').map(id => par.get(id));
      if (x.dataset.complet && connus.every(b => b && b.soldOut)) { x.textContent = x.dataset.complet; x.parentNode.classList.add('complet'); return; }
      const l = connus.filter(b => b && !b.soldOut && b.activeTier).map(b => b.activeTier);
      if (!l.length) return;
      const m = l.reduce((a, b) => (b.amount < a.amount ? b : a));
      x.textContent = x.dataset.t.replace('{price}', prix(m.amount, m.currency));
    });
  }).catch(() => { /* hors ligne : prix du catalogue */ });
})();
