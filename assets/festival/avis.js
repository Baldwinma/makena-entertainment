/* Avis des clients (AU6). La section #avis porte les billets de la page (data-avis).
   - Adresse avec ?avis=<jeton>&n=<étoiles> (lien de l'e-mail du lendemain) : formulaire étoiles + prénom + texte.
   - Sinon : avis publiés, montrés dès 3 (moyenne + derniers avis). Moins de 3 : le bloc reste masqué. */
(() => {
 const s = document.getElementById('avis');
 if (!s || !s.dataset.avis) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v = {}) => String(TX['avis.' + k] || d).replace(/\{(\w+)\}/g, (m, x) => (x in v ? v[x] : m));
 const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const zone = s.querySelector('.fs-av-in');
 const MIN = 3;
 const adresse = new URL(location.href);
 const jeton = adresse.searchParams.get('avis');
 const etoiles = n => `<span class="fs-av-st" aria-hidden="true">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;

 function liste(d) {
  const top = d.avis.slice(0, 6);
  return `<p class="fs-av-moy">${etoiles(Math.round(d.moyenne))}<b>${esc(T('moyenne', '{avg} out of 5 · {n} reviews', { avg: d.moyenne, n: d.nombre }))}</b></p>`
   + `<ul class="fs-av-l">${top.map(a => `<li><span class="fs-av-st" role="img" aria-label="${esc(T('etoile', '{n} stars', { n: a.note }))}">${'★'.repeat(a.note)}<i>${'★'.repeat(5 - a.note)}</i></span>${a.texte ? `<p>${esc(a.texte)}</p>` : ''}${a.prenom ? `<span class="fs-av-qui">${esc(a.prenom)}</span>` : ''}</li>`).join('')}</ul>`;
 }

 function charger() {
  fetch('/.netlify/functions/avis?ids=' + encodeURIComponent(s.dataset.avis)).then(r => (r.ok ? r.json() : null)).then(d => {
   if (!d || d.nombre < MIN) return;
   zone.innerHTML = liste(d);
   s.hidden = false; if (window.mkEntre) window.mkEntre(s);
  }).catch(() => {});
 }

 function formulaire() {
  const n0 = Math.min(5, Math.max(0, parseInt(adresse.searchParams.get('n'), 10) || 0));
  /* le jeton ne reste pas dans l'adresse (historique, partage, mesure d'audience) */
  adresse.searchParams.delete('avis'); adresse.searchParams.delete('n');
  history.replaceState(history.state, '', adresse.pathname + adresse.search + '#avis');
  zone.innerHTML = `<form class="fs-av-f" novalidate><p class="fs-av-ft">${esc(T('form_t', 'How was your night?'))}</p><p class="fs-av-fp">${esc(T('form_p', 'Your review helps the next guests pick their nights.'))}</p>`
   + `<fieldset class="fs-av-n"><legend>${esc(T('note', 'Your rating'))}</legend>${[1, 2, 3, 4, 5].map(n => `<input type="radio" name="note" id="av-n${n}" value="${n}"${n === n0 ? ' checked' : ''}><label for="av-n${n}" title="${esc(T('etoile', '{n} stars', { n }))}"><span aria-hidden="true">★</span><span class="mk-vh">${esc(T('etoile', '{n} stars', { n }))}</span></label>`).join('')}</fieldset>`
   + `<label class="ls-l" for="av-p">${esc(T('prenom', 'First name (shown with your review)'))}</label><input id="av-p" name="prenom" autocomplete="given-name" maxlength="40">`
   + `<label class="ls-l" for="av-t">${esc(T('texte', 'Your review (optional)'))}</label><textarea id="av-t" name="texte" rows="4" maxlength="600"></textarea>`
   + `<p class="ls-err" id="av-err" role="alert" hidden></p><button type="submit" class="mk-btn mk-btn--org ls-b">${esc(T('envoyer', 'Post my review'))}</button></form>`;
  s.hidden = false;
  const f = zone.querySelector('form'), err = f.querySelector('.ls-err'), b = f.querySelector('button');
  const montrer = m => { err.textContent = m; err.hidden = !m; };
  f.addEventListener('change', () => montrer(''));
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   const note = Number((f.querySelector('input[name=note]:checked') || {}).value || 0);
   if (!note) return montrer(T('choisir', 'Pick 1 to 5 stars.'));
   b.disabled = true;
   const fin = window.mkCharge ? window.mkCharge(b, T('envoi', 'Sending…')) : (b.textContent = T('envoi', 'Sending…'), () => {});
   try {
    const r = await fetch('/.netlify/functions/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ c: jeton, note, prenom: f.prenom.value, texte: f.texte.value }) });
    if (r.ok) { fin(true); zone.innerHTML = `<p class="fs-av-ok" role="status">${etoiles(note)}${esc(T('merci', 'Thank you! Your review is saved.'))}</p>`; return; }
    montrer(r.status === 400 ? T('lien', 'This review link is not valid.') : r.status === 409 ? T('deja', 'You already reviewed this night. Reviews can be changed for 7 days.') : T('erreur', 'We could not save your review. Please try again.'));
   } catch (e) { montrer(T('erreur', 'We could not save your review. Please try again.')); }
   b.disabled = false; b.textContent = T('envoyer', 'Post my review'); fin(false);
  });
  requestAnimationFrame(() => s.scrollIntoView({ block: 'start' }));
 }

 if (jeton) formulaire(); else charger();
})();
