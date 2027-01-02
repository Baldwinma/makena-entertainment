// Modèle « voyages » : la page /trips — les voyages de groupe, après un rappel des événements (le cœur de Makena).
import { echappe as e, lienSur, imageSure } from '../echappe.mjs';
import { reduite } from '../reduite.mjs';
import { tt, th } from '../textes.mjs';
import { periode, jour, JOURS, MOIS } from '../format.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });

const VOYAGE = [
  T('titre', 'Titre', 'Title', { requis: true, max: 60 }), T('lieu', 'Lieu', 'Place', { requis: true, max: 60 }),
  { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true }, { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day'), requis: true },
  { cle: 'statut', type: 'choix', libelle: L('Statut', 'Status'), requis: true, valeurs: ['interet', 'en_vente', 'complet', 'passe'] },
  { cle: 'age_min', type: 'nombre', libelle: L('Âge minimum', 'Minimum age'), requis: true },
  { cle: 'age_affiche', type: 'booleen', libelle: L('Afficher l’âge et la pièce d’identité', 'Show the age and photo ID line'),
    aide: L('Décoché : la mention n’apparaît que dans la FAQ. Son texte se change dans Réglages › Textes.', 'Off: only the FAQ mentions it. Edit the wording in Settings › Texts.') },
  T('prix_des', 'Prix « à partir de »', '“From” price', { max: 20 }), TL('texte', 'Texte', 'Text', { requis: true, max: 240 }),
  { cle: 'photo', type: 'image', libelle: L('Photo', 'Photo'), requis: true }, T('photo_alt', 'Description de la photo', 'Photo description', { requis: true }),
  LIEN('lien', 'Page du voyage', 'Trip page', { requis: true }),
];

export const schema = [
  { cle: 'titre', type: 'groupe', requis: true, libelle: L('Grand titre', 'Main title'), champs: [T('debut', 'Début', 'Start', { requis: true }), T('accent', 'Mot en couleur', 'Coloured word')] },
  TL('intro', 'Introduction', 'Intro', { requis: true, max: 300 }),
  { cle: 'voyages', type: 'liste', libelle: L('Voyages', 'Trips'), champs: VOYAGE },
];

const img = p => e(reduite(imageSure(p) || '/images/accueil/boat.webp'));
const href = l => e(lienSur(l) || '#');
const STATUT = { interet: 'voyage.interet_statut', en_vente: 'partage.en_vente', complet: 'partage.complet', passe: 'voyage.fini_statut' };
const BOUTON = { interet: 'voyage.rejoindre', en_vente: 'partage.reserver', complet: 'voyage.voir', passe: 'voyage.recap' };

const AVION = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';
const EPINGLE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const FLECHE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const jourCourt = iso => { const t = jour(iso); return `${JOURS[t.js]} ${t.j} ${MOIS[t.m - 1]}`; };
const nuits = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/* Carte « carte d'embarquement » : photo, arrivée → départ, lieu et durée, puis le talon (prix + bouton). */
function carte(v) {
  const n = nuits(v.debut, v.fin);
  return `<li><a class="vs-c${v.statut === 'passe' ? ' is-passe' : ''}" href="${href(v.lien)}"><span class="vs-ph" style="background-image:url(${img(v.photo)})" role="img" aria-label="${e(v.photo_alt)}"><span class="fs-chip">${th(STATUT[v.statut])}${v.age_affiche ? ` · ${e(v.age_min)}+` : ''}</span></span>`
    + `<span class="vs-b"><b class="vs-n">${e(v.titre)}</b>`
    + `<span class="vs-r"><span class="vs-j"><span class="mk-mono">${th('voyage.arrivee')}</span><b>${e(jourCourt(v.debut))}</b></span><span class="vs-tr">${AVION}</span><span class="vs-j"><span class="mk-mono">${th('voyage.depart')}</span><b>${e(jourCourt(v.fin))}</b></span></span>`
    + `<span class="vs-l"><span class="vs-lieu">${EPINGLE}${e(v.lieu)}</span>${n > 0 ? `<span class="vs-du mk-mono">${th('voyage.duree', { d: n + 1, n })}</span>` : ''}</span>`
    + `<span class="vs-t">${e(v.texte)}</span></span>`
    + `<span class="vs-f">${v.prix_des && v.statut !== 'passe' ? `<span class="vs-px">${th('voyage.des')} <b>${e(v.prix_des)}</b></span>` : '<span></span>'}<span class="vs-bt vs-go">${th(BOUTON[v.statut])}${FLECHE}</span></span></a></li>`;
}

export function rendre(d, ctx) {
  const tri = (a, b) => a.debut.localeCompare(b.debut);
  const avenir = d.voyages.filter(v => v.statut !== 'passe').sort(tri), passes = d.voyages.filter(v => v.statut === 'passe').sort((a, b) => -tri(a, b));
  const titre = `${e(d.titre.debut)}${d.titre.accent ? ` <em>${e(d.titre.accent)}</em>` : ''}`;
  return {
    titre: `${tt('voyage.liste')} | ${ctx.marque.nom}`,
    description: d.intro,
    image: imageSure(avenir[0] && avenir[0].photo),
    classe: 'fs vs',
    tete: '<link rel="stylesheet" href="/assets/festival/festival.css">\n<link rel="stylesheet" href="/assets/site/voyage.css">\n<script src="/assets/festival/festival.js" defer></script>',
    corps: `<section class="vs-top"><div class="mk-wrap">
 <h1 class="vs-h1">${titre}</h1>
 <p class="vo-intro">${e(d.intro)}</p>
 <ul class="vs-grille">${avenir.map(carte).join('')}</ul>
</div></section>${passes.length ? `\n<section class="vs-pa"><div class="mk-wrap"><h2 class="fs-h2 fs-rv">${th('voyage.passes')}</h2><ul class="vs-grille">${passes.map(carte).join('')}</ul></div></section>` : ''}`,
    barre: avenir[0] ? `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(periode(avenir[0].debut, avenir[0].fin))}</span><b>${e(avenir[0].titre)}</b></span><a class="mk-btn mk-btn--org" href="${href(avenir[0].lien)}">${th(BOUTON[avenir[0].statut])}</a></div>` : '',
  };
}
