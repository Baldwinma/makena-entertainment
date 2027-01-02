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
  .then(async r => ({ ok: r.ok, d: await r.json().catch(() => ({})) }), () => ({ ok: false, d: { error: T('reseau', 'Check your connection and try again.') } }));

 /* ---------- création ---------- */
 function creer() {
  const ticketId = q.get('nouveau');
  const n = Math.min(10, Math.max(2, parseInt(q.get('n'), 10) || 2));
  const pe = (q.get('pe') || '').split(',').filter(Boolean).slice(0, 20);
  titre.textContent = T('nouveau_t', 'Split it with your friends');
  intro.textContent = T('nouveau_p', 'Each friend gets their own link and pays their share.');
  const MAX = 10;
  const ligne = k => `<fieldset class="grp-p1"><legend><span class="grp-num${k ? '' : ' grp-num--moi'}" aria-hidden="true">${k + 1}</span><span>${x(k ? T('ami', 'Friend {n}', { n: k }) : T('vous', 'You'))}</span></legend>${k >= 2 ? `<button class="grp-moins" type="button" data-retirer="${k}" aria-label="${x(T('retirer', 'Remove'))} · ${x(T('ami', 'Friend {n}', { n: k }))}">${x(T('retirer', 'Remove'))}</button>` : ''}
   <div class="grp-ch"><label for="gp-n${k}">${x(T('prenom', 'First name'))}</label><input id="gp-n${k}" name="nom" autocomplete="${k ? 'off' : 'given-name'}" autocapitalize="words" maxlength="60" required aria-describedby="gp-n${k}-e"><p class="grp-err" id="gp-n${k}-e"></p></div>
   <div class="grp-ch"><label for="gp-e${k}">${x(T('email', 'Email'))}</label><input id="gp-e${k}" name="email" type="email" inputmode="email" autocomplete="${k ? 'off' : 'email'}" maxlength="254" required aria-describedby="gp-e${k}-e"><p class="grp-err" id="gp-e${k}-e"></p></div>
  </fieldset>`;
  zone.innerHTML = `<form class="grp-f" novalidate><div class="grp-av"><div aria-hidden="true"></div><p aria-live="polite"></p></div><div class="grp-gens"></div><button class="grp-bt grp-bt--ligne grp-plus1" type="button">+ ${x(T('ajouter', 'Add a friend'))}</button><button class="mk-btn mk-btn--org grp-b" type="submit">${x(T('creer', 'Hold our spots'))}</button></form>`;
  const gensZone = zone.querySelector('.grp-gens'), plus1 = zone.querySelector('.grp-plus1');
  const avatars = zone.querySelector('.grp-av div'), compte = zone.querySelector('.grp-av p');
  /* pastilles du groupe : initiale du prénom saisi, sinon le numéro de la personne */
  const majAvatars = () => {
   const noms = [...gensZone.querySelectorAll('[name=nom]')].map(i => i.value.trim());
   avatars.innerHTML = noms.map((v, k) => `<span${k ? '' : ' class="grp-av-moi"'}>${x(v ? v[0].toUpperCase() : String(k + 1))}</span>`).join('');
   compte.textContent = T('compte', '{n} people · each pays their share', { n: noms.length });
  };
  gensZone.addEventListener('input', ev => { if (ev.target.name === 'nom') majAvatars(); });
  /* redessine les personnes en gardant ce qui est déjà saisi (les numéros restent suivis) */
  const dessiner = valeurs => {
   gensZone.innerHTML = valeurs.map((_, k) => ligne(k)).join('');
   valeurs.forEach((v, k) => { document.getElementById('gp-n' + k).value = v.nom; document.getElementById('gp-e' + k).value = v.email; });
   plus1.hidden = valeurs.length >= MAX;
   majAvatars();
  };
  const lire = () => [...gensZone.querySelectorAll('fieldset')].map(f => ({ nom: f.querySelector('[name=nom]').value, email: f.querySelector('[name=email]').value }));
  dessiner(Array.from({ length: n }, () => ({ nom: '', email: '' })));
  plus1.addEventListener('click', () => { const v = lire(); if (v.length >= MAX) return; v.push({ nom: '', email: '' }); dessiner(v); document.getElementById('gp-n' + (v.length - 1)).focus(); });
  gensZone.addEventListener('click', ev => {
   const b = ev.target.closest('[data-retirer]'); if (!b) return;
   const v = lire(); const k = Number(b.dataset.retirer); v.splice(k, 1); dessiner(v);
   (document.getElementById('gp-n' + Math.min(k, v.length - 1)) || plus1).focus();
  });
  const form = zone.querySelector('form'), bouton = form.querySelector('button[type=submit]');
  const erreurDe = i => (i.name === 'nom' ? (i.value.trim() ? '' : T('prenom_requis', 'Enter a first name.')) : (EMAIL.test(i.value.trim()) ? '' : T('email_invalide', 'Enter a valid email address.')));
  const montrer = (i, e) => { document.getElementById(i.id + '-e').textContent = e; i.setAttribute('aria-invalid', e ? 'true' : 'false'); };
  form.addEventListener('focusout', ev => { const i = ev.target; if (i.matches('input') && i.value !== '') montrer(i, erreurDe(i)); });
  form.addEventListener('input', ev => { if (ev.target.matches('input')) montrer(ev.target, ''); });
  addEventListener('pageshow', ev => { if (!ev.persisted) return; bouton.disabled = false; bouton.textContent = T('creer', 'Hold our spots'); });
  form.addEventListener('submit', async ev => {
   ev.preventDefault();
   const champs = [...form.querySelectorAll('input')];
   let premier = null;
   for (const i of champs) { const e = erreurDe(i); montrer(i, e); if (e && !premier) premier = i; }
   if (premier) { premier.focus(); return; }
   const gens = [...form.querySelectorAll('fieldset')].map(f => ({ nom: f.querySelector('[name=nom]').value.trim(), email: f.querySelector('[name=email]').value.trim() }));
   bouton.disabled = true; dire('');
   const fin = window.mkCharge ? window.mkCharge(bouton, T('envoi', 'Saving…')) : (bouton.textContent = T('envoi', 'Saving…'), () => {});
   let invit; /* lien d'un ami (30 jours), comme au panier */
   try { const l = JSON.parse(localStorage.getItem('mk-invit') || 'null'); if (l && Date.now() - Number(l.t) < 30 * 864e5) invit = l.c; } catch (e) { /* illisible : groupe sans parrain */ }
   try {
    const { ok, d } = await poster('groupe-creer', { ticketId, invit, packageEvents: pe, organisateur: gens[0], amis: gens.slice(1) });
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

 /* retour : lien de cette page, si la personne renonce au paiement (l'organisateur qui paie pour un ami garde le sien) */
 async function payer(g, t, bouton, retour = t) {
  bouton.disabled = true; dire(T('ouvre', 'Opening payment…'));
  const fin = window.mkCharge ? window.mkCharge(bouton) : () => {};
  try {
   /* pixel Meta accepté : le serveur enverra l'achat de cette part à Meta */
   let meta = null; try { meta = window.mkMetaCorps ? window.mkMetaCorps() : null; } catch (e) { meta = null; }
   const { ok, d } = await poster('groupe-payer', { g, t, ...(retour !== t ? { retour } : {}), ...(meta ? { meta } : {}) });
   if (!ok || !d.url) throw new Error(d.error || T('erreur', 'Something went wrong. Please try again.'));
   try { if (window.mkMesure) window.mkMesure('group_checkout_start', {}); } catch (e) { /* la mesure ne bloque jamais le paiement */ }
   fin(true); location.href = d.url;
  } catch (e) { dire(e.message); bouton.disabled = false; fin(false); }
 }

 const deuxCh = n => String(n).padStart(2, '0');
 const reste = iso => { const s = Math.max(0, Math.floor((new Date(iso) - Date.now()) / 1000)); return `${deuxCh(Math.floor(s / 3600))}:${deuxCh(Math.floor(s / 60) % 60)}:${deuxCh(s % 60)}`; };
 let minuterie = 0;
 const partage = () => typeof navigator.share === 'function';

 /* Fenêtre de confirmation (dialog natif) : bouton rouge pour l'action définitive, l'autre pour garder. */
 function confirmer({ titre: tt, texte, oui, non }) {
  return new Promise(resolve => {
   const d = document.createElement('dialog');
   d.className = 'grp-dlg mk-glisse';
   d.setAttribute('aria-labelledby', 'grp-dlg-t');
   d.innerHTML = `<h2 class="grp-dlg-t" id="grp-dlg-t">${x(tt)}</h2><p class="grp-dlg-p">${x(texte)}</p>
    <div class="grp-dlg-ac"><button class="grp-bt grp-bt--rouge" type="button" value="oui">${x(oui)}</button><button class="grp-bt grp-bt--ligne" type="button" value="non">${x(non)}</button></div>`;
   document.body.append(d);
   let rep = false;
   const fin = v => { rep = v; window.MK.fermer(d); };
   d.addEventListener('close', () => { d.remove(); resolve(rep); });
   d.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) fin(b.value === 'oui'); else if (ev.target === d) fin(false); });
   d.showModal();
   d.querySelector('[value=non]').focus();
  });
 }

 function rendre(v, t) {
  clearInterval(minuterie);
  const annule = !!v.annule;
  const attente = !annule && v.parts.some(p => p.statut === 'attente');
  const fini = !attente && new Date(v.expire) <= new Date();
  /* un ami retiré ne compte plus et ne s'affiche plus, sauf pour lui-même ; les numéros de part ne changent pas */
  const actives = v.parts.filter(p => !p.retire);
  const payes = actives.filter(p => p.statut === 'paye').length;
   const moi = v.parts[v.moi] || {};
  titre.textContent = T('titre', 'Your group');
  intro.textContent = '';
  const equipe = Array.isArray(v.equipe) && v.equipe.length > 1 ? v.equipe : null;
  /* même équipe, autres soirées : un onglet par soirée (le nom de la soirée n'est pas répété en étiquette) */
  const onglet = e => {
   const sous = x(e.annule ? T('annule_tag', 'Cancelled') : T('payes', '{paid} of {count} paid', { paid: e.payes, count: e.total }));
   const corps = `<span class="grp-onglet-n">${x(e.nomSoiree)}</span><small>${sous}</small>`;
   return e.actuel ? `<span class="grp-onglet" aria-current="page">${corps}</span>` : `<a class="grp-onglet" href="${x(e.lien)}">${corps}</a>`;
  };
  const tag = (equipe
   ? `<nav class="grp-equipe" aria-label="${x(T('equipe', 'This crew’s parties'))}">${equipe.map(onglet).join('')}</nav>`
   : `<span class="grp-tag">${x(v.nomSoiree)}</span>`) + (annule ? ` <span class="grp-pil" data-s="libere"><i></i>${x(T('annule_tag', 'Cancelled'))}</span>` : '');
  const barre = actives.map(p => `<span data-s="${x(p.statut)}"></span>`).join('');
  const suivi = `<div class="grp-carte grp-suivi"><div class="grp-suivi-h"><b>${x(T('payes', '{paid} of {count} paid', { paid: payes, count: actives.length }))}</b>${attente ? `<span class="grp-mono">${x(T('tient', 'Spots held'))} <span data-grp-reste>${reste(v.expire)}</span></span>` : ''}</div>
   <div class="grp-barre" aria-hidden="true">${barre}</div>
   ${attente ? `<p class="grp-cap">${x(T('delai', 'Unpaid spots go back on sale on {deadline}.', { deadline: quand(v.expire) }))}</p>` : ''}</div>`;
  const part = !annule && moi.statut === 'attente'
   ? `<div class="grp-carte grp-part"><div><span class="grp-mono">${x(T('ta_part', 'Your share'))}</span><span class="grp-prix">${x(prix(v.montant, v.devise))}</span> <span class="grp-cap">${x(T('frais', '+ card fee'))}</span></div><button class="mk-btn mk-btn--org grp-b" type="button" data-payer>${x(T('payer', 'Pay my share'))}</button></div>` : '';
  const STATUT = { paye: T('paye', 'Paid'), attente: T('attente', 'Waiting'), libere: T('libere', 'Back on sale') };
  const lignes = v.parts.map((p, k) => {
   if (p.retire && k !== v.moi) return '';
   const st = STATUT[p.statut] ? p.statut : 'libere';
   const actions = !annule && v.organisateur && k && st === 'attente' && p.t
    ? `<div class="grp-ac"><button class="mk-btn mk-btn--line grp-b" type="button" data-pour="${k}">${x(T('payer_pour', 'Pay for {name}', { name: p.nom }))}</button><button class="grp-lien" type="button" data-lien="${k}" aria-label="${x(T(partage() ? 'partager' : 'copier', partage() ? 'Share {name}’s link' : 'Copy {name}’s link', { name: p.nom }))}">${x(T(partage() ? 'lien_court' : 'copier_court', partage() ? 'Share link' : 'Copy link'))}</button><button class="grp-lien grp-lien--rouge" type="button" data-retirer="${k}">${x(T('retirer', 'Remove'))}</button></div>` : '';
   return `<li class="grp-l" data-statut="${x(st)}"><div class="grp-li"><span class="grp-nom">${x(p.nom)}${k === v.moi ? ` <span class="grp-moi">(${x(T('moi', 'you'))})</span>` : ''}</span><span class="grp-pil" data-s="${x(st)}"><i></i>${x(STATUT[st])}</span></div>${actions}</li>`;
  }).join('');
  const annuler = !annule && attente && v.organisateur
   ? `<button class="grp-bt grp-bt--danger" type="button" data-annuler>${x(T('annuler', 'Cancel the group'))}</button><p class="grp-cap grp-cap--c">${x(T('annuler_note', 'Unpaid spots go back on sale. Paid tickets stay valid.'))}</p>` : '';
  let tete = racine.querySelector('.grp-tete');
  if (!tete) { tete = document.createElement('div'); tete.className = 'grp-tete'; racine.insertBefore(tete, titre); }
  tete.innerHTML = tag;
  const plus = !annule && attente && v.organisateur && actives.length < 10
   ? `<div class="grp-plus"><button class="grp-bt grp-bt--ligne" type="button" data-ouvrir="ami" aria-expanded="false">+ ${x(T('ajouter', 'Add a friend'))}</button><button class="grp-bt grp-bt--ligne" type="button" data-ouvrir="soiree" aria-expanded="false">+ ${x(T('autre', 'Add another party'))}</button></div>
   <form class="grp-carte grp-f grp-ajout" data-volet="ami" hidden novalidate><div class="grp-ch"><label for="ga-n">${x(T('prenom', 'First name'))}</label><input id="ga-n" name="nom" autocomplete="off" maxlength="60" required aria-describedby="ga-n-e"><p class="grp-err" id="ga-n-e"></p></div>
    <div class="grp-ch"><label for="ga-e">${x(T('email', 'Email'))}</label><input id="ga-e" name="email" type="email" inputmode="email" autocomplete="off" maxlength="254" required aria-describedby="ga-e-e"><p class="grp-err" id="ga-e-e"></p></div>
    <button class="mk-btn mk-btn--org grp-b" type="submit">${x(T('ajouter_ok', 'Add to the group'))}</button></form>
   <div class="grp-carte grp-autre" data-volet="soiree" hidden><p class="grp-cap">${x(T('autre_p', 'Same people, a new link each for the party you pick.'))}</p><div class="grp-autre-l" data-autres></div></div>` : '';
  zone.innerHTML = `${suivi}${part}<ul class="grp-ls grp-carte">${lignes}</ul>${plus}${annuler}`;
  dire(annule ? T('annule', 'This group was cancelled. Unpaid spots are back on sale; paid tickets stay valid.')
   : attente ? '' : actives.every(p => p.statut === 'paye') ? T('tout_paye', 'Everyone has paid.') : (fini ? T('fini', 'The payment window is closed.') : ''));
  const r = zone.querySelector('[data-grp-reste]');
  if (r) minuterie = setInterval(() => { r.textContent = reste(v.expire); }, 1000);
 }

 async function modifier(v, t, corps, b, fonction = 'groupe-annuler', extra = null) {
  b.disabled = true; dire('');
  const fin = window.mkCharge ? window.mkCharge(b) : () => {};
  try {
   const { ok, d } = await poster(fonction, { g: v.groupe, t, ...(corps || {}), ...(extra || {}) });
   if (!ok || !Array.isArray(d.parts)) throw new Error(d.error || T('erreur', 'Something went wrong. Please try again.'));
   fin(true); return d;
  } catch (e) { fin(false); b.disabled = false; dire(e.message); return null; }
 }

 /* autres soirées en vente de la même destination, pour un nouveau groupe avec les mêmes personnes */
 async function autresSoirees(v, liste) {
  if (liste.dataset.charge) return;
  liste.dataset.charge = '1';
  liste.setAttribute('aria-busy', 'true');
  liste.innerHTML = '<div class="grp-sq grp-sq--b"></div><div class="grp-sq grp-sq--b"></div>';
  let o = null;
  try { const r = await fetch(FN + 'offres'); o = r.ok ? await r.json() : null; } catch (e) { o = null; }
  liste.removeAttribute('aria-busy');
  if (!o) { delete liste.dataset.charge; liste.innerHTML = `<p class="grp-cap" role="alert">${x(TX['commun.reseau'] || 'Check your connection and try again.')}</p>`; return; } /* rouvrir réessaie */
  const soirees = (o && Array.isArray(o.soirees)) ? o.soirees : [];
  const ici = soirees.find(s => s.id === v.ticketId);
  const autres = soirees.filter(s => s.id !== v.ticketId && (!ici || s.groupe === ici.groupe)).slice(0, 12);
  liste.innerHTML = autres.length
   ? autres.map(s => `<button class="grp-bt grp-bt--ligne grp-autre-b" type="button" data-autre="${x(s.id)}"><span>${x(s.nom)}</span><span class="grp-cap">${x([s.quand, prix(s.prix, s.devise)].filter(Boolean).join(' · '))}</span></button>`).join('')
   : `<p class="grp-cap">${x(T('autre_vide', 'No other party is on sale right now.'))}</p>`;
 }

 async function suivre(g, t) {
  titre.textContent = T('titre', 'Your group');
  /* squelette à la forme du suivi pendant le chargement */
  zone.setAttribute('aria-busy', 'true');
  zone.innerHTML = '<div class="grp-sq grp-sq--s"></div><div class="grp-sq grp-sq--p"></div><div class="grp-sq grp-sq--l"></div>';
  let panne = ''; /* coupure ou serveur en panne : le lien, lui, est peut-être bon */
  const lire = async () => {
   try {
    const r = await fetch(`${FN}groupe-etat?g=${encodeURIComponent(g)}&t=${encodeURIComponent(t)}`, { cache: 'no-store' });
    const d = r.ok ? await r.json() : null;
    if (d && Array.isArray(d.parts)) return d;
    panne = r.status >= 400 && r.status < 500 ? '' : T('erreur', 'Something went wrong. Please try again.');
   } catch (e) { panne = T('reseau', 'Check your connection and try again.'); }
   return null;
  };
  let v = await lire();
  zone.removeAttribute('aria-busy');
  if (!v) { zone.innerHTML = ''; intro.textContent = ''; dire(panne || T('lien_mort', 'This group link doesn’t work.')); return; }
  rendre(v, t);
  /* retour arrière depuis Stripe : le navigateur rend la page telle quelle, bouton bloqué ; il revit et l'état est relu */
  addEventListener('pageshow', async ev => { if (!ev.persisted) return; rendre(v, t); const d = await lire(); if (d) { v = d; rendre(v, t); } });
  /* ajouter un ami : erreurs au départ du champ, effacées à la saisie (comme la création) */
  const erreurAjout = i => (i.name === 'nom' ? (i.value.trim() ? '' : T('prenom_requis', 'Enter a first name.')) : (EMAIL.test(i.value.trim()) ? '' : T('email_invalide', 'Enter a valid email address.')));
  const montrer = (i, e) => { document.getElementById(i.id + '-e').textContent = e; i.setAttribute('aria-invalid', e ? 'true' : 'false'); };
  zone.addEventListener('focusout', ev => { const i = ev.target; if (i.matches('.grp-ajout input') && i.value !== '') montrer(i, erreurAjout(i)); });
  zone.addEventListener('input', ev => { if (ev.target.matches('.grp-ajout input')) montrer(ev.target, ''); });
  zone.addEventListener('submit', async ev => {
   const f = ev.target.closest('.grp-ajout');
   if (!f) return;
   ev.preventDefault();
   let premier = null;
   for (const i of f.querySelectorAll('input')) { const e = erreurAjout(i); montrer(i, e); if (e && !premier) premier = i; }
   if (premier) { premier.focus(); return; }
   const d = await modifier(v, t, null, f.querySelector('button'), 'groupe-ajouter', { ami: { nom: f.nom.value.trim(), email: f.email.value.trim() } });
   if (d) { v = d; rendre(v, t); }
  });
  zone.addEventListener('click', async ev => {
   const b = ev.target.closest('button');
   if (!b || b.disabled) return;
   if (b.hasAttribute('data-payer')) return payer(v.groupe, t, b);
   if (b.dataset.pour) return payer(v.groupe, v.parts[+b.dataset.pour].t, b, t);
   if (b.dataset.lien) {
    const p = v.parts[+b.dataset.lien], url = lienDe(v.groupe, p.t);
    if (partage()) { try { await navigator.share({ title: v.nomSoiree, url }); } catch (e) { /* partage annulé */ } return; }
    try { await navigator.clipboard.writeText(url); dire(T('copie', 'Link copied')); } catch (e) { window.prompt('', url); }
    return;
   }
   if (b.dataset.retirer) {
    const k = +b.dataset.retirer, nom = v.parts[k].nom;
    if (!(await confirmer({ titre: T('retirer_t', 'Remove {name}?', { name: nom }), texte: T('retirer_p', '{name}’s spot goes back on sale now and {name} gets an email.', { name: nom }), oui: T('retirer_ok', 'Remove {name}', { name: nom }), non: T('garder_ami', 'Keep {name}', { name: nom }) }))) return;
    const d = await modifier(v, t, { ami: k }, b);
    if (d) { v = d; rendre(v, t); }
    return;
   }
   if (b.dataset.ouvrir) {
    const volet = zone.querySelector(`[data-volet="${b.dataset.ouvrir}"]`), ouvert = volet.hidden;
    if (window.mkMontrer) window.mkMontrer(volet, ouvert); else volet.hidden = !ouvert;
    b.setAttribute('aria-expanded', String(ouvert));
    if (ouvert && b.dataset.ouvrir === 'ami') volet.querySelector('input').focus();
    if (ouvert && b.dataset.ouvrir === 'soiree') autresSoirees(v, zone.querySelector('[data-autres]'));
    return;
   }
   if (b.dataset.autre) {
    b.disabled = true;
    const fin = window.mkCharge ? window.mkCharge(b) : () => {};
    const { ok, d } = await poster('groupe-creer', { ticketId: b.dataset.autre, depuis: { g: v.groupe, t } }).catch(() => ({ ok: false, d: {} }));
    if (ok && d.lien) { fin(true); location.href = d.lien; return; }
    fin(false); b.disabled = false; dire(d.error || T('erreur', 'Something went wrong. Please try again.'));
    return;
   }
   if (b.hasAttribute('data-annuler')) {
    if (!(await confirmer({ titre: T('confirmer_t', 'Cancel this group?'), texte: T('confirmer_p', 'Unpaid spots for {event} go back on sale now. Paid tickets stay valid. Friends who haven’t paid get an email.', { event: v.nomSoiree }), oui: T('annuler', 'Cancel the group'), non: T('garder', 'Keep the group') }))) return;
    const d = await modifier(v, t, {}, b);
    if (d) { v = d; rendre(v, t); }
   }
  });
 }

 if (q.get('nouveau')) creer();
 else if (q.get('g') && q.get('t')) suivre(q.get('g'), q.get('t'));
 else { titre.textContent = T('titre', 'Your group'); dire(T('lien_mort', 'This group link doesn’t work.')); }
})();
