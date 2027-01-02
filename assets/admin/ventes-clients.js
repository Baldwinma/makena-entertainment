// Page Ventes, vue Clients : qui achète, quand, avec quel code, venu d'où ; liens d'invitation, listes d'inscrits, paiements en groupe.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { chaleur, creneau, codesPromo } from './ventes-dash-calc.js';
import { argent, nombre, section, barres, vide, deux } from './ventes-pieces.js';
import { ligneCommande } from './ventes-commandes.js';

etendre({
  vk_acheteurs: ['acheteurs', 'buyers'], vk_reviennent: ['ont acheté 2 fois ou plus', 'bought twice or more'], vk_par_commande: ['billets par commande', 'tickets per order'],
  vk_chaleur: ['Quand les gens achètent', 'When people buy'], vk_chaleur_aide: ['Touchez une case pour voir ses commandes.', 'Tap a cell to see its orders.'], vk_creneau: ['{j}, de {de} h à {a} h : {n} commandes', '{j}, {de}:00 to {a}:00: {n} orders'], vk_creneau_1: ['{j}, de {de} h à {a} h : 1 commande', '{j}, {de}:00 to {a}:00: 1 order'],
  vk_codes: ['Codes promo et ambassadeurs', 'Promo codes and ambassadors'], vk_codes_vide: ['Aucun code utilisé pour ces filtres.', 'No code used for these filters.'],
  vk_usages: ['{n} commandes', '{n} orders'], vk_usages_1: ['1 commande', '1 order'], vk_usages_max: ['{n} sur {m} utilisations', '{n} of {m} uses'], vk_remise: ['remise {m}', '{m} off'], vk_promo: ['Code promo', 'Promo code'],
  vk_actif: ['actif', 'active'], vk_expire: ['expiré', 'expired'], vk_epuise: ['plafond atteint', 'cap reached'], vk_inactif: ['désactivé', 'off'],
  vk_sources: ['Ventes par provenance', 'Sales by source'], vk_direct: ['Direct', 'Direct'], vk_vide: ['Aucune vente pour ces filtres.', 'No sales for these filters.'],
  vk_invits: ['Liens d’invitation', 'Invite links'], vk_invit: ['{n} soirées, {c} codes gagnés', '{n} nights, {c} codes earned'], vk_invits_vide: ['Aucune soirée achetée avec un lien d’invitation.', 'No night bought with an invite link yet.'],
});

const HEURES = 3; // une case = 3 heures
const INVITS_MAX = 10, CRENEAU_MAX = 12, CODES_MAX = 12;
const JOURS = { fr: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };

function trioClients(ctx) {
  const { r } = ctx, parClient = new Map();
  r.commandes.forEach(c => { const m = String(c.email || '').toLowerCase(); if (m) parClient.set(m, (parClient.get(m) || 0) + 1); });
  const billets = r.commandes.filter(c => c.type !== 'voyage');
  const moyenne = billets.length ? r.totaux.billets / billets.length : 0;
  return el('dl', { class: 'vz-trio vz-trio--haut', 'data-vz-clients': true }, ...[[nombre(r.totaux.acheteurs), 'vk_acheteurs'], [nombre([...parClient.values()].filter(n => n > 1).length), 'vk_reviennent'], [moyenne.toLocaleString(undefined, { maximumFractionDigits: 1 }), 'vk_par_commande']]
    .map(([v, k]) => el('div', {}, el('dt', { texte: t(k) }), el('dd', { texte: v }))));
}

function blocChaleur(ctx) {
  const { r, etat } = ctx, fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const liste = r.commandes.filter(c => c.date && !Number.isNaN(new Date(c.date).getTime()));
  const titre = ctx.nom('bloc.chaleur', t('vk_chaleur'));
  if (!liste.length) return section('chaleur', titre, {}, vide(t('vk_vide')));
  const jours = JOURS[document.documentElement.lang] || JOURS.fr, n = 24 / HEURES;
  const grille = chaleur(liste, { fuseau }).grille.map(l => Array.from({ length: n }, (_, k) => l.slice(k * HEURES, (k + 1) * HEURES).reduce((a, b) => a + b, 0)));
  const max = Math.max(1, ...grille.flat());
  const dire = (j, k) => t('vk_creneau', { j: jours[j], de: k * HEURES, a: (k + 1) * HEURES, n: nombre(grille[j][k]) });
  const resultat = el('div', { 'data-vz-creneau': true, 'aria-live': 'polite' }, el('p', { class: 'vz-s', texte: t('vk_chaleur_aide') }));
  const montrer = (j, k) => {
    etat.creneau = [j, k];
    remplir(resultat, el('p', { class: 'vz-s', texte: dire(j, k) }), deux(...liste.filter(c => { const [a, h] = creneau(c.date, fuseau); return a === j && Math.floor(h / HEURES) === k; }).slice(0, CRENEAU_MAX).map(c => ligneCommande(ctx, c))));
    cases.querySelectorAll('[data-vz-case]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vzCase === `${j}-${k}`)));
  };
  const cases = el('div', { class: 'vz-chaleur', role: 'group', 'aria-label': titre }, el('span'), ...grille[0].map((_, k) => el('span', { 'aria-hidden': 'true', texte: `${k * HEURES} h` })),
    ...grille.flatMap((l, j) => [el('span', { class: 'vz-ch-j', texte: jours[j] }), ...l.map((v, k) => (v
      ? el('button', { type: 'button', 'data-vz-case': `${j}-${k}`, 'aria-pressed': 'false', 'aria-label': dire(j, k), title: dire(j, k), style: `--v:${Math.round(20 + 80 * v / max)}%`, onclick: () => montrer(j, k) })
      : el('i', { 'aria-hidden': 'true' })))]));
  if (etat.creneau && grille[etat.creneau[0]]?.[etat.creneau[1]]) montrer(...etat.creneau);
  return section('chaleur', titre, {}, cases, resultat);
}

function blocCodes(ctx) {
  const { r } = ctx, { lignes } = codesPromo(r.commandes, ctx.donnees.codes || [], { auj: ctx.auj });
  return section('codes', ctx.nom('bloc.codes', t('vk_codes')), {}, lignes.length ? barres(lignes.slice(0, CODES_MAX).map(l => ({
    nom: l.ambassadeur ? `${l.code}, ${l.ambassadeur}` : l.code, v: l.encaisse, texte: argent(l.encaisse, r.devise),
    sous: [l.max ? t('vk_usages_max', { n: nombre(l.commandes), m: nombre(l.max) }) : t('vk_usages', { n: nombre(l.commandes) }), l.etat ? t('vk_' + l.etat) : ''].filter(Boolean).join(', '),
    sousDroite: l.remise ? t('vk_remise', { m: argent(l.remise, r.devise) }) : '',
    faire: l.commandes ? () => ctx.voirCommandes({ code: l.code }) : null, attrs: { 'data-vt-code': l.code } })), { couleur: 'var(--vz-mg)' }) : vide(t('vk_codes_vide')));
}

/* Encaissé selon la pub ou le lien qui a amené l'acheteur (utm_source) ; « Direct » toujours en dernier. */
function blocSources(ctx) {
  const { r } = ctx, par = new Map();
  for (const c of r.commandes) {
    const id = c.source || 'direct', x = par.get(id) || { id, encaisse: 0, commandes: 0, campagnes: new Set() };
    x.encaisse += Number(c.montant) || 0; x.commandes += 1; if (c.campagne) x.campagnes.add(c.campagne);
    par.set(id, x);
  }
  const l = [...par.values()].sort((a, b) => (a.id === 'direct') - (b.id === 'direct') || b.encaisse - a.encaisse);
  return section('sources', ctx.nom('bloc.sources', t('vk_sources')), {}, l.length ? barres(l.map(x => ({ nom: x.id === 'direct' ? t('vk_direct') : x.id.charAt(0).toUpperCase() + x.id.slice(1), v: x.encaisse, texte: argent(x.encaisse, r.devise),
    sous: t('vk_usages', { n: nombre(x.commandes) }), sousDroite: [...x.campagnes].slice(0, 3).join(', '), couleur: x.id === 'direct' ? 'var(--mut)' : 'var(--vz-tq)', attrs: { 'data-vz-source': x.id } }))) : vide(t('vk_vide')));
}

/* Du plus actif au moins actif : soirées achetées par les amis et codes gagnés (toutes périodes). */
function blocInvits(ctx) {
  const l = (Array.isArray(ctx.donnees.invitations) ? ctx.donnees.invitations : []).slice(0, INVITS_MAX);
  return section('invits', ctx.nom('bloc.invits', t('vk_invits')), {}, l.length ? barres(l.map(x => ({ nom: x.nom || x.email || x.code, v: Number(x.soirees) || 0, sous: t('vk_invit', { n: nombre(x.soirees), c: nombre(x.cadeaux) }), attrs: { 'data-vz-invit': x.code } })), { couleur: 'var(--vz-or)' }) : vide(t('vk_invits_vide')));
}

export function vueClients(ctx) {
  const { vu } = ctx;
  ctx.plis.listes.renommer(ctx.nom('bloc.listes', t('vk_listes'))); /* gardé d'un filtre à l'autre : seul son titre peut changer */
  return [
    trioClients(ctx),
    vu('bloc.chaleur') ? blocChaleur(ctx) : null,
    deux(...[vu('bloc.codes') ? blocCodes(ctx) : null, vu('bloc.sources') ? blocSources(ctx) : null, vu('bloc.invits') ? blocInvits(ctx) : null].filter(Boolean)),
    vu('bloc.listes') ? ctx.plis.listes : null,
  ];
}
