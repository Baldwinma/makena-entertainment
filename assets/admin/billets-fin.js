// Billetterie : date limite des releases. Ligne et panneau « commun » d'une destination, et choix d'une phase
// (date commune, sa date, aucune). La release se ferme à minuit ; la suivante s'ouvre toute seule.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { interrupteur } from './mouvement.js';
import { jour, nombre } from './ventes-pieces.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { champ, confirmer, ligne, pied, refus, segments } from './billets-pieces.js';
import { aPart, avecCommuns, communeDe, releasesDe } from './billets-fin-calc.js';
import { montrer } from './ouverture.js';

etendre({
  bf_titre: ['Date limite des releases', 'Release deadlines'], bf_aucune_l: ['Aucune', 'None'], bf_jusque: ['{x} jusqu’au {d}', '{x} until {d}'], bf_finie: ['{x} terminée le {d}', '{x} ended {d}'],
  bf_part: ['{n} billets à part', '{n} tickets on their own'], bf_part_1: ['1 billet à part', '1 ticket on its own'],
  bf_aide: ['La date vaut pour les soirées et les pass de cette destination. À minuit, heure du lieu, le prix passe à la release suivante. Le site affiche la date.', 'The date applies to every event and pass of this destination. At midnight, venue time, the price moves to the next release. The site shows the date.'],
  bf_n: ['{n} billets', '{n} tickets'], bf_1: ['1 billet', '1 ticket'], bf_jour: ['Dernier jour, {x}', 'Last day, {x}'], bf_dernier: ['Dernier jour', 'Last day'],
  bf_apart_t: ['Réglés à part', 'Set on their own'], bf_apart_p: ['Ces billets ne suivent pas la date commune :', 'These tickets do not follow the shared date:'],
  bf_tous: ['Appliquer la date commune à tous', 'Apply the shared date to all'], bf_tous_t: ['Appliquer la date commune à tous ?', 'Apply the shared date to all?'], bf_tous_p: ['Les réglages à part de {x} seront effacés.', 'The separate settings of {x} will be erased.'], bf_tous_ok: ['Appliquer à tous', 'Apply to all'],
  bf_enr: ['Enregistrer', 'Save'], bf_ok: ['Dates limites enregistrées. Le site suit d’ici une minute.', 'Deadlines saved. The site follows within a minute.'], bf_err: ['Choisissez une date.', 'Pick a date.'], bf_conflit: ['Réglage modifié ailleurs. Rechargez la page.', 'Changed elsewhere. Reload the page.'],
  bf_passe_t: ['Fermer {x} tout de suite ?', 'Close {x} right now?'], bf_passe_p: ['Cette date est déjà passée : le prix monte dès l’enregistrement.', 'This date has already passed: the price goes up as soon as you save.'], bf_passe_ok: ['Fermer maintenant', 'Close now'],
  bf_lib: ['Date limite', 'Deadline'], bf_commun: ['Commune', 'Shared'], bf_date: ['Sa date', 'Own date'], bf_aucune: ['Aucune', 'None'],
  bf_suit: ['Suit la date de {d} : {x}.', 'Follows the {d} date: {x}.'], bf_suit_0: ['Suit {d} : pas de date commune pour cette phase.', 'Follows {d}: no shared date for this phase.'], bf_sans: ['Reste en vente jusqu’à la dernière place.', 'Stays on sale until the last spot.'],
});

const LIEUX = [
  [/portug|portim|algarve|lisbo|carvoeiro|albufeira|\bfaro\b|\bporto\b/i, 'Europe/Lisbon'],
  [/paris|france|marseille|\blyon\b|\bnice\b|cannes/i, 'Europe/Paris'],
  [/london|londres|united kingdom|england|manchester|birmingham/i, 'Europe/London'],
  [/spain|espa[nñ]a|ibiza|barcelona|madrid|marbella/i, 'Europe/Madrid'],
  [/belgi|brussels|bruxelles/i, 'Europe/Brussels'],
  [/netherlands|amsterdam|rotterdam/i, 'Europe/Amsterdam'],
  [/germany|berlin|hamburg|frankfurt/i, 'Europe/Berlin'],
  [/ghana|accra/i, 'Africa/Accra']
];

/** Aujourd'hui (AAAA-MM-JJ) à l'heure du lieu : une release se ferme à la fin du jour là-bas (même règle que lib/fuseau.js). */
export function jourAuLieu(lieu, maintenant = new Date()) {
  const x = String(lieu || ''), timeZone = (LIEUX.find(([mots]) => mots.test(x)) || [])[1] || 'America/New_York';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(maintenant);
}

const long = iso => jour(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const messageFin = e => (e?.statut === 409 ? t('bf_conflit') : refus(e));
/** Une date déjà passée ferme la release tout de suite : on le demande avant. */
export const confirmerPassee = nom => confirmer({ titre: t('bf_passe_t', { x: nom }), texte: t('bf_passe_p'), action: t('bf_passe_ok') });

/** Ligne de la destination : les dates communes en cours, et l'accès au panneau. */
export function ligneFin(ctx, tous) {
  const d = ctx.etat.onglet, page = ctx.pageDe(d);
  if (!page || !ctx.fins || !releasesDe(tous).length) return null;
  const c = ctx.fins.contenu, dates = releasesDe(tous).map(r => ({ ...communeDe(c, d, r.nom, r.paliers), release: r.nom })).filter(x => x.actif && x.date), n = aPart(c, tous).length;
  const sous = [...dates.map(x => t(x.date < ctx.aujDe(tous[0]?.id) ? 'bf_finie' : 'bf_jusque', { x: x.release, d: long(x.date) })), n ? t(n === 1 ? 'bf_part_1' : 'bf_part', { n: nombre(n) }) : ''].filter(Boolean).join(', ');
  return ligne({ titre: t('bf_titre'), sous: sous || t('bf_aucune_l'), faire: () => ouvrirFins(ctx, tous, page), attrs: { 'data-bf-ouvrir': d } });
}

function ouvrirFins(ctx, tous, page) {
  const c = ctx.fins.contenu, d = page.id, err = el('p', { class: 'mka-err', role: 'alert' });
  const lignes = releasesDe(tous).map(({ nom, n, paliers }, i) => {
    const x = communeDe(c, d, nom, paliers), l = { release: nom, paliers, actif: !!x?.actif, date: x?.date || '' };
    const input = el('input', { id: 'bf-date-' + i, class: 'bl-f', type: 'date', value: l.date, 'aria-label': t('bf_jour', { x: nom }), 'data-bf-date': nom, oninput: () => { l.date = input.value; l.net(); } });
    const zone = champ(t('bf_dernier'), input);
    l.net = () => { err.textContent = ''; input.removeAttribute('aria-invalid'); };
    l.input = input; l.avant = { actif: l.actif, date: l.date };
    montrer(zone, l.actif);
    l.noeud = el('div', { class: 'bf-rel' }, ligne({ titre: nom, sous: n === 1 ? t('bf_1') : t('bf_n', { n: nombre(n) }), attrs: { class: 'bl-li bl-li--fin' },
      fin: interrupteur({ actif: l.actif, nom, attrs: { 'data-bf-actif': nom }, surChange: v => { l.actif = v; l.net(); montrer(zone, v); } }) }), zone);
    return l;
  });
  const part = aPart(c, tous), noms = part.map(b => b.nom).join(', ');
  const bt = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-bf-enregistrer': true, texte: t('bf_enr'), onclick: () => enregistrer(false) });
  const btTous = el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-bf-tous': true, texte: t('bf_tous'), onclick: () => enregistrer(true) });
  async function enregistrer(aTous) {
    const vide = lignes.find(l => l.actif && !l.date);
    if (vide) { err.textContent = t('bf_err'); vide.input.setAttribute('aria-invalid', 'true'); vide.input.focus(); return; }
    if (aTous && !await confirmer({ titre: t('bf_tous_t'), texte: t('bf_tous_p', { x: noms }), action: t('bf_tous_ok') })) return;
    const passee = lignes.find(l => l.actif && l.date < ctx.aujDe(tous[0]?.id) && !(l.avant.actif && l.avant.date === l.date));
    if (passee && !await confirmerPassee(passee.release)) return;
    bt.disabled = btTous.disabled = true;
    try { await ctx.fins.enregistrer(avecCommuns(ctx.fins.contenu, d, tous, lignes, aTous)); fermerPanneau(); ctx.annoncer(t('bf_ok'), { ton: 'ok' }); await ctx.recharger(); } catch (e) { if (e?.statut === 401) return fermerPanneau(); err.textContent = messageFin(e); } finally { bt.disabled = btTous.disabled = false; }
  }
  ouvrirPanneau({ titre: t('bf_titre'), sous: page.titre, cle: 'fins:' + d, surFermeture: () => document.querySelector('[data-bf-ouvrir]')?.focus() },
    el('p', { texte: t('bf_aide') }), el('div', { class: 'bf-rels' }, ...lignes.map(l => l.noeud)),
    part.length ? el('div', { class: 'bl-ch', 'data-bf-apart': true }, el('span', { class: 'bl-lib', texte: t('bf_apart_t') }), el('p', { class: 'vz-s', texte: `${t('bf_apart_p')} ${noms}.` }), btTous) : null, pied(err, bt));
}

/** Choix d'une phase : p.fin = { mode, date }. poser(message) : saisie refusée, ou '' ; commune : date de la destination. */
export function choixFin({ p, id, dest, commune, poser }) {
  const texte = el('p', { class: 'vz-s', role: 'status' });
  const input = el('input', { id: 'fin-' + id, class: 'bl-f', type: 'date', value: p.fin.date || '', 'data-bf-propre': true, 'aria-describedby': 'err-' + id, oninput: () => { p.fin = { ...p.fin, date: input.value || null }; dire(); } });
  const zone = champ(t('bf_dernier'), input);
  function peindre() {
    const { mode } = p.fin;
    montrer(zone, mode === 'date'); texte.hidden = mode === 'date';
    texte.textContent = !dest || mode === 'aucune' ? t('bf_sans') : commune ? t('bf_suit', { d: dest, x: long(commune) }) : t('bf_suit_0', { d: dest });
  }
  const dire = () => { peindre(); poser(input, p.fin.mode === 'date' && !p.fin.date ? t('bf_err') : ''); };
  const seg = segments({ liste: [...(dest ? [['commun', t('bf_commun')]] : []), ['date', t('bf_date')], [dest ? 'aucune' : 'commun', t('bf_aucune')]], actif: p.fin.mode, nom: t('bf_lib'), attr: 'data-bf-mode',
    surChoix: mode => { p.fin = { mode, date: mode === 'date' ? input.value || null : null }; dire(); } });
  const noeud = el('div', { class: 'bl-ch', 'data-bf-phase': true }, el('span', { class: 'bl-lib', texte: t('bf_lib') }), seg, texte, zone);
  peindre();
  return noeud;
}

/** Valeur d'un réglage, pour le résumé « avant → après ». */
export const direFin = f => (f.mode === 'date' ? (f.date ? long(f.date) : '…') : t('bf_' + f.mode));
