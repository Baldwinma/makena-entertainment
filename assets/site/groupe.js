/* Paiement groupé : créer le groupe (depuis le panier : ?nouveau=<billet>&n=<personnes>&pe=<soirées>)
   ou le suivre (?g=<groupe>&t=<jeton>). Tout texte reçu est échappé avant affichage. */
(() => {
 const racine = document.querySelector('[data-groupe]');
 if (!racine) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX['groupe.' + k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const x = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const $ = s => racine.querySelector(s);
 const titre = $('[data-grp-titre]'), intro = $('[data-grp-intro]'), msg = $('[data-grp-msg]'), zone = $('[data-grp-zone]');
 const q = new URLSearchParams(location.search);
 const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
 const FN = '/.netlify/functions/';
 const dire = t => { msg.textContent = t || ''; };
 const poster = (nom, corps) => fetch(FN + nom, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
  .then(async r => ({ ok: r.ok, d: await r.json().catch(() => ({})) }));

 /* ---------- création ---------- */
 function creer() {
  const ticketId = q.get('nouveau');
  const n = Math.min(10, Math.max(2, parseInt(q.get('n'), 10) || 2));
  const pe = (q.get('pe') || '').split(',').filter(Boolean).slice(0, 20);
  titre.textContent = T('nouveau_t', 'Split it with your friends');
  intro.textContent = T('nouveau_p', 'Each friend gets their own link and pays their share.');
  const ligne = k => `<fieldset class="grp-p1"><legend>${x(k ? T('ami', 'Friend {n}', { n: k }) : T('vous', 'You'))}</legend>
   <div class="grp-ch"><label for="gp-n${k}">${x(T('prenom', 'First name'))}</label><input id="gp-n${k}" name="nom" autocomplete="${k ? 'off' : 'given-name'}" maxlength="60" required aria-describedby="gp-n${k}-e"><p class="grp-err" id="gp-n${k}-e"></p></div>
   <div class="grp-ch"><label for="gp-e${k}">${x(T('email', 'Email'))}</label><input id="gp-e${k}" name="email" type="email" inputmode="email" autocomplete="${k ? 'off' : 'email'}" maxlength="254" required aria-describedby="gp-e${k}-e"><p class="grp-err" id="gp-e${k}-e"></p></div>
  </fieldset>`;
  zone.innerHTML = `<form class="grp-f" novalidate>${Array.from({ length: n }, (_, k) => ligne(k)).join('')}<button class="mk-btn mk-btn--org grp-b" type="submit">${x(T('creer', 'Hold our spots'))}</button></form>`;
  const form = zone.querySelector('form'), bouton = form.querySelector('button');
  const erreurDe = i => (i.name === 'nom' ? (i.value.trim() ? '' : T('prenom_requis', 'Enter a first name.')) : (EMAIL.test(i.value.trim()) ? '' : T('email_invalide', 'Enter a valid email address.')));
  const montrer = (i, e) => { document.getElementById(i.id + '-e').textContent = e; i.setAttribute('aria-invalid', e ? 'true' : 'false'); };
  form.addEventListener('focusout', ev => { const i = ev.target; if (i.matches('input') && i.value !== '') montrer(i, erreurDe(i)); });
  form.addEventListener('input', ev => { if (ev.target.matches('input')) montrer(ev.target, ''); });
  form.addEventListener('submit', async ev => {
   ev.preventDefault();
   const champs = [...form.querySelectorAll('input')];
   let premier = null;
   for (const i of champs) { const e = erreurDe(i); montrer(i, e); if (e && !premier) premier = i; }
   if (premier) { premier.focus(); return; }
   const gens = [...form.querySelectorAll('fieldset')].map(f => ({ nom: f.querySelector('[name=nom]').value.trim(), email: f.querySelector('[name=email]').value.trim() }));
   bouton.disabled = true; dire('');
   const fin = window.mkCharge ? window.mkCharge(bouton, T('envoi', 'Saving…')) : (bouton.textContent = T('envoi', 'Saving…'), () => {});
   try {
    const { ok, d } = await poster('groupe-creer', { ticketId, packageEvents: pe, organisateur: gens[0], amis: gens.slice(1) });
    if (!ok || !d.lien) throw new Error(d.error || T('erreur', 'Something went wrong. Please try again.'));
    fin(true); location.href = d.lien;
   } catch (e) {
    dire(e.message); bouton.disabled = false; bouton.textContent = T('creer', 'Hold our spots'); fin(false);
   }
  });
 }

 /* ---------- suivi ---------- */
 const prix = (c, dev) => new Intl.NumberFormat('en-US', { style: 'currency', currency: String(dev || 'usd').toUpperCase(), minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
 const quand = iso => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
 const lienDe = (g, t) => `${location.origin}/groupe?g=${encodeURIComponent(g)}&t=${encodeURIComponent(t)}`;
 const STATUT = { paye: ['paye', 'Paid'], attente: ['attente', 'Waiting'], libere: ['libere', 'Back on sale'] };

 async function payer(g, t, bouton) {
  bouton.disabled = true; dire(T('ouvre', 'Opening payment…'));
  const fin = window.mkCharge ? window.mkCharge(bouton) : () => {};
  try {
   /* pixel Meta accepté : le serveur enverra l'achat de cette part à Meta */
   let meta = null; try { meta = window.mkMetaCorps ? window.mkMetaCorps() : null; } catch (e) { meta = null; }
   const { ok, d } = await poster('groupe-payer', meta ? { g, t, meta } : { g, t });
   if (!ok || !d.url) throw new Error(d.error || T('erreur', 'Something went wrong. Please try again.'));
   fin(true); location.href = d.url;
  } catch (e) { dire(e.message); bouton.disabled = false; fin(false); }
 }

 async function suivre(g, t) {
  titre.textContent = T('titre', 'Your group');
  let v;
  try {
   const r = await fetch(`${FN}groupe-etat?g=${encodeURIComponent(g)}&t=${encodeURIComponent(t)}`, { cache: 'no-store' });
   v = r.ok ? await r.json() : null;
  } catch (e) { v = null; }
  if (!v || !Array.isArray(v.parts)) { intro.textContent = ''; dire(T('lien_mort', 'This group link doesn’t work.')); return; }
  const attente = v.parts.some(p => p.statut === 'attente');
  const fini = !attente && new Date(v.expire) <= new Date();
  intro.textContent = `${v.nomSoiree}. ` + (attente ? T('delai', 'Unpaid spots go back on sale on {deadline}.', { deadline: quand(v.expire) }) : '');
  const partage = typeof navigator.share === 'function';
  const moi = v.parts[v.moi] || {};
  const lignes = v.parts.map((p, k) => {
   const [cle, def] = STATUT[p.statut] || STATUT.libere;
   const actions = v.organisateur && k && p.statut === 'attente' && p.t
    ? `<div class="grp-ac"><button class="mk-btn mk-btn--line grp-b" type="button" data-pour="${k}">${x(T('payer_pour', 'Pay for {name}', { name: p.nom }))}</button><button class="grp-lien" type="button" data-lien="${k}">${x(T(partage ? 'partager' : 'copier', partage ? 'Share {name}’s link' : 'Copy {name}’s link', { name: p.nom }))}</button></div>` : '';
   return `<li class="grp-l" data-statut="${x(p.statut)}"><div class="grp-li"><span class="grp-nom">${x(p.nom)}${k === v.moi ? ` <span class="grp-moi">(${x(T('moi', 'you'))})</span>` : ''}</span><span class="grp-st">${x(T(cle, def))}</span></div>${actions}</li>`;
  }).join('');
  const monBouton = moi.statut === 'attente'
   ? `<p class="grp-part">${x(T('part', 'Your share: {amount} + card fee', { amount: prix(v.montant, v.devise) }))}</p><button class="mk-btn mk-btn--org grp-b" type="button" data-payer>${x(T('payer', 'Pay my share'))}</button>` : '';
  zone.innerHTML = `${monBouton}<ul class="grp-ls">${lignes}</ul>`;
  if (!attente) dire(v.parts.every(p => p.statut === 'paye') ? T('tout_paye', 'Everyone has paid.') : (fini ? T('fini', 'The payment window is closed.') : ''));
  zone.addEventListener('click', async ev => {
   const b = ev.target.closest('button');
   if (!b) return;
   if (b.hasAttribute('data-payer')) return payer(v.groupe, t, b);
   if (b.dataset.pour) return payer(v.groupe, v.parts[+b.dataset.pour].t, b);
   if (b.dataset.lien) {
    const p = v.parts[+b.dataset.lien], url = lienDe(v.groupe, p.t);
    if (partage) { try { await navigator.share({ title: v.nomSoiree, url }); } catch (e) { /* partage annulé */ } return; }
    try { await navigator.clipboard.writeText(url); dire(T('copie', 'Link copied')); } catch (e) { window.prompt('', url); }
   }
  });
 }

 if (q.get('nouveau')) creer();
 else if (q.get('g') && q.get('t')) suivre(q.get('g'), q.get('t'));
 else { titre.textContent = T('titre', 'Your group'); dire(T('lien_mort', 'This group link doesn’t work.')); }
})();
