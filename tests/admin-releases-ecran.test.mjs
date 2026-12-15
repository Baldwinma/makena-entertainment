// Écran Billets : releases d'un billet du catalogue (Welcome Party…) renommées, retirées, rétablies, ajoutées, puis enregistrées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirSoiree, ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const palier = (id, name, prix, cap = 100) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false });
const TICKETS = [{ id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', catalogue: true,
  retirees: [{ id: 'tier_6', name: 'Final Release' }], tiers: [palier('tier_1', 'Community Release', 1500), palier('tier_2', 'Early Bird', 2000)] }];

const ROUTES = posts => ({
  '**/.netlify/functions/admin-ticket-config': r => {
    if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS }));
    posts.push(JSON.parse(r.request().postData())); return r.fulfill(json(200, { ok: true }));
  },
  '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
});
const ligne = (p, tier) => p.locator(`tr[data-palier="pt27_welcome_party:${tier}"]`);
const pause = p => p.waitForTimeout(400);
/* Téléphone : le nom s'affiche en texte, un toucher ouvre le champ. */
const nommer = async (l, v) => { const vu = l.locator('[data-rel-nom-voir]'); if (await vu.isVisible()) await vu.click(); await l.locator('[data-rel-nom]').fill(v); };

for (const largeur of [375, 1280]) test(`${largeur} px : releases modifiées directement dans le tableau (pas de bloc à part)`, async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { largeur, routes: ROUTES(posts) });
  p.on('dialog', d => d.accept());
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  await ligne(p, 'tier_1').waitFor();
  assert.equal(await p.locator('[data-releases]').count(), 0, 'plus de bloc « Modifier les releases »');

  /* renommer dans la ligne, puis Enregistrer de la ligne : nom puis prix/places */
  await nommer(ligne(p, 'tier_1'), 'Community');
  await ligne(p, 'tier_1').locator('[data-enregistrer]').click(); await pause(p);
  assert.deepEqual(posts.slice(-2), [
    { action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community' }, { id: 'tier_2', nom: 'Early Bird' }] },
    { ticketId: 'pt27_welcome_party', tierId: 'tier_1', priceCents: 1500, capacity: 100 }]);

  /* Enregistrer sans changer le nom : seulement prix/places */
  const n = posts.length;
  await ligne(p, 'tier_2').locator('[data-prix]').fill('22');
  await ligne(p, 'tier_2').locator('[data-enregistrer]').click(); await pause(p);
  assert.deepEqual(posts.slice(n), [{ ticketId: 'pt27_welcome_party', tierId: 'tier_2', priceCents: 2200, capacity: 100 }]);

  /* retirer depuis la ligne */
  await ligne(p, 'tier_2').locator('[data-rel-retirer]').click(); await pause(p);
  assert.deepEqual(posts.at(-1), { action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community Release' }] });

  /* rétablir une release retirée, sous le tableau */
  await p.locator('[data-rel-retablir="tier_6"]').click(); await pause(p);
  assert.deepEqual(posts.at(-1).releases.at(-1), { id: 'tier_6', nom: 'Final Release' });

  /* ajouter : nouvelle ligne dans le tableau */
  await p.locator('[data-rel-ajouter="pt27_welcome_party"]').click();
  const neuve = p.locator('tr[data-rel-nouvelle]');
  await neuve.locator('[data-rel-nom]').fill('Last Call');
  await neuve.locator('[data-prix]').fill('60');
  await neuve.locator('[data-capacite]').fill('50');
  const table = p.locator('[data-bp-panneau]');
  const tailles = await table.evaluate(x => [...x.querySelectorAll('input')].map(i => parseFloat(getComputedStyle(i).fontSize)));
  assert.ok(tailles.every(t => t >= 16), 'champs ≥ 16 px ' + JSON.stringify(await table.evaluate(x => [...x.querySelectorAll('input')].map(i => [i.id, i.type, getComputedStyle(i).fontSize]))));
  /* Zone de toucher ≥ 44 px : la boîte du bouton, agrandie par un ::after invisible (petits boutons ✓ et × du téléphone). */
  const petits = await table.evaluate(x => [...x.querySelectorAll('button')].filter(c => {
    if (!c.offsetParent) return false;
    const a = getComputedStyle(c, '::after'), deborde = a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -parseFloat(a.top) || 0) : 0;
    return c.getBoundingClientRect().height + 2 * deborde < 44;
  }).length);
  assert.equal(petits, 0, 'zones de toucher ≥ 44 px');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'pas de débordement');
  await table.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/releases-${largeur}.png` });
  await neuve.locator('[data-enregistrer]').click(); await pause(p);
  assert.deepEqual(posts.at(-1), { action: 'releases', ticketId: 'pt27_welcome_party', releases: [
    { id: 'tier_1', nom: 'Community Release' }, { id: 'tier_2', nom: 'Early Bird' }, { nom: 'Last Call', prix: 6000, capacite: 50 }] });
  await p.context().close();
});

test('nom vide : erreur dans la ligne, rien envoyé', async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { routes: ROUTES(posts) });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  await nommer(ligne(p, 'tier_1'), '');
  await ligne(p, 'tier_1').locator('[data-enregistrer]').click();
  await p.waitForTimeout(200);
  assert.equal(posts.length, 0);
  assert.match(await ligne(p, 'tier_1').locator('.ad-err').textContent(), /nom|name/i);
  await p.context().close();
});

/* Choix du propriétaire (2026-12-15) : chaque release tient sur une seule ligne, sans marges, texte réduit ; boutons dangereux en rouge. */
for (const largeur of [375, 1280]) test(`${largeur} px : une release = une seule ligne ; × rouge`, async () => {
  const avecVentes = [{ ...TICKETS[0], tiers: TICKETS[0].tiers.map((x, i) => ({ ...x, vendues: i ? 0 : 12, active: !i, epuisee: false })) }];
  const routes = { ...ROUTES([]), '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, { tickets: avecVentes })) };
  const p = await ouvrirAdmin(b, srv, { largeur, routes });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  await ligne(p, 'tier_1').waitFor();
  const m = await ligne(p, 'tier_1').evaluate(tr => {
    const r = tr.getBoundingClientRect();
    const champs = [...tr.querySelectorAll('input,button,.ad-rel-n')].map(x => x.getBoundingClientRect()).filter(c => c.width > 0);
    const x = tr.querySelector('[data-rel-retirer]');
    return { h: r.height, hauts: champs.map(c => Math.round(c.top + c.height / 2)), droite: Math.max(...champs.map(c => c.right)), largeurTable: tr.closest('table').getBoundingClientRect().right,
      rouge: x.classList.contains('ad-bt--danger'), debord: document.documentElement.scrollWidth > innerWidth };
  });
  assert.ok(m.h <= 60, `ligne de ${m.h}px`);
  assert.ok(Math.max(...m.hauts) - Math.min(...m.hauts) <= 4, `tout sur une ligne : ${m.hauts}`);
  assert.ok(m.droite <= m.largeurTable + 1, 'rien ne dépasse du tableau');
  assert.equal(m.debord, false, 'pas de défilement horizontal de la page');
  assert.ok(m.rouge, '× de la release en rouge (bouton dangereux)');
  const nomVu = await ligne(p, 'tier_1').evaluate(tr => { const n = largeur => largeur; const v = [...tr.querySelectorAll('[data-rel-nom-voir],[data-rel-nom]')].find(x => x.offsetParent); return { lu: v.scrollWidth <= v.clientWidth + 1, texte: v.value ?? v.textContent }; });
  assert.ok(nomVu.lu, `nom de la release lisible en entier (${nomVu.texte})`);
});
