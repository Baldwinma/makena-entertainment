// Billetterie : la vue d'une destination. Places restantes en grand, états qui filtrent, puis une ligne par billet avec
// son escalier. En mode « Choisir », les lignes se cochent pour être changées en une fois.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { compter } from './mouvement.js';
import { argent, nombre, jour, enAnglais } from './ventes-pieces.js';
import { coche, ligne } from './billets-pieces.js';
import { escalier } from './billets-marches.js';
import { prochain, trier } from './billets-calc.js';
import { ligneFin } from './billets-fin.js';
import { pastilleFois } from './billets-fois.js';

etendre({
  bl_restantes: ['Places restantes', 'Spots left'], bl_a_vendre: ['Places à vendre', 'Spots to sell'], bl_total_places: ['Places au total', 'Total spots'], bl_libre: ['Sans limite', 'No limit'],
  bl_monte: ['passe à {p} dans {n} places.', 'goes up to {p} in {n} spots.'], bl_monte_1: ['passe à {p} dans 1 place.', 'goes up to {p} in 1 spot.'],
  bl_calme: ['Aucune phase ne se termine bientôt.', 'No phase ends soon.'], bl_pas_ouvert: ['Les ventes ne sont pas encore ouvertes.', 'Sales are not open yet.'], bl_inconnu: ['Ventes indisponibles pour l’instant : toutes les places sont comptées.', 'Sales unavailable right now: every spot is counted.'],
  bl_plus_libre: ['Certaines phases n’ont pas de limite.', 'Some phases have no limit.'],
  bl_f_vente: ['En vente', 'On sale'], bl_f_vite: ['Bientôt plus cher', 'Price rising soon'], bl_f_complet: ['Complets', 'Sold out'], bl_f_ferme: ['Pas ouverts', 'Not open'], bl_etats: ['Billets par état', 'Tickets by status'],
  bl_choisir: ['Choisir', 'Select'], bl_terminer: ['Terminer', 'Done'], bl_pass: ['Pass', 'Passes'], bl_soirees: ['Soirées', 'Events'], bl_passees: ['Soirées passées', 'Past events'],
  bl_complet: ['Complet', 'Sold out'], bl_des: ['dès {p}', 'from {p}'], bl_n_phases: ['{n} phases', '{n} phases'], bl_n_phases_1: ['1 phase', '1 phase'],
  bl_plus_que: ['plus que {n}', 'only {n} left'], bl_encore: ['encore {n}', '{n} left'], bl_n_plc: ['{n} places', '{n} spots'], bl_n_plc_1: ['1 place', '1 spot'], bl_n_vendus: ['{n} vendus', '{n} sold'], bl_n_vendus_1: ['1 vendu', '1 sold'], bl_terminee: ['Terminée', 'Ended'],
  bl_jusque: ['{x}, jusqu’au {d}', '{x}, until {d}'],
  bl_rien: ['Aucun billet ne correspond.', 'No ticket matches.'], bl_effacer: ['Effacer les filtres', 'Clear filters'], bl_aussi: ['{n} dans {d}', '{n} in {d}'], bl_vide: ['Aucun billet ici pour l’instant. Ajoutez le premier avec le bouton +.', 'No tickets here yet. Add the first one with the + button.'],
  bl_note_arch: ['Une soirée passe ici toute seule le lendemain. Ses billets restent valables.', 'An event moves here on its own the next day. Its tickets stay valid.'],
  bl_ouverture: ['Ouverture des ventes', 'Sales opening'], bl_ouvertes: ['Ouvertes', 'Open'], bl_ouvertes_le: ['Ouvertes depuis le {d}', 'Open since {d}'], bl_fermees: ['Pas ouvertes. La date se règle dans la page.', 'Not open. The date is set in the page.'], bl_prevue: ['Prévue le {d}', 'Planned for {d}'], bl_partie: ['Ouvertes pour {n} billets sur {k}', 'Open for {n} of {k} tickets'],
});

const lang = () => (enAnglais() ? 'en-US' : 'fr-FR');
const midi = iso => new Date(iso + 'T12:00:00Z');
/** « 5–13 juin 2027 » : du premier au dernier soir de la liste. */
function periode(l) {
  const d = l.map(b => b.debut).filter(Boolean).sort();
  if (!d.length) return t('bl_soirees');
  const f = new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return d[0] === d.at(-1) ? f.format(midi(d[0])) : f.formatRange(midi(d[0]), midi(d.at(-1)));
}

const droite = b => (b.etat === 'complet' ? t('bl_complet') : b.etat === 'passe' ? (b.vendus == null ? t('bl_terminee') : t('bl_n_vendus', { n: nombre(b.vendus) }))
  : b.etat === 'ferme' ? t('bl_des', { p: argent(b.phases[0]?.prix, b.devise) }) : argent(b.phases[b.ici]?.prix, b.devise));
function dessous(ctx, b) {
  const n = b.phases.length;
  if (b.etat === 'passe') return [b.debut ? jour(b.debut) : '', ''];
  if (b.etat === 'complet') return [b.phases.at(-1)?.nom || '', ''];
  if (b.etat === 'ferme') return [n === 1 ? t('bl_n_phases_1') : t('bl_n_phases', { n }), b.reste ? t('bl_n_plc', { n: nombre(b.reste) }) : t('bl_libre')];
  const p = b.phases[b.ici], fin = p && b.suite && ctx.fins?.de(b, p);
  return [fin && fin >= ctx.aujDe(b.id) ? t('bl_jusque', { x: p.nom, d: jour(fin, { day: 'numeric', month: 'short' }) }) : p?.nom || '', b.resteIci == null ? t('bl_libre') : p.vendus == null ? t('bl_n_plc', { n: nombre(p.cap) }) : t(b.etat === 'vite' ? 'bl_plus_que' : 'bl_encore', { n: nombre(b.resteIci) })];
}

function rangee(ctx, b, avant, i) {
  const { etat } = ctx, choisi = etat.choisis.has(b.id), [gauche, bas] = dessous(ctx, b), rang = Math.min(i, 8) * 45;
  const date = b.debut && !b.pass ? [el('b', { class: 'vz-num', texte: String(Number(b.debut.slice(8))) }), el('small', { texte: midi(b.debut).toLocaleDateString(lang(), { weekday: 'short', timeZone: 'UTC' }) })] : [el('i', { class: 'vz-pt', style: `--c:${ctx.couleur(b.id)}` })];
  const prix = el('b', { class: b.etat === 'complet' || b.etat === 'passe' ? 'bl-dr' : 'bl-dr vz-num', texte: droite(b) });
  /* prix en cours : compte de l'ancien au nouveau, avec sa flèche */
  const enCours = b.etat === 'vente' || b.etat === 'vite', cours = b.phases[b.ici]?.prix;
  if (enCours && cours != null) compter(prix, cours, { cle: `bl:${b.id}:prix`, format: x => argent(x === cours ? x : Math.round(x / 100) * 100, b.devise) });
  return el('div', { class: 'bl-carte', role: 'listitem', 'data-bp-carte': b.id, 'data-mv': b.id, 'data-statut': b.etat },
    el('button', { type: 'button', class: 'bl-soir', ...(etat.choisir ? { 'data-ba-choisir': b.id, 'aria-pressed': String(choisi) } : { 'data-bp-modifier': b.id }), onclick: () => (etat.choisir ? ctx.cocher(b.id) : ctx.ouvrir(b.id)) },
      el('span', { class: 'bl-j' + (!etat.choisir && !b.pass && avant?.debut && avant.debut === b.debut ? ' bl-j--meme' : '') }, ...(etat.choisir ? [coche()] : date)),
      el('span', { class: 'bl-corps' },
        el('span', { class: 'bl-l' }, el('b', { texte: b.nom }), prix),
        el('span', { class: 'bl-l' }, el('small', {}, gauche, pastilleFois(ctx.fois?.regles.find(r => r.billet === b.id))), el('small', { class: 'bl-dr' + (b.etat === 'vite' ? ' bl-vite' : ''), texte: bas })),
        escalier(b, ctx.couleur(b.id), rang))));
}

function haut(ctx, tous) {
  const { etat } = ctx, ferme = tous.every(b => b.etat === 'ferme'), inconnu = tous.some(b => b.inconnu), libre = tous.some(b => b.sansLimite);
  const total = tous.reduce((s, b) => s + b.reste, 0), p = prochain(tous), n = e => tous.filter(b => b.etat === e || (e === 'vente' && b.etat === 'vite')).length;
  const gros = el('span', { class: 'vz-gros', 'data-bi-reste': total });
  if (!total && libre) gros.textContent = t('bl_libre'); else compter(gros, total, { cle: 'bl:reste:' + etat.onglet, format: nombre });
  const dire = p ? el('button', { type: 'button', class: 'bl-dire', 'data-bi-prochain': p.id, onclick: () => ctx.ouvrir(p.id) }, el('b', { texte: p.nom }), ' ', t(p.resteIci === 1 ? 'bl_monte_1' : 'bl_monte', { p: argent(p.suite.prix, p.devise), n: nombre(p.resteIci) }))
    : el('p', { class: 'bl-dire', texte: [t(ferme ? 'bl_pas_ouvert' : inconnu ? 'bl_inconnu' : 'bl_calme'), total && libre ? t('bl_plus_libre') : ''].filter(Boolean).join(' ') });
  const mesure = e => {
    const c = el('b'); compter(c, n(e), { cle: `bl:${etat.onglet}:${e}`, format: nombre });
    return el('button', { type: 'button', 'data-bi-etat': e, 'aria-pressed': String(etat.etat === e), onclick: () => ctx.filtrer({ etat: etat.etat === e ? '' : e }) }, c, el('span', { texte: t('bl_f_' + e) }));
  };
  return el('section', { class: 'bl-haut' }, el('div', {}, el('h2', { class: 'vz-quoi', texte: t(ferme ? 'bl_a_vendre' : inconnu ? 'bl_total_places' : 'bl_restantes') }), gros, dire),
    el('div', {}, el('div', { class: 'bl-mesures', role: 'group', 'aria-label': t('bl_etats') }, ...['vente', 'vite', 'complet', ...(n('ferme') ? ['ferme'] : [])].map(mesure)), ouverture(ctx, tous), ligneFin(ctx, tous)));
}

/** Ventes de la destination : l'état vient des billets, la date de la page (lue une fois) ; elle se change dans Pages. */
function ouverture(ctx, tous) {
  const d = ctx.etat.onglet, page = ctx.pageDe(d);
  if (!page) return null;
  const ouverts = tous.filter(b => b.etat !== 'ferme').length, sous = el('small', { texte: !ouverts ? t('bl_fermees') : ouverts < tous.length ? t('bl_partie', { n: ouverts, k: tous.length }) : t('bl_ouvertes') });
  if (!ouverts || ouverts === tous.length) ctx.dateOuverture(d).then(iso => {
    const passee = iso && iso <= ctx.auj;
    if (iso && (ouverts ? passee : !passee)) sous.textContent = t(ouverts ? 'bl_ouvertes_le' : 'bl_prevue', { d: jour(iso, { day: 'numeric', month: 'long', year: 'numeric' }) });
  });
  return ligne({ titre: t('bl_ouverture'), sous, lien: '#/page/' + encodeURIComponent(d), attrs: { 'data-bi-ouverture': d } });
}

export const correspond = (b, etat) => (!etat.type || (etat.type === 'pass') === b.pass) && (!etat.etat || b.etat === etat.etat || (etat.etat === 'vente' && b.etat === 'vite')) && (!etat.q || `${b.nom} ${b.id}`.toLowerCase().includes(etat.q.toLowerCase()));

/** Billets montrés dans l'onglet ouvert, filtres compris. */
export const visibles = ctx => ctx.billets(ctx.etat.onglet).filter(b => correspond(b, ctx.etat));

export function vueListe(ctx) {
  const { etat } = ctx, arch = etat.onglet === 'archives', tous = ctx.billets(etat.onglet), l = trier(visibles(ctx), arch);
  const soirees = l.filter(b => !b.pass), pass = l.filter(b => b.pass);
  let k = 0;
  const choisir = () => el('button', { type: 'button', class: 'vz-lien', 'data-bi-choisir': true, 'aria-pressed': String(etat.choisir), texte: t(etat.choisir ? 'bl_terminer' : 'bl_choisir'), onclick: ctx.basculerChoix });
  const bloc = (titre, x, avecChoix) => (x.length ? el('section', { class: 'vz-sec' }, el('header', { class: 'vz-sec-t' }, el('h2', { texte: titre }), avecChoix ? choisir() : null),
    el('div', { class: 'bl-paire', role: 'list' }, ...x.map((b, i) => rangee(ctx, b, x[i - 1], k++)))) : null);
  const ailleurs = !l.length && tous.length ? ctx.onglets().filter(o => o.cle !== etat.onglet).map(o => ({ ...o, n: ctx.billets(o.cle).filter(b => correspond(b, etat)).length })).filter(o => o.n) : [];
  return [
    !arch && tous.length ? haut(ctx, tous) : null,
    bloc(arch ? t('bl_passees') : periode(soirees), soirees, true), bloc(t('bl_pass'), pass, !soirees.length),
    l.length ? null : el('section', { class: 'vz-sec', 'data-ba-rien': true }, el('p', { texte: t(tous.length ? 'bl_rien' : 'bl_vide') }),
      tous.length ? el('div', { class: 'vz-actifs' }, ...ailleurs.map(o => el('button', { type: 'button', 'data-bi-ailleurs': o.cle, texte: t('bl_aussi', { n: nombre(o.n), d: o.nom }), onclick: () => ctx.allerOnglet(o.cle) })), el('button', { type: 'button', 'data-bi-effacer': true, texte: t('bl_effacer'), onclick: () => ctx.filtrer({ q: '', type: '', etat: '' }) })) : null),
    arch && l.length ? el('p', { class: 'vz-note', texte: t('bl_note_arch') }) : null,
  ].filter(Boolean);
}
