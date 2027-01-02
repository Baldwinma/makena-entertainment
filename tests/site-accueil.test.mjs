import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargerPage, chargerCommun } from '../netlify/functions/lib/site/contenu.mjs';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { imageSure } from '../netlify/functions/lib/site/echappe.mjs';
import { periodeCourte } from '../netlify/functions/lib/site/format.mjs';

const avec = obj => async cle => (cle in obj ? JSON.stringify(obj[cle]) : null);
const sans = async () => null;
async function accueil(publie = {}) {
  const lire = avec(publie);
  const { page, contenu } = await chargerPage({ chemin: '/', lireReglage: lire });
  return rendrePage(page, contenu, { commun: await chargerCommun(lire) });
}
const ld = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const j = JSON.parse(m[1]); return j['@graph'] || [j]; });

test('commun : contenu par défaut valide', () => {
  const r = valider(MODELES.commun.schema, DEFAUTS.commun);
  assert.ok(r.ok, JSON.stringify(r.erreurs));
});

test('dates courtes : même mois, deux mois', () => {
  assert.equal(periodeCourte('2027-05-14', '2027-05-17'), 'May 14–17');
  assert.equal(periodeCourte('2027-07-29', '2027-08-02'), 'Jul 29 – Aug 2');
  assert.equal(periodeCourte('2027-06-05', '2027-06-05'), 'Jun 5');
});

test('images : parenthèses refusées (pas d\'injection CSS dans url())', () => {
  assert.equal(imageSure('images/a).webp'), null);
  assert.equal(imageSure('https://abc.supabase.co/storage/v1/object/public/site/a).webp', 'https://abc.supabase.co'), null);
});

test('accueil : titre animé, 6 villes, compte à rebours vers le prochain événement', async () => {
  const html = await accueil();
  assert.match(html, /<h1 class="trl" aria-label="Golden hours\. White nights\. First class\." data-lignes="3">/);
  assert.equal(html.match(/class="rowb/g).length, 6);
  for (const id of ['berlin', 'portimao', 'paris', 'albania', 'london', 'dc']) assert.match(html, new RegExp(`id="ev-${id}"`));
  assert.match(html, /<span class="ev-dt">Jul 29 – Aug 2<\/span>/);
  assert.match(html, /data-cible="2027-06-05T00:00:00\+01:00"/);
  assert.doesNotMatch(html, /data-city=/);
});

/* les voyages de groupe ont quitté l'accueil : seul le festival avec page (Portimão) y a ses données */
test('accueil : JSON-LD Organization et l’événement du festival avec page', async () => {
  const t = ld(await accueil());
  const org = t.find(x => x['@type'] === 'Organization');
  assert.equal(org.email, undefined, 'aucune adresse publiée');
  assert.match(org.contactPoint.url, /\/contact$/);
  assert.deepEqual(org.sameAs, ['https://www.instagram.com/makena_entertainment', 'https://tiktok.com/@makena_entertainment', 'https://www.eventbrite.com/o/makena-entertainment-110594774951']);
  const ev = t.filter(x => x['@type'] === 'Event');
  assert.deepEqual(ev.map(e => [e.name, e.startDate, e.endDate, e.url]), [
    ['Makena returns to Portimão', '2027-06-05', '2027-06-13', 'https://makenaevents.com/portimao'],
    ['Fête de la Musique, the Makena way', '2027-06-18', '2027-06-22', 'https://makenaevents.com/paris'],
    ['AfroPlusFest DC is back', '2027-09-02', '2027-09-06', 'https://makenaevents.com/afro-plus-dc'],
  ]); /* une fiche Google par page destination publiée, reprise de sa page */
});

test('accueil : contenu publié modifié dans l\'admin → page modifiée', async () => {
  const c = structuredClone(DEFAUTS.accueil);
  c.hero.lignes[0] = { debut: 'Big', accent: 'nights.' };
  c.evenements = c.evenements.slice(0, 2);
  const html = await accueil({ 'site:page:en:accueil': c });
  assert.match(html, /aria-label="Big nights\. White nights\. First class\."/);
  assert.equal(html.match(/class="rowb/g).length, 5, '2 annonces gardées + les 3 destinations publiées');
});

// Le manifeste (data-t posé en innerHTML) a quitté l'accueil : son test d'échappement est retiré avec lui.

test('commun : menu, lien « écrire un message » et réseaux viennent du contenu commun', async () => {
  const c = structuredClone(DEFAUTS.commun);
  c.menu = [{ texte: 'Parties', href: '/#events' }];
  const html = await accueil({ 'site:page:en:commun': c });
  assert.match(html, /<nav aria-label="Main">\s*<a href="\/#events"><svg class="mk-menu-ic"[^>]*>.*?<\/svg><span class="mk-menu-l">Parties<\/span><\/a>\s*<\/nav>/);
  c.menu = [{ texte: 'Cities', href: '/#events', sous: [{ texte: 'Lagos', info: 'Dec 20–23', href: '/lagos', image: 'images/accueil/boat.webp' }] }];
  const h2 = await accueil({ 'site:page:en:commun': c });
  assert.match(h2, /<details class="mk-menu-grp" open><summary><svg class="mk-menu-ic"[^>]*>.*?<\/svg><span class="mk-menu-l">Cities<\/span>/);
  assert.match(h2, /<a href="\/lagos"><span class="mk-menu-c">Lagos<\/span><span class="mk-menu-i">Dec 20–23<\/span><img class="mk-menu-ph" src="\/images\/accueil\/boat\.webp"/);
  assert.ok(!/mk-menu-ft/.test(html), 'plus de pied de menu (message, Instagram)');
  assert.ok(!/mailto:/.test(html), 'aucun mailto');
  assert.ok(!/admin@makenaevents\.com/.test(html.split('<main')[0].split('</head>')[1] || ''));
});

test('commun : base en panne → commun du dépôt', async () => {
  const c = await chargerCommun(async () => { throw new Error('down'); });
  assert.equal(c.marque.email, DEFAUTS.commun.marque.email);
});

test('fonction : / rendu par la fonction', async () => {
  const { default: page } = await import('../netlify/functions/page.mjs');
  const r = await page(new Request('https://makenaevents.com/'), {}, sans);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('netlify-cache-tag'), 'site,page-accueil');
});

test('une seule saisie : la carte qui mène à une page destination reprend ses dates', async () => {
  const portimao = { ...DEFAUTS.portimao, debut: '2027-06-06', fin: '2027-06-14' };
  const { contenu } = await chargerPage({ chemin: '/', lireReglage: avec({ 'site:page:en:portimao': portimao }) });
  const ev = contenu.evenements.find(e => e.bouton?.href === '/portimao');
  assert.ok(ev, 'carte Portimão reliée à /portimao');
  assert.equal(ev.debut, '2027-06-06');
  assert.equal(ev.fin, '2027-06-14');
  const autre = contenu.evenements.find(e => e.id === 'berlin');
  assert.equal(autre.debut, DEFAUTS.accueil.evenements.find(e => e.id === 'berlin').debut, 'sans page liée : dates de l’accueil');
});

test('marque : logo d’en-tête et icône d’onglet modifiables ; vides, les fichiers d’origine', async () => {
  const commun = { ...DEFAUTS.commun, marque: { ...DEFAUTS.commun.marque, logo_entete: 'images/logo-makena-2026.png', icone: 'images/accueil/boat.webp' } };
  const lire = avec({ 'site:page:en:commun': commun });
  const { page, contenu } = await chargerPage({ chemin: '/privacy', lireReglage: lire });
  const html = rendrePage(page, contenu, { commun: await chargerCommun(lire) });
  assert.match(html, /class="mk-logo"[^>]*><img src="\/images\/logo-makena-2026\.png"/);
  assert.match(html, /<link rel="icon"[^>]*href="\/images\/accueil\/boat\.webp"/);
  assert.match(html, /<link rel="apple-touch-icon"[^>]*href="\/images\/accueil\/boat\.webp"/);
  const defaut = rendrePage(page, contenu, { commun: await chargerCommun(sans) });
  assert.match(defaut, /<img src="\/assets\/socle\/logo-120\.webp\?v=\w+" srcset="\/assets\/socle\/logo-120\.webp\?v=\w+ 120w, \/assets\/socle\/logo\.webp\?v=\w+ 240w" sizes="58px"/, 'logo par défaut : version 120 px pour l’écran');
  assert.doesNotMatch(html, /srcset/, 'logo choisi dans l’admin : pas de variante supposée');
  assert.match(defaut, /<link rel="icon" type="image\/png" sizes="32x32" href="\/favicon\.png">/);
});

test('aperçu : l’en-tête, le menu et le pied en brouillon s’affichent ; jamais en ligne', async () => {
  const brouillon = { ...DEFAUTS.commun, marque: { ...DEFAUTS.commun.marque, nom: 'Brouillon Events' } };
  const lire = avec({ 'site:brouillon:en:commun': brouillon });
  assert.equal((await chargerCommun(lire, 'en', { apercu: true })).marque.nom, 'Brouillon Events');
  assert.equal((await chargerCommun(lire)).marque.nom, DEFAUTS.commun.marque.nom);
});

test('une seule saisie : un bouton en adresse complète du site est aussi relié', async () => {
  const accueil = structuredClone(DEFAUTS.accueil);
  /* ancienne ligne saisie à la main avec l'adresse complète : reconnue comme la carte de la destination, pas en double */
  accueil.evenements.push({ id: 'vieux', ville: 'Portimão', debut: '2027-01-01', sous_titre: 'x', photo: 'images/accueil/boat.webp', couleur: 'rose', bouton: { texte: 'Go', href: 'https://www.makenaevents.com/portimao' } });
  const portimao = { ...DEFAUTS.portimao, debut: '2027-06-07', fin: '2027-06-15' };
  const { contenu } = await chargerPage({ chemin: '/', lireReglage: avec({ 'site:page:en:accueil': accueil, 'site:page:en:portimao': portimao }) });
  const l = contenu.evenements.filter(e => /portimao/.test(e.bouton.href));
  assert.equal(l.length, 1);
  assert.equal(l[0].debut, '2027-06-07');
  assert.equal(l[0].couleur, 'orange', 'réglage de la page destination');
});
