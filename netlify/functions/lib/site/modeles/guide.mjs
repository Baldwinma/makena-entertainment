// Modèle « guide » : une page de conseils pour le référencement (after parties, pool parties, FAQ…) qui pousse vers le festival.
import { echappe as e, lienSur, imageSure } from '../echappe.mjs';
import { tt, th, compte } from '../textes.mjs';
import { discussion } from './questions.mjs';
import { periode, instant } from '../format.mjs';
import { soireesGuide } from './festival.mjs';
import { cible as carteProchain } from './formulaire.mjs';
import { tailles } from '../tailles.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });

export const schema = [
  T('slug', 'Code statistiques', 'Analytics code', { requis: true, max: 40 }),
  T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the title', { max: 60 }),
  T('titre', 'Grand titre', 'Main title', { requis: true, max: 80 }),
  TL('intro', 'Introduction', 'Intro', { requis: true, max: 400 }),
  { cle: 'cible', type: 'groupe', requis: true, libelle: L('Prochaine édition (compte à rebours)', 'Next edition (countdown)'), champs: [
    { cle: 'destination', type: 'ref', source: 'pages_festival', libelle: L('Destination (remplit la carte)', 'Destination (fills the card)'), aide: L('Nom, dates, texte, photo et lien viennent de la page destination. Les champs ci-dessous ne servent que sans destination.', 'Name, dates, text, photo and link come from the destination page. The fields below are only used without a destination.') },
    T('titre', 'Nom', 'Name', { requis: true, max: 60 }), { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
    { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day') }, LIEN('lien', 'Page', 'Page', { requis: true }),
    T('bouton', 'Bouton', 'Button', { requis: true, max: 40 }), LIEN('inscription', 'Lien « Get notified »', '“Get notified” link', { defaut: '/sign-up' })] },
  { cle: 'filtre', type: 'choix', valeurs: ['tout', 'nuit', 'jour', 'bateau'], libelle: L('Soirées en vente à afficher', 'Parties on sale to show'),
    aide: L('Reprises de la page du compte à rebours, avec leur bouton billets. Vide : aucune.', 'Taken from the countdown page, with their ticket button. Empty: none.') },
  { cle: 'passees', type: 'nombre', libelle: L('Soirées de l’an dernier à montrer', 'Last year’s parties to show'), defaut: 4 },
  { cle: 'sections', type: 'liste', libelle: L('Sections', 'Sections'), champs: [
    T('titre', 'Titre', 'Title', { requis: true, max: 80 }), TL('texte', 'Texte', 'Text'),
    { cle: 'auto', type: 'choix', valeurs: ['nuit', 'jour', 'tout'], libelle: L('Soirées tirées du programme', 'Parties taken from the programme'),
      aide: L('Choisi : les soirées de la destination (compte à rebours) remplacent la liste ci-dessous. Dans les textes et réponses, {nombre}, {nuits}, {jours} et {soirees} sont remplacés par le programme.',
        'Chosen: the destination’s parties (countdown) replace the list below. In texts and answers, {nombre}, {nuits}, {jours} and {soirees} are filled from the programme.') },
    { cle: 'cartes', type: 'liste', libelle: L('Soirées', 'Parties'), champs: [
      T('nom', 'Nom', 'Name', { requis: true, max: 80 }), T('quand', 'Quand', 'When', { requis: true, max: 60 }),
      { cle: 'type', type: 'choix', libelle: L('Type', 'Kind'), requis: true, valeurs: ['jour', 'nuit', 'bateau'] },
      TL('texte', 'Texte', 'Text', { max: 240 }), { cle: 'photo', type: 'image', libelle: L('Photo', 'Photo') }, LIEN('lien', 'Lien', 'Link')] }] },
  { cle: 'faq', type: 'liste', libelle: L('Questions', 'Questions'), champs: [T('q', 'Question', 'Question', { requis: true }), TL('r', 'Réponse', 'Answer', { requis: true })] },
  { cle: 'liens', type: 'liste', libelle: L('À lire aussi', 'Read next'), champs: [
    T('titre', 'Titre', 'Title', { requis: true, max: 60 }), T('texte', 'Texte', 'Text', { requis: true, max: 120 }), LIEN('lien', 'Lien', 'Link', { requis: true })] },
];

const img = p => e(imageSure(p) || '');
const href = l => e(lienSur(l) || '#');
const TYPE = { jour: 'partage.type_jour', nuit: 'partage.type_nuit', bateau: 'partage.type_bateau' };

/** Haut : titre et intro, puis la carte « prochain événement » de Sign up (photo, lieu et description pris sur la
 *  destination liée quand il y en a une). */
function haut(d) {
  const c = d.cible, f = d._festival || {};
  const carte = carteProchain({ cible: { titre: c.titre, debut: c.debut, fin: c.fin, lien: c.lien, bouton: c.bouton,
    lieu: [f.ville, f.pays].filter(Boolean).join(', '), texte: f.accroche || '', photo: f.photo_haut || '', photo_alt: f.ville ? tt('festival.photo', { city: f.ville }) : c.titre } });
  return `<section class="gd-top"><div class="mk-wrap gd-tg">
 <div><p class="mk-mono fs-k">${d.etiquette ? e(d.etiquette) : th('pages.guide')}</p><h1 class="gd-h1">${e(d.titre)}</h1><p class="vo-intro">${e(d.intro)}</p></div>
 <div class="fo gd-pro">${carte}</div>
</div></section>`;
}

const carte = k => {
  const corps = `${k.photo && imageSure(k.photo) ? `<img src="${img(k.photo)}"${tailles(imageSure(k.photo), '(min-width: 768px) 480px, 100vw')} alt="" width="480" height="240" loading="lazy" decoding="async">` : ''}<span class="gd-cb"><span class="mk-mono">${TYPE[k.type] ? th(TYPE[k.type]) : ''} · ${e(k.quand)}</span><b>${e(k.nom)}</b>${k.texte ? `<span>${e(k.texte)}</span>` : ''}${k.lien ? `<span class="vs-go">${th('pages.voir_soiree')}</span>` : ''}</span>`;
  return `<li>${k.lien ? `<a class="gd-c" href="${href(k.lien)}">${corps}</a>` : `<div class="gd-c">${corps}</div>`}</li>`;
};

const paras = t => (t ? t.split(/\n{2,}/).map(x => `<p class="vo-intro">${e(x.trim())}</p>`).join('') : '');
/** Sections : celles qui ont des cartes gardent leur bloc ; les textes seuls se rangent côte à côte (une grille, pas de vide sur PC). */
const sections = d => {
  const avec = d.sections.filter(s => s.cartes.length).map(s => `<section class="gd-s"><div class="mk-wrap"><h2 class="fs-h2 fs-rv">${e(s.titre)}</h2>${paras(s.texte)}<ul class="gd-cs">${s.cartes.map(carte).join('')}</ul></div></section>`);
  const textes = d.sections.filter(s => !s.cartes.length);
  const art = textes.length ? `<section class="gd-s gd-art"><div class="mk-wrap"><div class="gd-ag">${textes.map(s => `<article class="gd-a"><h2 class="gd-at">${e(s.titre)}</h2>${paras(s.texte)}</article>`).join('')}</div></div></section>` : '';
  return [art, ...avec].filter(Boolean).join('\n');
};

const faq = d => (d.faq.length ? `<section class="fs-fq gd-s" id="faq"><div class="mk-wrap"><h2 class="fs-h2 fs-rv">${th('partage.reponses')}</h2>${d.faq.length > 8 ? `<div class="fs-acc">${d.faq.map(q => `<details><summary>${e(q.q)}</summary><p>${e(q.r)}</p></details>`).join('')}</div>` : discussion(d.faq, '', 'fs-rv')}</div></section>` : '');

const liens = d => (d.liens.length ? `<section class="fs-gu gd-s"><div class="mk-wrap"><h2 class="fs-h2 fs-rv">${th('pages.lire')}</h2><ul class="fs-gds">${d.liens.map(g => `<li><a class="fs-gd" href="${href(g.lien)}"><b>${e(g.titre)}</b><span>${e(g.texte)}</span></a></li>`).join('')}</ul></div></section>` : '');

export function rendre(d, ctx) {
  const c = d.cible;
  const ld = d.faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: d.faq.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.r } })) } : null;
  /* fil d'Ariane (Google) : Accueil › destination liée › ce guide */
  const lien = lienSur(c.lien || '');
  const ariane = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { name: 'Home', item: ctx.base + '/' },
    ...(lien && lien.startsWith('/') && lien !== '/' ? [{ name: d._festival?.ville || c.titre, item: ctx.base + lien }] : []),
    { name: d.titre, item: ctx.url },
  ].map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) };
  const premiere = d.sections.flatMap(s => s.cartes).find(k => k.photo && imageSure(k.photo));
  return {
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: d.intro.slice(0, 300),
    image: premiere ? imageSure(premiere.photo) : (imageSure(d._festival?.image_partage) || imageSure(d._festival?.photo_haut) || null),
    ld: [ld, ariane].filter(Boolean),
    classe: 'fs ev vo gd',
    tete: '<link rel="stylesheet" href="/assets/festival/festival.css">\n<link rel="stylesheet" href="/assets/site/voyage.css">\n<link rel="stylesheet" href="/assets/site/guide.css">\n<link rel="stylesheet" href="/assets/site/formulaire.css">\n<script src="/assets/festival/festival.js" defer></script>\n<script src="/assets/festival/programme.js" defer></script>',
    corps: (() => { const v = d.filtre ? soireesGuide(d._festival, { type: d.filtre, passees: Number.isFinite(d.passees) ? d.passees : 4, repertoire: ctx.repertoire }) : { avenir: '', passe: '' };
      return [haut(d), v.avenir, sections(d), v.passe, faq(d), liens(d)].filter(Boolean).join('\n'); })(),
    barre: `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(periode(c.debut, c.fin))}</span><b>${e(c.titre)}</b></span><a class="mk-btn mk-btn--org" href="${href(c.inscription || '/sign-up')}" data-mk-ev="guide_notify" data-s="${e(d.slug)}">${th('partage.inscrire')}</a></div>`,
  };
}
