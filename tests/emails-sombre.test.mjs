// Mode noir des e-mails et forme des photos : lisible en sombre dans chaque thème, clair inchangé, couverture jamais coupée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium } from './aide.mjs';
const require = createRequire(import.meta.url);
const A = require('../netlify/functions/lib/affiche-mail.js'), gab = require('../netlify/functions/lib/gabarit-mail.js'), { simple } = require('../netlify/functions/lib/polices-mail.js');
const { photoEntiere } = require('../netlify/functions/lib/forme-photo.js'), { visuelPage } = require('../netlify/functions/lib/annonce-mail.js');
let b;
before(async () => { b = await chromium.launch(); });
after(() => b.close());

const annonce = theme => A.affiche({ theme, etiquette: 'On sale now', titre: 'Paris is open', texte: 'Hi <strong style="color:inherit">Ana</strong>', infos: [['Dates', 'Jun 18'], ['Where', 'Paris']], offres: [{ nom: 'Pass', note: 'Next: €49', prix: '€39' }], bouton: 'Get <strong style="color:inherit">tickets</strong>', lien: 'https://x.co', bouton2: 'See more', lien2: 'https://x.co', cartesTitre: 'The parties', cartes: [{ nom: 'Boat', note: 'Fri', photo: 'https://x.co/a.jpg', lien: 'https://x.co' }], pied: 'Bye' });
const PERSO = A.themePerso({ fond: '#FFE0E0', papier: '#FFFFFF', bande: '#0B6F80', accent: '#FFD400' });
const billet = () => gab.page({ titre: 'Your ticket', etiquette: 'Paris', rangees: [gab.texte('Hi Ana'), gab.petit('Small'), gab.blocCode('Code', 'AB12'), gab.tableau('Details', [['Total', '€39', true]]), gab.rangee(gab.carte('Pass', { fond: '#E7BC52', encre: gab.C.encre })), gab.rangee(gab.qr('https://x.co/q.png', 'QR', 'MK-1')), gab.rangee(gab.bouton('https://x.co', 'Open'))], pied: 'Bye' });

/* contraste réel de chaque texte sur le premier fond plein derrière lui */
const mesurer = async (html, schema) => {
  const p = await b.newPage({ colorScheme: schema, viewport: { width: 375, height: 900 } });
  await p.route('https://**', r => r.abort()); await p.setContent(html);
  const r = await p.evaluate(() => {
    const n = c => c.match(/[\d.]+/g).map(Number), L = c => { const [r, g, b] = n(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const fond = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if ((n(c)[3] ?? 1) > 0) return c; } return 'rgb(255,255,255)'; };
    const bas = [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) && e.getClientRects().length && !e.closest('style')).map(e => { const [x, y] = [L(getComputedStyle(e).color), L(fond(e))].sort((a, b) => b - a); return [+((x + 0.05) / (y + 0.05)).toFixed(2), e.textContent.trim().slice(0, 20)]; }).filter(x => x[0] < 4.5);
    return { bas, fond: L(fond(document.querySelector('.m-papier'))), large: document.documentElement.scrollWidth };
  });
  await p.close(); return r;
};

test('mode noir : fond foncé et textes lisibles dans chaque thème, couleurs à soi, billet et mail d’équipe', async () => {
  const mails = [...Object.keys(A.THEMES).map(k => [k, annonce(k)]), ['perso', annonce(PERSO)], ['billet', billet()], ['equipe', simple('New message', '<p>Hello</p>')]];
  for (const [nom, html] of mails) {
    const noir = await mesurer(html, 'dark');
    assert.deepEqual(noir.bas, [], nom + ' : textes illisibles en noir'); assert.ok(noir.fond < 0.05, `${nom} : carte foncée (${noir.fond})`); assert.ok(noir.large <= 375, nom);
  }
});

test('mode clair : les thèmes clairs restent clairs', async () => {
  for (const html of [annonce('soleil'), annonce('blanc'), annonce(PERSO), billet()]) assert.ok((await mesurer(html, 'light')).fond > 0.8);
});

const png = (l, h) => { const o = Buffer.alloc(24); o.write('\x89PNG', 0, 'latin1'); o.writeUInt32BE(l, 16); o.writeUInt32BE(h, 20); return async () => new Response(o); };
test('forme des photos : large entière, debout recadrée, bandeau repéré, illisible entière', async () => {
  const f = (nom, lire) => photoEntiere(`images/essai/${nom}.webp`, 1200, 'https://makenaevents.com', lire);
  const large = await f('couverture', png(200, 66)); assert.ok(large.bandeau); assert.doesNotMatch(large.src, /h=|fit=/);
  const photo = await f('photo', png(200, 133)); assert.equal(photo.bandeau, false); assert.doesNotMatch(photo.src, /h=|fit=/);
  assert.match((await f('debout', png(200, 299))).src, /w=1200&h=900&fit=cover/);
  const panne = await f('panne', async () => { throw new Error('réseau'); }); assert.ok(panne.src); assert.doesNotMatch(panne.src, /h=/);
  assert.equal((await photoEntiere('https://evil.co/a.jpg', 1200, 'https://makenaevents.com', png(200, 66))).src, '');
});

test('soirées : une couverture en bandeau prend toute la ligne', async () => {
  const s = n => ({ id: n, nom: n, date: 'Fri', photo: `images/bandeaux/${n}.webp`, lien: '/x' });
  const v = await visuelPage({ nom: 'Portimão', genre: 'festival', dates: 'Jun', lieu: 'Portugal', photos: ['images/bandeaux/a.webp'], soirees: [s('a'), s('b')], passes: [], tarifs: [], billets: [] }, { prix: false, base: 'https://makenaevents.com', lire: png(200, 66) });
  const html = A.affiche({ titre: 'x', ...v }); assert.equal(html.match(/colspan="2"/g).length, 2); assert.doesNotMatch(html, /fit=cover/);
});
