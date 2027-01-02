import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { echappe, lienSur, imageSure } from '../netlify/functions/lib/site/echappe.mjs';
import { valider, completer } from '../netlify/functions/lib/site/champs.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
import page from '../netlify/functions/page.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const sans = async () => null;
const avec = obj => async cle => (cle in obj ? JSON.stringify(obj[cle]) : null);

test('échappement : balises, guillemets et esperluettes', () => {
  assert.equal(echappe('<script>"a"&\'b\''), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;');
});

test('liens : seuls https, mailto, tel et chemins internes passent', () => {
  assert.equal(lienSur('javascript:alert(1)'), null);
  assert.equal(lienSur(' JavaScript:alert(1)'), null);
  assert.equal(lienSur('//evil.com'), null);
  assert.equal(lienSur('data:text/html,x'), null);
  assert.equal(lienSur('/refunds'), '/refunds');
  assert.equal(lienSur('#recap'), '#recap');
  assert.equal(lienSur('https://www.eventbrite.com/o/x'), 'https://www.eventbrite.com/o/x');
  assert.equal(lienSur('mailto:hello@makenaevents.com'), 'mailto:hello@makenaevents.com');
});

test('images : chemins du site ou espace Supabase du site seulement', () => {
  assert.equal(imageSure('images/a.webp'), '/images/a.webp');
  assert.equal(imageSure('/assets/socle/logo.webp'), '/assets/socle/logo.webp');
  assert.equal(imageSure('https://evil.com/a.jpg'), null);
  assert.equal(imageSure('/images/../netlify.toml'), null);
  const sb = 'https://abc.supabase.co/storage/v1/object/public/site/x/a.webp';
  assert.equal(imageSure(sb, 'https://abc.supabase.co'), sb);
  assert.equal(imageSure('https://abc.supabase.co/storage/v1/object/public/autre/a.webp', 'https://abc.supabase.co'), null);
});

test('champs : un titre vide et une date fausse sont refusés, avec le nom du champ', () => {
  const { schema } = MODELES.festival;
  const c = structuredClone(DEFAUTS.portimao);
  c.titre = '';
  c.debut = '2027-13-01';
  c.edition_passee.evenements[0].debut = '25:00';
  const r = valider(schema, c);
  assert.equal(r.ok, false);
  const champs = r.erreurs.map(e => e.champ);
  assert.ok(champs.includes('titre'), champs);
  assert.ok(champs.includes('debut'), champs);
  assert.ok(champs.includes('edition_passee.evenements[0].debut'), champs);
});

test('champs : un lien javascript: et un id en double sont refusés', () => {
  const { schema } = MODELES.festival;
  const c = structuredClone(DEFAUTS.portimao);
  c.guides[0].lien = 'javascript:alert(1)';
  c.edition_passee.evenements[1].id = c.edition_passee.evenements[0].id;
  const champs = valider(schema, c).erreurs.map(e => e.champ);
  assert.ok(champs.includes('guides[0].lien'), champs);
  assert.ok(champs.includes('edition_passee.evenements[1].id'), champs);
});

test('champs : tous les contenus par défaut sont valides', () => {
  for (const p of INDEX) {
    const r = valider(MODELES[p.modele].schema, DEFAUTS[p.id]);
    assert.ok(r.ok, p.id + ' : ' + JSON.stringify(r.erreurs));
  }
});

test('champs : completer remplit un champ manquant sans toucher au reste', () => {
  const { schema } = MODELES.festival;
  const c = structuredClone(DEFAUTS.portimao);
  delete c.galerie;
  delete c.faq_lien;
  const r = completer(schema, c);
  assert.deepEqual(r.galerie, []);
  assert.equal(r.titre, c.titre);
  assert.ok('galerie' in r && !('galerie' in c), 'pas de mutation');
});

test('contenu : le contenu publié passe avant celui du dépôt', async () => {
  const publie = { ...DEFAUTS.portimao, titre: 'Portimão is back' };
  const r = await chargerPage({ chemin: '/portimao', lireReglage: avec({ 'site:page:en:portimao': publie }) });
  assert.equal(r.page.id, 'portimao');
  assert.equal(r.contenu.titre, 'Portimão is back');
});

test('contenu : base en panne → contenu du dépôt', async () => {
  const r = await chargerPage({ chemin: '/portimao', lireReglage: async () => { throw new Error('down'); } });
  assert.equal(r.contenu.titre, DEFAUTS.portimao.titre);
});

test('contenu : contenu publié illisible ou partiel → complété, sans erreur', async () => {
  const r1 = await chargerPage({ chemin: '/portimao', lireReglage: async () => '{pas du json' });
  assert.equal(r1.contenu.titre, DEFAUTS.portimao.titre);
  const r2 = await chargerPage({ chemin: '/portimao', lireReglage: avec({ 'site:page:en:portimao': { titre: 'Only a title' } }) });
  assert.equal(r2.contenu.titre, 'Only a title');
  assert.deepEqual(r2.contenu.galerie, []);
  assert.ok(rendrePage(r2.page, r2.contenu).includes('Only a title'));
});

test('contenu : chemin inconnu ou page archivée → null', async () => {
  assert.equal(await chargerPage({ chemin: '/nope', lireReglage: sans }), null);
  const index = INDEX.map(p => (p.id === 'portimao' ? { ...p, statut: 'archive' } : p));
  assert.equal(await chargerPage({ chemin: '/portimao', lireReglage: avec({ 'site:index': index }) }), null);
});

test('rendu : Portimão par défaut — titre, 13 soirées 2027 (sans 2026), socle posé, textes échappés', async () => {
  const { page: p, contenu } = await chargerPage({ chemin: '/portimao', lireReglage: sans });
  const html = rendrePage(p, contenu);
  assert.match(html, /<h1>Makena <span class="fs-t-p">returns to<\/span> <span class="fs-t-c">Portimão<\/span><\/h1>/);
  assert.equal(html.match(/<article class="fs-ev"/g).length, 13);
  assert.match(html, /<header class="mk-top"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/makenaevents\.com\/portimao">/);
  const xss = rendrePage(p, { ...contenu, titre: '<img src=x onerror=alert(1)>', accroche: '</script><b>' });
  assert.ok(!xss.includes('<img src=x'));
  assert.ok(!/<\/script><b>/.test(xss));
});

test('fonction : page servie avec cache CDN et étiquette de purge', async () => {
  const r = await page(new Request('https://makenaevents.com/portimao'), {});
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(r.headers.get('netlify-cdn-cache-control'), /s-maxage=\d+/);
  assert.match(r.headers.get('netlify-cdn-cache-control'), /durable/);
  assert.equal(r.headers.get('netlify-cache-tag'), 'site,page-portimao');
  assert.match(r.headers.get('cache-control'), /max-age=0/);
  assert.match(await r.text(), /Makena returns to Portimão/);
});

test('fonction : chemin inconnu → 404 avec la page 404 du site', async () => {
  const r = await page(new Request('https://makenaevents.com/nope-nope'), {});
  assert.equal(r.status, 404);
  assert.match(await r.text(), /<html/);
});

test('fonction : aperçu refusé sans jeton admin', async () => {
  const r = await page(new Request('https://makenaevents.com/portimao?apercu=1'), {});
  assert.equal(r.status, 401);
});

test('défauts générés à jour avec donnees/pages', async () => {
  const { execFileSync } = await import('node:child_process');
  execFileSync('node', ['outils/site/genere.mjs', '--verifier'], { cwd: new URL('..', import.meta.url) });
});

test('barre collante dans un repère de page (aside étiqueté), comme le reste du contenu', async () => {
  const { rendu } = await import('./aide.mjs');
  for (const c of ['/', '/portimao', '/trips', '/afriskii', '/events/portimao-welcome-party']) {
    const h = await rendu(c);
    assert.match(h, /<aside class="mk-sb-z" aria-label="Quick booking">\s*<div class="mk-sb"/, c);
  }
});

test('pied de page : le titre de la liste d’invités est un h2 (pas de saut de niveau après le h1)', async () => {
  const { pied } = await import('../netlify/functions/lib/site/modeles/commun.mjs');
  const c = JSON.parse(readFileSync(new URL('../donnees/pages/commun.json', import.meta.url)));
  assert.match(pied({ ...c, liste: { ...c.liste, affiche: true } }), /<h2 id="vyglt">/);
});
