// Écran « Billets et prix » : soirées rangées sous leur destination (repliables, recherche), sélection de soirées
// et changements en masse (lieu, prix des paliers, places), ajout d'une soirée depuis sa destination.
// Les envois passent par les fonctions existantes (admin-ticket-config, admin-event-content), un palier à la fois.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';

etendre({
  ba_autres: ['Autres billets', 'Other tickets'], ba_soirees: ['{n} billets', '{n} tickets'], ba_soiree_1: ['1 billet', '1 ticket'],
  ba_tout_choisir: ['Choisir tous les billets de {x}', 'Select every ticket of {x}'], ba_choisir: ['Choisir {x}', 'Select {x}'],
  ba_choisis: ['{n} billets choisis', '{n} tickets selected'], ba_choisi_1: ['1 billet choisi', '1 ticket selected'], ba_vider: ['Tout désélectionner', 'Clear selection'],
  ba_masse: ['Modifier en une fois', 'Change in one go'], ba_quoi: ['Que changer ?', 'What to change?'],
  ba_q_prix: ['Prix', 'Price'], ba_q_places: ['Places', 'Seats'], ba_q_lieu: ['Lieu', 'Venue'],
  ba_palier: ['Paliers concernés', 'Tiers affected'], ba_tous_paliers: ['Tous les paliers', 'All tiers'],
  ba_mode: ['Comment', 'How'], ba_m_fixer: ['Fixer à', 'Set to'], ba_m_pct: ['Ajouter un pourcentage', 'Add a percentage'], ba_m_plus: ['Ajouter un montant', 'Add an amount'],
  ba_valeur: ['Valeur', 'Value'], ba_valeur_aide: ['Négatif pour baisser (ex. -10).', 'Negative to lower (e.g. -10).'],
  ba_places_aide: ['Vide : places illimitées.', 'Empty: unlimited seats.'], ba_lieu_aide: ['Vide : lieu d’origine du billet.', 'Empty: the ticket’s original venue.'],
  ba_verifier: ['Vérifier', 'Review'], ba_resume: ['{p} paliers de {n} billets seront changés.', '{p} tiers across {n} tickets will change.'],
  ba_resume_lieu: ['Le lieu de {n} billets sera changé.', 'The venue of {n} tickets will change.'],
  ba_appliquer: ['Appliquer', 'Apply'], ba_annuler: ['Annuler', 'Cancel'], ba_en_cours: ['Envoi {i} sur {n}…', 'Sending {i} of {n}…'],
  ba_fait: ['{n} changements enregistrés.', '{n} changes saved.'], ba_echecs: ['{n} changements enregistrés, {e} refusés.', '{n} changes saved, {e} refused.'],
  ba_rien: ['Aucun palier ne correspond à ce choix.', 'No tier matches this choice.'], ba_err_valeur: ['Entrez un nombre.', 'Enter a number.'],
  ba_ajout: ['Ajouter un billet', 'Add a ticket'], ba_cherche_rien: ['Aucun billet ne correspond.', 'No ticket matches.'],
});

const CLE_OUVERTS = 'mk-billets-ouverts';
const lireOuverts = () => { try { const v = JSON.parse(localStorage.getItem(CLE_OUVERTS)); return Array.isArray(v) ? new Set(v) : null; } catch { return null; } };
const cleDe = id => String(id).replace(/^site_/, '').split('_')[0];

/** Range les billets : destination de la page qui les vend, sinon celle des billets au même préfixe, sinon « Autres ». */
export function rangerBillets(tickets, rangement = {}, destinations = []) {
  const titres = new Map(destinations.map(d => [d.id, d.titre]));
  const parPrefixe = new Map();
  for (const tk of tickets) { const d = rangement[tk.id]; if (d) { const k = cleDe(tk.id); parPrefixe.set(k, parPrefixe.get(k) || d); } }
  const groupes = new Map();
  for (const tk of tickets) {
    const d = rangement[tk.id] || parPrefixe.get(cleDe(tk.id)) || '';
    if (!groupes.has(d)) groupes.set(d, { id: d, titre: d ? titres.get(d) || d : t('ba_autres'), tickets: [] });
    groupes.get(d).tickets.push(tk);
  }
  const ordre = destinations.map(d => d.id);
  return [...groupes.values()].sort((a, b) => (!a.id) - (!b.id) || (ordre.indexOf(a.id) + 1 || 99) - (ordre.indexOf(b.id) + 1 || 99));
}

/**
 * tickets : admin-ticket-config ; blocs : Map ticketId → <details> du billet ; envoyerPrix(corps) / envoyerLieu(corps) : POST ;
 * cherche : champ de recherche ; ajouter(destinationId) : nouveau billet du site ; fini() : recharger l'écran.
 */
export function arbreBillets({ tickets, rangement, destinations, blocs, cherche, envoyerPrix, envoyerLieu, ajouter, annoncer, fini }) {
  const choisis = new Set();
  const groupes = rangerBillets(tickets, rangement, destinations);
  const cases = new Map();
  const ouverts = lireOuverts();
  const garder = () => { try { localStorage.setItem(CLE_OUVERTS, JSON.stringify(vues.filter(v => v.d.open).map(v => v.g.id || 'autres'))); } catch { /* stockage indisponible */ } };
  const caseBillet = tk => {
    const c = el('input', { type: 'checkbox', class: 'ad-ba-case', 'data-ba-choisir': tk.id, 'aria-label': t('ba_choisir', { x: tk.name }) });
    c.addEventListener('change', () => { if (c.checked) choisis.add(tk.id); else choisis.delete(tk.id); maj(); });
    cases.set(tk.id, c);
    return el('span', { class: 'ad-ba-cible' }, c);
  };
  const vues = groupes.map(g => {
    const tout = el('input', { type: 'checkbox', class: 'ad-ba-case', 'data-ba-tout': g.id || 'autres', 'aria-label': t('ba_tout_choisir', { x: g.titre }) });
    tout.addEventListener('change', () => { for (const tk of g.tickets) { const c = cases.get(tk.id); if (c.closest('[hidden]')) continue; c.checked = tout.checked; if (tout.checked) choisis.add(tk.id); else choisis.delete(tk.id); } maj(); });
    const items = g.tickets.map(tk => { const b = blocs.get(tk.id); b.querySelector(':scope > summary').prepend(caseBillet(tk)); return b; });
    const n = g.tickets.length;
    const d = el('details', { class: 'ad-ba-groupe', 'data-ba-groupe': g.id || 'autres', open: ouverts ? ouverts.has(g.id || 'autres') : groupes.length <= 2 },
      el('summary', {}, el('span', { class: 'ad-ba-cible' }, tout), el('span', { class: 'ad-ba-nom', texte: g.titre }), el('span', { class: 'ad-meta', 'data-ba-compte': true, texte: t(n === 1 ? 'ba_soiree_1' : 'ba_soirees', { n }) })),
      el('div', { class: 'ad-ba-corps' }, ...items,
        g.id ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret', 'data-ba-ajout': g.id, onclick: () => ajouter(g.id) }, '+ ' + t('ba_ajout')) : null));
    d.addEventListener('toggle', () => garder());
    return { g, d, tout };
  });
  const rien = el('p', { class: 'ad-note', 'data-ba-rien': true, hidden: true, texte: t('ba_cherche_rien') });
  cherche.addEventListener('input', () => {
    const q = cherche.value.trim().toLowerCase();
    let vus = 0;
    for (const { g, d } of vues) {
      let n = 0;
      for (const tk of g.tickets) { const b = blocs.get(tk.id); b.hidden = !!q && !b.dataset.nom.includes(q); if (!b.hidden) n++; }
      d.hidden = n === 0; if (q && n) d.open = true; vus += n;
    }
    rien.hidden = vus > 0;
  });

  /* barre de sélection + panneau des changements en masse */
  const compte = el('p', { class: 'ad-ba-compte', role: 'status' });
  const quoi = el('select', { id: 'ba-quoi' }, ...['prix', 'places', 'lieu'].map(v => el('option', { value: v, texte: t('ba_q_' + v) })));
  const noms = [...new Set(tickets.flatMap(tk => tk.tiers.map(x => x.name)))].sort();
  const palier = el('select', { id: 'ba-palier' }, el('option', { value: '', texte: t('ba_tous_paliers') }), ...noms.map(n => el('option', { value: n, texte: n })));
  const mode = el('select', { id: 'ba-mode' }, ...['fixer', 'pct', 'plus'].map(v => el('option', { value: v, texte: t('ba_m_' + v) })));
  const valeur = el('input', { id: 'ba-valeur', inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': 'ba-valeur-aide ba-err' });
  const aideValeur = el('p', { class: 'ad-aide', id: 'ba-valeur-aide' });
  const err = el('p', { class: 'ad-err', id: 'ba-err', role: 'alert' });
  const resume = el('p', { class: 'ad-ba-resume', 'data-ba-resume': true, hidden: true });
  const champ = (id, lib, input, aide) => el('div', { class: 'ad-champ', 'data-ba-champ': id }, el('label', { for: id, texte: lib }), input, aide || null);
  const cPalier = champ('ba-palier', t('ba_palier'), palier), cMode = champ('ba-mode', t('ba_mode'), mode);
  let plan = null;
  const verifier = el('button', { type: 'button', class: 'ad-bt', 'data-ba-verifier': true, texte: t('ba_verifier') });
  const appliquer = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ba-appliquer': true, hidden: true, texte: t('ba_appliquer') });
  const annuler = el('button', { type: 'button', class: 'ad-bt ad-bt--discret', hidden: true, texte: t('ba_annuler') });
  const panneau = el('div', { class: 'ad-ba-panneau', id: 'ba-panneau', hidden: true },
    el('h3', { texte: t('ba_masse') }),
    el('div', { class: 'ad-ba-champs' }, champ('ba-quoi', t('ba_quoi'), quoi), cPalier, cMode, champ('ba-valeur', t('ba_valeur'), valeur, aideValeur)),
    err, resume, el('div', { class: 'ad-actions' }, verifier, appliquer, annuler));
  const ouvrir = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ba-ouvrir': true, 'aria-expanded': 'false', 'aria-controls': 'ba-panneau', texte: t('ba_masse') });
  const vider = el('button', { type: 'button', class: 'ad-bt ad-bt--discret', texte: t('ba_vider') });
  const barre = el('div', { class: 'ad-ba-barre', 'data-ba-barre': true, hidden: true }, el('div', { class: 'ad-ba-barre-l' }, compte, el('div', { class: 'ad-ba-barre-bts' }, vider, ouvrir)), panneau);

  const remettre = () => { plan = null; resume.hidden = true; appliquer.hidden = true; annuler.hidden = true; verifier.hidden = false; err.textContent = ''; };
  const formeChamps = () => {
    const q = quoi.value;
    cPalier.hidden = q === 'lieu'; cMode.hidden = q !== 'prix';
    valeur.inputMode = q === 'lieu' ? 'text' : q === 'places' ? 'numeric' : 'decimal';
    aideValeur.textContent = q === 'lieu' ? t('ba_lieu_aide') : q === 'places' ? t('ba_places_aide') : mode.value === 'fixer' ? '' : t('ba_valeur_aide');
    remettre();
  };
  [quoi, mode].forEach(s => s.addEventListener('change', formeChamps));
  [palier, valeur].forEach(s => s.addEventListener('input', remettre));
  function maj() {
    const n = choisis.size;
    barre.hidden = n === 0;
    compte.textContent = t(n === 1 ? 'ba_choisi_1' : 'ba_choisis', { n });
    for (const { g, tout } of vues) { const k = g.tickets.filter(tk => choisis.has(tk.id)).length; tout.checked = k > 0 && k === g.tickets.length; tout.indeterminate = k > 0 && k < g.tickets.length; }
    if (!n) { panneau.hidden = true; ouvrir.setAttribute('aria-expanded', 'false'); }
    remettre();
  }
  vider.addEventListener('click', () => { choisis.clear(); cases.forEach(c => { c.checked = false; }); maj(); });
  ouvrir.addEventListener('click', () => { const v = panneau.hidden; panneau.hidden = !v; ouvrir.setAttribute('aria-expanded', String(v)); if (v) quoi.focus(); });

  /* calcule la liste des envois ; null + message si la saisie ne va pas */
  const preparer = () => {
    const q = quoi.value, brut = valeur.value.trim().replace(',', '.');
    const sel = tickets.filter(tk => choisis.has(tk.id));
    if (q === 'lieu') return sel.map(tk => ({ lieu: true, corps: { ticketId: tk.id, location: valeur.value.trim() } }));
    if (q === 'places' && brut !== '' && !/^\d+$/.test(brut)) return null;
    if (q === 'prix' && !/^-?\d+(\.\d{1,2})?$/.test(brut)) return null;
    const x = Number(brut);
    const envois = [];
    for (const tk of sel) for (const tr of tk.tiers) {
      if (palier.value && tr.name !== palier.value) continue;
      let prix = tr.effectivePrice, cap = tr.effectiveCapacity ?? null;
      if (q === 'places') cap = brut === '' ? null : x;
      else prix = Math.max(0, Math.round(mode.value === 'fixer' ? x * 100 : mode.value === 'pct' ? prix * (1 + x / 100) : prix + x * 100));
      envois.push({ corps: { ticketId: tk.id, tierId: tr.id, priceCents: prix, capacity: cap }, billet: tk.id });
    }
    return envois;
  };
  verifier.addEventListener('click', () => {
    const e = preparer();
    if (!e) { err.textContent = t('ba_err_valeur'); valeur.setAttribute('aria-invalid', 'true'); valeur.focus(); return; }
    valeur.removeAttribute('aria-invalid');
    if (!e.length) { err.textContent = t('ba_rien'); return; }
    plan = e;
    resume.textContent = quoi.value === 'lieu' ? t('ba_resume_lieu', { n: e.length }) : t('ba_resume', { p: e.length, n: new Set(e.map(x => x.billet)).size });
    resume.hidden = false; verifier.hidden = true; appliquer.hidden = false; annuler.hidden = false; appliquer.focus();
  });
  annuler.addEventListener('click', () => { remettre(); verifier.focus(); });
  appliquer.addEventListener('click', async () => {
    if (!plan) return;
    const liste = plan; let ok = 0, ko = 0;
    appliquer.disabled = annuler.disabled = true;
    for (const [i, x] of liste.entries()) {
      resume.textContent = t('ba_en_cours', { i: i + 1, n: liste.length });
      try { await (x.lieu ? envoyerLieu(x.corps) : envoyerPrix(x.corps)); ok++; } catch { ko++; }
    }
    appliquer.disabled = annuler.disabled = false;
    annoncer(ko ? t('ba_echecs', { n: ok, e: ko }) : t('ba_fait', { n: ok }), { ton: ko ? 'erreur' : 'ok' });
    if (ok) await fini();
    else remettre();
  });
  formeChamps();
  return el('div', { class: 'ad-ba' }, ...vues.map(v => v.d), rien, barre);
}

