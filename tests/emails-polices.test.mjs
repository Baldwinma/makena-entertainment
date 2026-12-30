// Polices des e-mails = polices du site (propriétaire, 2026-12-30) : Unbounded (titres), DM Sans (textes), DM Mono (codes),
// chargées depuis le site par chaque e-mail, avec une police sûre pour les messageries qui refusent les polices chargées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, serveur } from './aide.mjs';

process.env.SITE_URL = 'https://makenaevents.com';
const require = createRequire(import.meta.url);
const gab = require('../netlify/functions/lib/gabarit-mail.js');
const { affiche } = require('../netlify/functions/lib/affiche-mail.js');
const { simple } = require('../netlify/functions/lib/polices-mail.js');
const RACINE = new URL('..', import.meta.url);
const EMAILS = {
  gabarit: () => gab.page({ titre: 'Your ticket', rangees: [gab.texte('See you soon'), gab.blocCode('Code', 'FREE12')] }),
  affiche: () => affiche({ titre: 'Tickets are open', texte: 'See you soon', bouton: 'Get tickets', lien: 'https://makenaevents.com/portimao' }),
  equipe: () => simple('New message', '<p>Hello</p>'),
};

for (const [nom, faire] of Object.entries(EMAILS)) test(`${nom} : charge les polices du site, à une adresse complète et qui existe`, () => {
  const h = faire(), urls = [...h.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
  for (const f of ['Unbounded', 'DM Sans', 'DM Mono']) assert.match(h, new RegExp(`@font-face\\{font-family:'${f}'`), f);
  assert.ok(urls.length >= 3);
  for (const u of urls) { assert.ok(u.startsWith('https://makenaevents.com/assets/socle/polices/'), u); assert.ok(existsSync(new URL('.' + new URL(u).pathname, RACINE)), u); }
  /* Outlook pour Windows met Times quand il ne connaît pas la première police : règles cachées pour lui, Arial à la place */
  assert.match(h, /<style>@media screen\{@font-face/); assert.match(h, /<!--\[if mso\]><style>[^<]*Arial[^<]*<\/style><!\[endif\]-->/);
});

test('aucun e-mail n’écrit sa police à part : tout vient de lib/polices-mail.js', () => {
  const D = new URL('../netlify/functions/', import.meta.url);
  for (const f of [...readdirSync(D), ...readdirSync(new URL('lib/', D)).map(x => 'lib/' + x)].filter(x => x.endsWith('.js') && x !== 'lib/polices-mail.js'))
    assert.doesNotMatch(readFileSync(new URL(f, D), 'utf8'), /font-family:/, f);
});

test('les polices se lisent depuis une messagerie : en-tête d’accès ouvert', () => {
  assert.match(readFileSync(new URL('_headers', RACINE), 'utf8'), /^\/assets\/socle\/polices\/\*\n\s+Access-Control-Allow-Origin: \*$/m);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
test('dans un navigateur : titre en Unbounded, texte en DM Sans, code en DM Mono', async () => {
  const p = await b.newPage(); await p.goto(srv.url + '/404.html');
  await p.setContent(EMAILS.gabarit().replaceAll('https://makenaevents.com', srv.url));
  const vues = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')).sort(); });
  assert.deepEqual(vues, ['DM Mono', 'DM Sans', 'Unbounded']);
});
