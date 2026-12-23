// Textes d'interface modifiables dans l'admin (Réglages › Textes, app_settings « site:textes ») :
// sans réglage, les pages gardent leurs textes d'origine ; un texte enregistré remplace l'origine partout où il sert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import page from '../netlify/functions/page.mjs';
import { fusionner, DEFAUTS_TEXTES, definirTextes, th, tt } from '../netlify/functions/lib/site/textes.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const lecteur = textes => async cle => (cle === 'site:textes' && textes ? JSON.stringify(textes) : null);
const rendu = async (chemin, textes) => (await page(new Request('https://makenaevents.com' + chemin), {}, lecteur(textes))).text();

test('fusion : clé inconnue ignorée, vide ou non-texte = texte d’origine', () => {
  const f = fusionner({ partage: { inscrire: '  ', reponses: 42, prochain: 'Then: {title}' }, pirate: { x: 'y' } });
  assert.equal(f.partage.inscrire, 'Get notified');
  assert.equal(f.partage.reponses, 'Quick *answers.*');
  assert.equal(f.partage.prochain, 'Then: {title}');
  assert.equal(f.pirate, undefined);
  assert.deepEqual(fusionner(null), DEFAUTS_TEXTES);
});

test('th échappe le texte et les valeurs, *mot* devient <em> ; tt reste brut', () => {
  definirTextes({ festival: { presente: '<b>Last</b> in *{city}.*' } });
  assert.equal(th('festival.presente', { city: 'D&C' }), '&lt;b&gt;Last&lt;/b&gt; in <em>D&amp;C.</em>');
  assert.equal(tt('festival.presente', { city: 'D&C' }), '<b>Last</b> in D&C.');
  definirTextes(null);
});

test('sans réglage, une page de festival garde ses textes d’origine', async () => {
  const h = await rendu('/afro-plus-dc');
  assert.match(h, /Quick <em>answers\.<\/em>/);
  assert.match(h, />Get notified</);
  assert.match(h, /Back to top ↑/);
  assert.match(h, /Skip to content/);
  assert.match(h, /id="mk-textes"/);
});

test('un texte enregistré remplace l’origine sur la page et dans les scripts', async () => {
  const h = await rendu('/afro-plus-dc', { partage: { inscrire: 'Join the list', reponses: 'Your *questions.*' }, commun: { haut: 'Up ↑', fermer: 'Shut' } });
  assert.match(h, /Your <em>questions\.<\/em>/);
  assert.match(h, />Join the list</);
  assert.doesNotMatch(h, />Get notified</);
  assert.match(h, /Up ↑/);
  assert.match(h, /"commun\.fermer":"Shut"/);
  // le réglage d'une page ne déborde pas sur la suivante
  assert.match(await rendu('/afro-plus-dc'), />Get notified</);
});

test('page d’une soirée et d’une réservation : libellés venant du réglage', async () => {
  const ev = await rendu('/events/portimao-all-white-party', { evenement: { admettre: 'Let in', age_texte: '{age}+ only' } });
  assert.match(ev, /Makena · Let in</);
  assert.doesNotMatch(ev, /\d+\+ only/, 'âge masqué tant que la case de la page est décochée');
  const sj = await rendu('/afriskii-snow-escape', { reservation: { choisir: 'Pick a room', payer: 'Pay now' } });
  assert.match(sj, />Pick a room</);
  assert.match(sj, /"reservation\.payer":"Pay now"/);
});

const appel = (base, { methode = 'GET', query = '', corps } = {}) => traiter(
  new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
    method: methode, headers: { authorization: 'Bearer ' + createAdminToken('lea'), 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
  }), { base, purger: async () => true });

test('admin : Réglages › Textes lit les textes d’origine et enregistre dans site:textes', async () => {
  const b = baseMemoire();
  const c = await (await appel(b, { query: '?action=reglage&nom=textes' })).json();
  assert.equal(c.contenu.partage.inscrire, 'Get notified');
  c.contenu.partage.inscrire = 'Join the list';
  const r = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'textes', contenu: c.contenu, version: null } });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(b.m.get('site:textes').value).partage.inscrire, 'Join the list');
});

test('navigateur : les scripts de la page affichent les textes du réglage', async () => {
  const { chromium, serveur, horsLigne } = await import('./aide.mjs');
  const srv = await serveur(lecteur({ commun: { fermer: 'Shut' }, formulaires: { erreur_prenom: 'Name please.' } }));
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await horsLigne(ctx);
    const p = await ctx.newPage();
    await p.goto(srv.url + '/ambassador');
    await p.click('#mk-mb');
    assert.equal((await p.textContent('#mk-mb')).trim(), 'Shut');
    assert.equal((await p.textContent('#mk-menu .mk-menu-x')).replace('×', '').trim(), 'Shut');
    await p.click('#mk-menu .mk-menu-x'); await p.waitForTimeout(700);
    await p.focus('#firstName'); await p.keyboard.press('Tab');
    await p.focus('#firstName'); await p.keyboard.press('Tab');
    assert.equal(await p.textContent('#firstName-err'), 'Name please.');
  } finally { await b.close(); srv.close(); }
});
