// Pixel Meta : réglé dans l'Admin (Réglages › Meta), chargé seulement après l'accord du visiteur (bandeau cookies).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu, enVente } from './aide.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

/** Lecteur qui sert le Commun du dépôt avec un groupe « meta » choisi. */
const avecMeta = meta => async k => (k === 'site:page:en:commun' ? JSON.stringify({ ...DEFAUTS.commun, meta: { ...DEFAUTS.commun.meta, ...meta } }) : enVente(k));

test('par défaut : script du pixel (numéro de Makena) et bandeau cookies caché, jamais Meta chargé d’office', async () => {
  for (const c of ['/', '/portimao', '/checkout-success']) {
    const h = await rendu(c);
    assert.match(h, /<script src="\/assets\/socle\/meta\.js\?v=\w+" defer data-pixel="1231363645790523"/, c);
    assert.match(h, /<div class="mk-ck" id="mk-cookies" role="region" aria-label="[^"]+" hidden>/, c);
    assert.doesNotMatch(h, /connect\.facebook\.net|facebook\.com\/tr/, c);
  }
});

test('le bandeau a deux boutons de même poids et un lien vers la page cookies', async () => {
  const h = await rendu('/');
  const b = h.match(/<div class="mk-ck"[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.match(b, /<button type="button" class="mk-pill mk-ck-b" data-mk-ck="non">Decline<\/button>/);
  assert.match(b, /<button type="button" class="mk-pill mk-ck-b" data-mk-ck="oui">Accept<\/button>/);
  assert.match(b, /href="\/cookies"/);
});

test('interrupteur coupé dans l’Admin : ni pixel ni bandeau', async () => {
  const h = await rendu('/', avecMeta({ actif: false }));
  assert.doesNotMatch(h, /meta\.js|mk-cookies/);
});

test('numéro de pixel douteux : ignoré, jamais recopié', async () => {
  const h = await rendu('/', avecMeta({ pixel: '123"><script>alert(1)</script>' }));
  assert.doesNotMatch(h, /meta\.js|alert\(1\)/);
});

test('vérification du domaine : balise Meta posée quand le code est saisi, ignorée s’il est douteux', async () => {
  assert.match(await rendu('/', avecMeta({ verification: 'abc123def456ghi789' })), /<meta name="facebook-domain-verification" content="abc123def456ghi789">/);
  assert.doesNotMatch(await rendu('/', avecMeta({ verification: 'x"><b>' })), /facebook-domain-verification/);
  assert.doesNotMatch(await rendu('/'), /facebook-domain-verification/);
});

test('page à billets : le script du pixel porte la page vue (ViewContent)', async () => {
  const h = await rendu('/portimao');
  assert.match(h, /data-pixel="1231363645790523" data-vue="portimao" data-vue-nom="[^"]+"/);
  assert.doesNotMatch(await rendu('/cookies'), /data-vue=/);
});

test('les textes du bandeau se changent dans l’Admin', async () => {
  const h = await rendu('/', avecMeta({ bandeau_texte: 'Nous utilisons le pixel.', accepter: 'Oui', refuser: 'Non' }));
  assert.match(h, /Nous utilisons le pixel\./);
  assert.match(h, /data-mk-ck="oui">Oui</);
  assert.match(h, /data-mk-ck="non">Non</);
});
