import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';
import page from '../netlify/functions/page.mjs';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { completer, valider } from '../netlify/functions/lib/site/champs.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const sans = async () => null;
const ANCIENNES = {
  '/dc-welcome-party': '/events/dc-welcome-party', '/dc-rnb-day-party': '/events/dc-rnb-day-party',
  '/dc-amapiano-vs-afrobeat': '/events/dc-amapiano-vs-afrobeat', '/dc-brunch-day-party': '/events/dc-brunch-day-party',
  '/dc-dancehall-soca-kompa': '/events/dc-dancehall-soca-kompa', '/dc-group-chat-linkup': '/events/dc-group-chat-linkup',
  '/dc-last-last-after-party': '/events/dc-last-last-after-party', '/dc-all-white-boat-party': '/events/dc-all-white-boat-party',
  '/dc-all-white-closing-party': '/events/dc-all-white-closing-party', '/welcome-party-portimao': '/events/portimao-welcome-party',
};

test('soirée : date, heures, lieu, festival parent, JSON-LD Event', async () => {
  const h = await rendu('/events/dc-welcome-party');
  assert.ok(h.includes('Welcome Party'));
  assert.match(h, /Thursday, September 3, 2026|September 3, 2026/);
  assert.match(h, /11 PM/);
  assert.ok(h.includes('Spectrum Lounge'));
  assert.match(h, /href="\/afro-plus-dc"/);
  assert.match(h, /"@type":\s*"Event"/);
  assert.match(h, /"startDate":\s*"2026-09-03T23:00"/);
  assert.match(h, /<link rel="canonical" href="https:\/\/makenaevents\.com\/events\/dc-welcome-party">/);
});

test('soirée passée : le dire, pousser vers la prochaine édition, aucun bouton d\'achat', async () => {
  const h = await rendu('/events/dc-welcome-party');
  assert.match(h, /This party is over/);
  assert.match(h, /September 2–6, 2027|Sep 2–6, 2027/);
  assert.doesNotMatch(h, /data-ticket-id|Get tickets/);
});

test('soirée en vente : bouton billets, paliers en direct par ticket-availability', () => {
  const d = completer(MODELES.evenement.schema, { ...DEFAUTS['dc-welcome-party'], statut: 'en_vente', billet_id: 'dc_welcome_party', billets: '/dc-packages' });
  const html = rendrePage({ id: 'x', modele: 'evenement', chemin: '/events/x' }, d, { commun: completer(MODELES.commun.schema, DEFAUTS.commun) });
  assert.match(html, /<a class="mk-btn mk-btn--org[^"]*" href="\/dc-packages"[^>]*>Get tickets/);
  assert.match(html, /data-ticket-id="dc_welcome_party"/);
  assert.doesNotMatch(html, /This party is over/);
});

test('soirée : un identifiant de billet hostile est refusé', () => {
  const err = valider(MODELES.evenement.schema, { ...DEFAUTS['dc-welcome-party'], billet_id: '"><script>' });
  assert.ok(err.erreurs.some(x => x.champ === 'billet_id' && x.code === 'motif'));
});

test('anciennes adresses : 301 vers /events/…', async () => {
  for (const [ancien, neuf] of Object.entries(ANCIENNES)) {
    for (const a of [ancien, ancien + '.html']) {
      const r = await page(new Request('https://makenaevents.com' + a), {}, sans);
      assert.equal(r.status, 301, a);
      assert.equal(r.headers.get('location'), neuf, a);
    }
    assert.ok(INDEX.some(p => p.chemin === neuf), neuf);
    assert.ok(!existsSync(join(RACINE, ancien.slice(1) + '.html')), 'ancien fichier supprimé ' + ancien);
  }
});

test('festival D.C. : les soirées 2026 ne sont plus listées (2026-12-13)', async () => {
  const h = await rendu('/afro-plus-dc');
  for (const neuf of Object.values(ANCIENNES).filter(c => c.includes('/dc-'))) assert.ok(!h.includes(`href="${neuf}"`), neuf);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const w of [320, 375, 1280]) {
  test(`soirée à ${w} px : pas de débordement, aucune erreur`, async () => {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(srv.url + '/events/portimao-welcome-party', { waitUntil: 'load' });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}
