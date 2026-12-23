// Scan, Avis, Codes promo, Ambassadeurs : aucun débordement à 360, 390 et 1280, aucun texte sous 13 px, cibles de 44 px,
// panneaux compris ; calculs du rythme des entrées et de la note.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';
import { rythme, entreesDe, extraireCode, dateCourte } from '../assets/admin/scan-calc.js';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const AVIS = { avis: [{ cle: 'a', prenom: 'Eve', email: 'une-adresse-tres-longue-sans-espace@exemple.test', note: 4, texte: 'Superb'.repeat(12), statut: 'attente', date: '2027-06-14T10:00:00Z' }] };
const routes = { ...ROUTES, '**/.netlify/functions/admin-avis*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(AVIS) }) };
const ECRANS = [
  ['scan', '[data-sc-camera]', async p => { await p.click('[data-sc-onglet="acheteurs"]'); }],
  ['avis', '[data-av-publier]', null],
  ['codes', '[data-cp-code]', async p => { await p.click('[data-cp-creer]'); await p.click('input[name=cp-portee][value=billets]'); await p.locator('.cp-groupe').first().evaluate(d => { d.open = true; }); }],
  ['ambassadeurs', '[data-am-course] [data-amb]', async p => { await p.click('[data-am-course] [data-amb]'); await p.click('[data-am-hors-ligne] summary'); }],
];
const mesurer = p => p.evaluate(() => {
  const zone = document.querySelector('#vz-pan[open]') || document.querySelector('main'), vu = x => x.getClientRects().length && x.getBoundingClientRect().width > 1;
  return { deborde: document.documentElement.scrollWidth - innerWidth, zone: zone.scrollWidth - zone.clientWidth,
    petits: [...zone.querySelectorAll('*')].filter(x => !x.childElementCount && x.textContent.trim() && vu(x) && parseFloat(getComputedStyle(x).fontSize) < 13).map(x => x.textContent.trim()),
    cibles: [...zone.querySelectorAll('button, a, summary, select, input, textarea')].filter(vu).map(x => { const c = x.closest('label') || x; return [x.id || x.textContent.trim() || x.className, Math.round(c.getBoundingClientRect().height)]; }).filter(x => x[1] < 44) };
});

for (const largeur of [360, 390, 1280]) test(`quatre écrans remplis à ${largeur} px`, async () => {
  const p = await ouvrirAdmin(b, srv, { largeur, routes, base: baseRemplie() });
  for (const [ecran, attendu, geste] of ECRANS) {
    await p.evaluate(h => { location.hash = '#/' + h; }, ecran);
    await p.waitForSelector(attendu);
    for (const etape of [null, geste]) {
      await etape?.(p);
      assert.deepEqual(await mesurer(p), { deborde: 0, zone: 0, petits: [], cibles: [] }, `${ecran}${etape ? ' (ouvert)' : ''} à ${largeur}`);
    }
  }
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('rythme : une case par quart d’heure, un billet compté une fois, seulement la soirée choisie', () => {
  const T = Date.parse('2027-06-05T23:00:00Z'), a = min => new Date(T - min * 60000).toISOString();
  const l = entreesDe({ attendees: [{ ticketCode: 'A', eventId: 'x', holderName: 'Ama', tierName: 'VIP', checkedIn: true, checkedInAt: a(3) }, { ticketCode: 'B', eventId: 'y', checkedIn: true, checkedInAt: a(1) }, { ticketCode: 'C', eventId: 'x', checkedIn: false }],
    recentScans: [{ ticket_code: 'A', event_id: 'x', holder_name: 'Ama', checked_in_at: a(3) }, { ticket_code: 'D', event_id: 'x', checked_in_at: a(20) }, { ticket_code: 'E', event_id: 'x', checked_in_at: a(500) }] }, id => id === 'x');
  assert.deepEqual(l.map(x => x.code), ['A', 'D', 'E']);
  assert.equal(l[0].type, 'VIP');
  assert.deepEqual(rythme(l, T), [0, 0, 0, 0, 0, 0, 1, 1]);
  assert.equal(extraireCode(' https://x.test/ticket?ticket=mkn-1 '), 'MKN-1');
  assert.equal(dateCourte('June 5, 2027'), '5 juin');
  assert.equal(dateCourte('Sept 5'), 'Sept 5', 'une date illisible reste telle quelle');
});
