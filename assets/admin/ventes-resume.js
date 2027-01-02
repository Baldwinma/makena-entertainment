// Page Ventes, vue Résumé : un grand chiffre et sa courbe (touchez un autre chiffre pour l'échanger), le tunnel d'achat,
// les soirées qui se remplissent, « À savoir », la part de chaque destination et type, les dernières commandes.
import { t, etendre, pct, nomme } from './i18n.js';
import { el, remplir } from './dom.js';
import { ouvertures, anneaux } from './ventes-dash-calc.js';
import { courbe } from './ventes-graphes.js';
import { compter } from './mouvement.js';
import { serieMesure, savoir } from './ventes-page-calc.js';
import { argent, argentRond, nombre, part, jourMois, section, barres, vide, deux, zoneVisites } from './ventes-pieces.js';
import { blocTunnel } from './ventes-tunnel.js';
import { ligneSoiree } from './ventes-soirees.js';
import { ligneCommande } from './ventes-commandes.js';

etendre({
  vr_encaisse: ['Encaissé', 'Collected'], vr_billets: ['Billets', 'Tickets'], vr_commandes: ['Commandes', 'Orders'], vr_panier: ['Panier moyen', 'Average order'], vr_visites: ['Visites', 'Visits'],
  vr_echanger: ['Afficher {n} en grand', 'Show {n} large'],
  vr_evo: ['par rapport à la période d’avant', 'versus the period before'],
  vr_rembourses: ['{m} remboursés', '{m} refunded'],
  vr_courbe: ['{n}, {p}', '{n}, {p}'], vr_par_jour: ['par jour', 'per day'], vr_par_semaine: ['par semaine', 'per week'], vr_par_mois: ['par mois', 'per month'], vr_courbe_vide: ['Pas encore de vente à dessiner sur cette période.', 'No sale to draw in this period yet.'],
  vr_tunnel: ['De la visite à l’achat', 'From visit to purchase'], vr_voir_pages: ['Voir les pages', 'See the pages'], vr_toutes: ['Toutes', 'See all'],
  vr_tunnel_site: ['Tout le site : les filtres ne changent que les ventes.', 'Whole site: filters only change sales.'],
  vr_remplissent: ['Soirées qui se remplissent', 'Events filling up'], vr_remplissent_vide: ['Aucune soirée à venir pour ces filtres.', 'No upcoming event for these filters.'],
  vr_savoir: ['À savoir', 'Good to know'], vr_savoir_vide: ['Rien de spécial pour l’instant.', 'Nothing special right now.'],
  vr_s_phase: ['{e} : encore {n} places avant la fin de « {r} ».', '{e}: {n} spots before “{r}” ends.'], vr_s_phase_1: ['{e} : encore 1 place avant la fin de « {r} ».', '{e}: 1 spot before “{r}” ends.'], vr_s_phase_j: ['À ce rythme, c’est fini dans {j} jours.', 'At this pace, it ends in {j} days.'], vr_s_phase_j_1: ['À ce rythme, c’est fini dans 1 jour.', 'At this pace, it ends in 1 day.'], vr_s_phase_0: ['Bon moment pour le dire.', 'Good time to say so.'],
  vr_s_abandon: ['{n} paiements ouverts sans achat.', '{n} checkouts opened without a purchase.'], vr_s_abandon_1: ['1 paiement ouvert sans achat.', '1 checkout opened without a purchase.'], vr_s_abandon_2: ['Ils étaient à un pas du billet.', 'They were one step from a ticket.'],
  vr_s_heure: ['On achète surtout entre {de} h et {a} h.', 'People mostly buy between {de}:00 and {a}:00.'], vr_s_heure_2: ['{p} % des commandes.', '{p}% of orders.'],
  vr_destinations: ['Par destination', 'By destination'], vr_types: ['Par type', 'By type'], vr_vide: ['Aucune vente pour ces filtres.', 'No sales for these filters.'],
  vr_ty_soiree: ['Soirées', 'Events'], vr_ty_pass: ['Pass', 'Passes'], vr_ty_voyage: ['Voyages', 'Trips'],
  vr_dernieres: ['Dernières commandes', 'Latest orders'],
});

export const MESURES = ['encaisse', 'billets', 'commandes', 'panier', 'visites'];
const SOIREES_MAX = 5, COMMANDES_MAX = 6;

function valeurs(ctx, r) {
  if (!r) return null;
  return { encaisse: r.totaux.encaisse[ctx.r.devise] || 0, billets: r.totaux.billets, commandes: r.totaux.commandes, panier: r.totaux.panier };
}

function joursEntre(du, au) {
  const l = [];
  for (let d = Date.parse(du); d <= Date.parse(au) && l.length < 400; d += 864e5) l.push(new Date(d).toISOString().slice(0, 10));
  return l;
}

function blocChiffre(ctx) {
  const { r, etat, nom, vu } = ctx, devise = r.devise;
  const visibles = MESURES.filter(m => vu('tuile.' + m) && (m !== 'visites' || ctx.visites));
  if (!visibles.length) return null;
  const format = { encaisse: v => argentRond(v, devise), panier: v => argent(v, devise) }, f = m => format[m] || nombre;
  const nomDe = m => nom('tuile.' + m, t('vr_' + m));
  const val = valeurs(ctx, r), avant = valeurs(ctx, ctx.rPrec);
  const bloc = el('section', { class: 'vz-argent', 'data-vz-bloc': 'chiffre' });

  function evolution(m, a, b) {
    if (!b) return null;
    const p = Math.round(100 * (a - b) / b);
    return el('p', { class: 'vz-evo' }, el('b', { class: p < 0 ? 'vz-mal' : 'vz-bien', texte: `${p >= 0 ? '+' : '−'}${pct(nombre(Math.abs(p)))}` }), ' ', el('span', { class: 'vz-s', texte: t('vr_evo') }));
  }
  function dessiner() {
    const m = visibles.includes(etat.mesure) ? etat.mesure : visibles[0];
    const vis = ctx.visites ? ctx.visitesLues() : null, v = m === 'visites' ? vis?.parcours.visites : val[m];
    const gros = el('b', { class: 'vz-gros', texte: v == null ? '…' : f(m)(v) });
    if (v != null) compter(gros, v, { format: f(m), cle: 'gros.' + m });
    const evo = el('div', {}, m === 'visites' ? null : evolution(m, v, avant?.[m]));
    if (m === 'visites' && vis) ctx.visitesPrec().then(d => { const e = d && evolution(m, v, d.parcours.visites); if (e && evo.isConnected) evo.append(e); }).catch(e => console.error('visites d’avant non lues', e));
    const remb = m === 'encaisse' ? r.commandes.reduce((s, c) => s + (Number(c.rembourse) || 0), 0) : 0;
    /* courbe : mêmes cases de temps que les ventes ; visites depuis le début = leurs propres jours */
    const jv = vis?.parJour || [];
    const cases = m === 'visites' && !ctx.fl.du && jv.length ? joursEntre(jv[0].jour, jv.at(-1).jour) : r.parJour.map(p => p.jour);
    const pas = m === 'visites' && !ctx.fl.du ? 'jour' : r.pas;
    const points = serieMesure(m, cases, r.commandes.filter(c => String(c.devise || devise).toLowerCase() === devise), jv);
    const reperes = pas === 'jour' && points.length ? ouvertures(r.commandes).filter(o => o.jour >= points[0].jour && o.jour <= points.at(-1).jour) : [];
    const resume = nomme(t('vr_courbe', { n: nomDe(m), p: t('vr_par_' + pas) }), v == null ? '…' : f(m)(v));
    remplir(bloc,
      el('div', { class: 'vz-argent-g' }, el('div', { 'data-tuile': m }, el('h2', { class: 'vz-quoi', tabindex: '-1', texte: nomDe(m) }), gros), evo, remb ? el('p', { class: 'vz-s', 'data-vz-remb': true, texte: t('vr_rembourses', { m: argent(remb, devise) }) }) : null,
        el('div', { class: 'vz-mesures' }, ...visibles.filter(x => x !== m).map(x => {
          const y = x === 'visites' ? vis?.parcours.visites : val[x];
          return el('button', { type: 'button', 'data-tuile': x, 'data-vz-mesure': x, 'aria-label': `${nomme(nomDe(x), y == null ? '…' : f(x)(y))}. ${t('vr_echanger', { n: nomDe(x) })}`, onclick: () => { etat.mesure = x; dessiner(); bloc.querySelector('.vz-quoi').focus({ preventScroll: true }); } },
            el('span', { texte: nomDe(x) }), y == null ? el('b', { texte: '…' }) : compter(el('b'), y, { format: f(x), cle: 'petit.' + x }));
        }))),
      !vu('bloc.courbe') ? null : points.some(p => p.valeur) ? el('div', { class: 'vz-argent-c' }, el('p', { class: 'vz-s', texte: t('vr_courbe', { n: nomDe(m), p: t('vr_par_' + pas) }) }),
        courbe(points, { format: f(m), jourCourt: jourMois, reperes, resume, cle: 'chiffre', surFenetre: (du, au) => ctx.poser({ periode: 'perso', du, au }) })) : el('div', { class: 'vz-argent-c' }, vide(t('vr_courbe_vide'))));
  }
  dessiner();
  if (ctx.visites && !ctx.visitesLues() && visibles.includes('visites')) ctx.visites().then(() => { if (bloc.isConnected) dessiner(); }).catch(() => { /* dit par le bloc du tunnel, avec « Réessayer » */ });
  return bloc;
}

function blocSavoir(ctx) {
  const zone = el('ul', { class: 'vz-savoir', role: 'list' });
  const texte = {
    phase: s => [t('vr_s_phase', { e: s.nom, n: nombre(s.reste), r: s.phase }), s.jours ? t('vr_s_phase_j', { j: nombre(s.jours) }) : t('vr_s_phase_0')],
    abandon: s => [t('vr_s_abandon', { n: nombre(s.n) }), t('vr_s_abandon_2')],
    heure: s => [t('vr_s_heure', { de: s.de, a: s.a }), t('vr_s_heure_2', { p: s.part })],
  };
  const dessiner = () => {
    const l = savoir({ lignes: ctx.lignes(), parcours: ctx.visites ? ctx.visitesLues()?.parcours : null, commandes: ctx.r.commandes, fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
    remplir(zone, ...(l.length ? l.map(s => { const [a, b] = texte[s.cle](s); return el('li', { 'data-vz-savoir': s.cle }, el('b', { texte: a }), ' ', el('span', { class: 'vz-s', texte: b })); }) : [el('li', { class: 'vz-s', texte: t('vr_savoir_vide') })]));
  };
  dessiner();
  if (ctx.visites && !ctx.visitesLues()) ctx.visites().then(() => { if (zone.isConnected) dessiner(); }).catch(() => { /* dit par le bloc du tunnel */ });
  return section('savoir', ctx.nom('bloc.savoir', t('vr_savoir')), {}, zone);
}

export function sectionTunnel(ctx, { lien = true } = {}) {
  if (!ctx.visites) return null;
  const filtre = ctx.f.type || ctx.f.destination || ctx.f.evenement;
  return section('tunnel', ctx.nom('bloc.tunnel', t('vr_tunnel')), { lien: lien ? { texte: t('vr_voir_pages'), cle: 'visiteurs', faire: () => ctx.aller('visiteurs') } : null },
    zoneVisites(ctx, d => blocTunnel(d.parcours)), filtre ? el('p', { class: 'vz-s', texte: t('vr_tunnel_site') }) : null);
}

/** Part de chaque destination et de chaque type ; toucher une ligne filtre toute la page, retoucher l'enlève. */
function parts(ctx) {
  const { r, f, vu, nom } = ctx, racine = anneaux(r.commandes, ctx.evenements, ctx.donnees.destinations || []);
  const parType = new Map();
  racine.enfants.forEach(d => d.enfants.forEach(ty => parType.set(ty.id, (parType.get(ty.id) || 0) + ty.valeur)));
  const valeur = v => `${argent(v, r.devise)}, ${part(v, racine.valeur)}`;
  const bouton = (champ, id) => ({ faire: () => ctx.poser({ [champ]: f[champ] === id ? '' : id, evenement: '' }), attrs: { ['data-vz-' + champ]: id, 'data-vz-cle': champ + ':' + id, 'aria-pressed': String(f[champ] === id) } });
  const tri = l => l.sort((a, b) => b.v - a.v);
  return [
    vu('bloc.destinations') ? section('destinations', nom('bloc.destinations', t('vr_destinations')), {}, racine.enfants.length ? barres(tri(racine.enfants.map(d => ({ nom: d.id === 'voyages' ? t('vr_ty_voyage') : d.nom, v: d.valeur, texte: valeur(d.valeur), couleur: ctx.couleur(d.id), ...bouton('destination', d.id) })))) : vide(t('vr_vide'))) : null,
    vu('bloc.types') && parType.size ? section('types', nom('bloc.types', t('vr_types')), {}, barres(tri([...parType].map(([id, v]) => ({ nom: t('vr_ty_' + id), v, texte: valeur(v), ...bouton('type', id) }))), { couleur: 'var(--mut)' })) : null,
  ];
}

export function vueResume(ctx) {
  const { vu, nom, r } = ctx;
  const plein = x => (x.rempli == null ? -1 : x.rempli);
  const soirees = ctx.lignes().filter(x => !x.date || x.date >= ctx.auj).sort((a, b) => plein(b) - plein(a) || b.vendus - a.vendus).slice(0, SOIREES_MAX);
  return [
    blocChiffre(ctx),
    vu('bloc.tunnel') ? sectionTunnel(ctx) : null,
    el('div', { class: 'vz-colonnes' },
      el('div', {}, vu('bloc.remplissage') ? section('remplissage', nom('bloc.remplissage', t('vr_remplissent')), { lien: { texte: t('vr_toutes'), cle: 'soirees', faire: () => ctx.aller('soirees') } }, ...(soirees.length ? soirees.map(x => ligneSoiree(ctx, x)) : [vide(t('vr_remplissent_vide'))])) : null),
      el('div', {}, vu('bloc.savoir') ? blocSavoir(ctx) : null, ...parts(ctx).filter(Boolean))),
    vu('bloc.recentes') ? section('recentes', nom('bloc.recentes', t('vr_dernieres')), { lien: { texte: t('vr_toutes'), cle: 'commandes', faire: () => ctx.aller('commandes') } }, r.commandes.length ? deux(...r.commandes.slice(0, COMMANDES_MAX).map(c => ligneCommande(ctx, c))) : vide(t('vr_vide'))) : null,
  ];
}
